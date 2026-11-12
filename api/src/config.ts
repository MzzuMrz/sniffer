import { pathToFileURL } from "node:url";
import { z } from "zod";

/**
 * Runtime configuration, read from the environment once at startup. Defaults point at the
 * docker-compose services in api/docker-compose.yml, so `pnpm dev` works with no .env file.
 */
const booleanFlag = z.enum(["true", "false"]).transform(value => value === "true");

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default("postgres://threadline:threadline@127.0.0.1:54329/threadline"),
  REDIS_URL: z.string().min(1).default("redis://127.0.0.1:63799"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(0).max(65535).default(8787),
  /** Comma-separated origins allowed to call the API with cookies. */
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5180,http://127.0.0.1:5180,http://localhost:5173,http://127.0.0.1:5173"),
  /** Divides every demo latency: 1 reproduces BUILD_MS of the mock, 10 builds ten times faster. */
  DEMO_TIME_SCALE: z.coerce.number().positive().default(1),
  /** A module whose source has not answered this long after it started building ends `failed`. */
  MODULE_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  /** Prefix of every BullMQ key, so several environments can share one Redis. */
  QUEUE_PREFIX: z.string().min(1).default("threadline"),
  /** Run the module workers inside the HTTP process (`pnpm dev`). Production runs `worker.js` apart. */
  RUN_WORKERS: booleanFlag.default(true),
  /** Apply pending migrations and seed the demo case at startup. */
  MIGRATE_ON_START: booleanFlag.default(true),
  /** Mark the session cookie `Secure` (needed behind HTTPS and for `SameSite=None`). */
  COOKIE_SECURE: booleanFlag.default(false),
  /** Folder holding web/js/data.js and web/js/mock-api.js. Defaults to the repository's web/js. */
  WEB_JS_DIR: z.string().min(1).optional(),
});

export type AppConfig = {
  databaseUrl: string;
  redisUrl: string;
  host: string;
  port: number;
  corsOrigins: string[];
  demoTimeScale: number;
  moduleTimeoutMs: number;
  queuePrefix: string;
  runWorkers: boolean;
  migrateOnStart: boolean;
  cookieSecure: boolean;
  webJsDir: URL;
};

/** The repository's web/js, resolved from this file (src/ or dist/ are both two levels under api/). */
const DEFAULT_WEB_JS = new URL("../../web/js/", import.meta.url);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  const e = parsed.data;
  return {
    databaseUrl: e.DATABASE_URL,
    redisUrl: e.REDIS_URL,
    host: e.HOST,
    port: e.PORT,
    corsOrigins: e.CORS_ORIGINS.split(",")
      .map(origin => origin.trim())
      .filter(origin => origin.length > 0),
    demoTimeScale: e.DEMO_TIME_SCALE,
    moduleTimeoutMs: e.MODULE_TIMEOUT_MS,
    queuePrefix: e.QUEUE_PREFIX,
    runWorkers: e.RUN_WORKERS,
    migrateOnStart: e.MIGRATE_ON_START,
    cookieSecure: e.COOKIE_SECURE,
    webJsDir: e.WEB_JS_DIR === undefined ? DEFAULT_WEB_JS : pathToFileURL(e.WEB_JS_DIR.replace(/\/?$/, "/")),
  };
}
