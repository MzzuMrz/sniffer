import "reflect-metadata";
import fastifyCookie from "@fastify/cookie";
import {
  Catch,
  HttpException,
  Module,
  type ArgumentsHost,
  type DynamicModule,
  type ExceptionFilter,
  type LoggerService,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Runtime } from "../runtime.js";
import { ApiService } from "./api-service.js";
import { AuthController } from "./auth.js";
import { CasesController, HealthController, PublicController, WatchesController } from "./controllers.js";
import { bodySizeHook, ipLimitHook, originGuardHook, RateLimiter, userLimitHook } from "./limits.js";
import { EVENTS_MAX_BYTES } from "./api-service.js";
import { DiagnosticsController } from "./diagnostics.js";
import { internalError } from "./envelope.js";
import { csrfHook, sessionHook } from "./session.js";
import { RUNTIME } from "./tokens.js";

@Module({})
class ApiModule {
  static forRuntime(runtime: Runtime): DynamicModule {
    return {
      module: ApiModule,
      controllers: [CasesController, WatchesController, PublicController, HealthController, DiagnosticsController, AuthController],
      providers: [
        { provide: RUNTIME, useValue: runtime },
        { provide: ApiService, useValue: new ApiService(runtime) },
      ],
    };
  }
}

/**
 * Anything that escapes a route (a database error, a bug) still answers with an envelope, so the
 * front gets `{ ok: false }` and never a stack trace. Unknown routes answer 404 the same way.
 */
@Catch()
class EnvelopeExceptionFilter implements ExceptionFilter {
  constructor(private readonly runtime: Runtime) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    const route = `${request.method} ${request.url.split("?")[0] ?? request.url}`;
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      void reply.code(exception.getStatus()).send({
        ok: false,
        data: null,
        error: { code: exception.getStatus() === 404 ? "not_found" : "bad_request", message: exception.message },
        meta: { route },
      });
      return;
    }
    const detail = exception instanceof Error ? (exception.stack ?? exception.message) : String(exception);
    this.runtime.log.error(`unhandled error: ${detail}`, { route });
    if (!reply.sent) void reply.code(500).send(internalError(route));
  }
}

const nestLogger = (runtime: Runtime): LoggerService => ({
  log: (message: unknown) => runtime.log.info(String(message)),
  error: (message: unknown) => runtime.log.error(String(message)),
  warn: (message: unknown) => runtime.log.info(String(message)),
});

/** Builds the HTTP app on top of a runtime. The caller decides where it listens. */
export async function createHttpApp(runtime: Runtime): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    ApiModule.forRuntime(runtime),
    /* Only as many proxies as stand in front (TRUST_PROXY_HOPS, hardening B11): a client cannot pick its IP with X-Forwarded-For. */
    new FastifyAdapter({ trustProxy: (_address: string, hop: number) => hop < runtime.config.trustProxyHops }),
    { logger: nestLogger(runtime), abortOnError: false },
  );
  /* Only the web's origins, with cookies (CORS_ORIGINS; a wildcard is refused at startup). */
  app.enableCors({
    origin: runtime.config.corsOrigins,
    credentials: true,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    /* x-demo-fault only exists in demo mode (hardening B9); the CSRF token header is always allowed. */
    allowedHeaders: ["content-type", "last-event-id", "cache-control", "x-csrf-token", ...(runtime.config.dataMode === "demo" ? ["x-demo-fault"] : [])],
    exposedHeaders: ["x-csrf-token", "retry-after"],
    maxAge: 600,
  });
  await app.register(fastifyCookie);
  const fastify = app.getHttpAdapter().getInstance();
  const { config, metrics, log } = runtime;
  const limiter = new RateLimiter(runtime.fastRedis, config.queuePrefix, log);
  /* In order: limits per IP (before a session is created for a cookieless request), the session, limits per user, the origin of a write, its CSRF token. */
  if (config.rateLimits.enabled) fastify.addHook("onRequest", ipLimitHook(limiter, config.rateLimits, metrics));
  fastify.addHook("onRequest", bodySizeHook({ "/events": EVENTS_MAX_BYTES }));
  fastify.addHook("onRequest", sessionHook(runtime.users, runtime.auth, { secure: config.cookieSecure }));
  if (config.rateLimits.enabled) fastify.addHook("onRequest", userLimitHook(limiter, config.rateLimits, metrics, config.adminWallets));
  fastify.addHook("onRequest", originGuardHook(config.corsOrigins));
  fastify.addHook("onRequest", csrfHook());
  /* One structured line per request, with the case id when the route names one, and the HTTP metrics. */
  fastify.addHook("onResponse", async (request, reply) => {
    const path = request.url.split("?")[0] ?? request.url;
    if (path === "/health" || path === "/ready") return;
    const route = request.routeOptions.url ?? "unmatched";
    const seconds = reply.elapsedTime / 1000;
    metrics.httpRequests.inc({ route, method: request.method, status: String(reply.statusCode) });
    metrics.httpLatency.observe({ route, method: request.method }, seconds);
    const caseId = /^\/cases\/([^/]+)/.exec(path)?.[1];
    log.info("request", { method: request.method, route, status: reply.statusCode, ms: Math.round(reply.elapsedTime), case_id: caseId });
  });
  app.useGlobalFilters(new EnvelopeExceptionFilter(runtime));
  await app.init();
  return app;
}
