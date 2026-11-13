import { existsSync } from "node:fs";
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
  /** `demo` serves case 0142 from GRAIN's facts; `live` reads real sources for overview, security and holders. */
  DATA_MODE: z.enum(["demo", "live"]).default("demo"),
  /** Helius API key. Required in live mode. Lives only in the environment of api/ (api/.env). */
  HELIUS_API_KEY: z.string().min(1).optional(),
  HELIUS_RPC_URL: z.url().default("https://mainnet.helius-rpc.com/"),
  /** Requests per second to Helius from this process (the Free plan allows 10 RPC requests per second). */
  HELIUS_RPS: z.coerce.number().positive().default(8),
  DEXSCREENER_URL: z.url().default("https://api.dexscreener.com/"),
  /** Jupiter without a key (0.5 requests per second): the overview's holder count. */
  JUPITER_URL: z.url().default("https://api.jup.ag/"),
  /** One provider request; then it is retried with backoff. */
  PROVIDER_TIMEOUT_MS: z.coerce.number().int().positive().default(8_000),
  PROVIDER_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  /** PRD: price, volume and liquidity are fresh for 1 minute; holders and links for 15. */
  CACHE_MARKET_TTL_MS: z.coerce.number().int().min(0).default(60_000),
  CACHE_CHAIN_TTL_MS: z.coerce.number().int().min(0).default(900_000),
  /** A live module whose sources have not answered this long after it started ends `failed`. */
  LIVE_MODULE_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  LIVE_TOP_HOLDERS: z.coerce.number().int().min(1).max(100).default(20),
  /** GoPlus Security without a key: third-party contrast in security (ADR 0020). */
  GOPLUS_URL: z.url().default("https://api.gopluslabs.io/"),
  /** Wayback Machine: CDX index and captures (ADR 0019); prefix queries can take tens of seconds. */
  WAYBACK_URL: z.url().default("https://web.archive.org/"),
  WAYBACK_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
  /** IPFS gateway for the token's metadata JSON: ipfs.io and dweb.link refuse automated clients. */
  IPFS_GATEWAY: z.url().default("https://pump.mypinata.cloud/ipfs/"),
  /** Tried when IPFS_GATEWAY refuses or fails (pump.fun's answers 403 for content it did not pin). */
  IPFS_FALLBACK_GATEWAY: z.url().default("https://gateway.pinata.cloud/ipfs/"),
  /** X API (ADR 0019): read only with a key and X's written approval for this use. */
  X_API_URL: z.url().default("https://api.x.com/"),
  X_BEARER_TOKEN: z.string().min(1).optional(),
  X_API_APPROVED: booleanFlag.default(false),
  /** Credits one case build may spend with Helius; past it, modules end partial with the reason (ADR 0018). */
  CASE_BUDGET_CREDITS: z.coerce.number().int().positive().default(2_000),
  /** Hops the funding trace follows backward and forward (research/prd-answers.md, 9). */
  TRACE_DEPTH_BACKWARD: z.coerce.number().int().min(1).max(6).default(3),
  TRACE_DEPTH_FORWARD: z.coerce.number().int().min(1).max(6).default(3),
  /** Watch service (ADR 0021): its port, the secret Helius sends back, where Helius reaches it, and how often it reads. */
  WATCH_PORT: z.coerce.number().int().min(0).max(65535).default(8788),
  WATCH_WEBHOOK_AUTH: z.string().min(16).optional(),
  WATCH_PUBLIC_URL: z.url().optional(),
  HELIUS_API_URL: z.url().default("https://api.helius.xyz/"),
  WATCH_SOCIAL_INTERVAL_MS: z.coerce.number().int().positive().default(3_600_000),
  WATCH_CLUSTER_INTERVAL_MS: z.coerce.number().int().positive().default(3_600_000),
  WATCH_SYNC_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),
  /** Serve GET /internal/cases/{id}/diagnostics (calls, cache hits, timings and cost per module). */
  INTERNAL_DIAGNOSTICS: booleanFlag.default(false),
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
  dataMode: "demo" | "live";
  live: {
    heliusApiKey: string | undefined;
    heliusRpcUrl: string;
    heliusRps: number;
    dexscreenerUrl: string;
    jupiterUrl: string;
    providerTimeoutMs: number;
    providerRetries: number;
    cacheMarketTtlMs: number;
    cacheChainTtlMs: number;
    moduleTimeoutMs: number;
    topHolders: number;
    budgetCredits: number;
    goplusUrl: string;
    waybackUrl: string;
    waybackTimeoutMs: number;
    ipfsGateways: string[];
    xApiUrl: string;
    xBearerToken: string | undefined;
    xApiApproved: boolean;
    traceDepthBackward: number;
    traceDepthForward: number;
  };
  internalDiagnostics: boolean;
  watch: {
    port: number;
    webhookAuth: string | undefined;
    publicUrl: string | undefined;
    heliusApiUrl: string;
    socialIntervalMs: number;
    clusterIntervalMs: number;
    syncIntervalMs: number;
  };
};

/** The repository's web/js, resolved from this file (src/ or dist/ are both two levels under api/). */
const DEFAULT_WEB_JS = new URL("../../web/js/", import.meta.url);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  const e = parsed.data;
  if (e.DATA_MODE === "live" && e.HELIUS_API_KEY === undefined) {
    throw new Error("Invalid environment: DATA_MODE=live needs HELIUS_API_KEY (set it in api/.env)");
  }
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
    dataMode: e.DATA_MODE,
    live: {
      heliusApiKey: e.HELIUS_API_KEY,
      heliusRpcUrl: e.HELIUS_RPC_URL,
      heliusRps: e.HELIUS_RPS,
      dexscreenerUrl: e.DEXSCREENER_URL,
      jupiterUrl: e.JUPITER_URL,
      providerTimeoutMs: e.PROVIDER_TIMEOUT_MS,
      providerRetries: e.PROVIDER_RETRIES,
      cacheMarketTtlMs: e.CACHE_MARKET_TTL_MS,
      cacheChainTtlMs: e.CACHE_CHAIN_TTL_MS,
      moduleTimeoutMs: e.LIVE_MODULE_TIMEOUT_MS,
      topHolders: e.LIVE_TOP_HOLDERS,
      budgetCredits: e.CASE_BUDGET_CREDITS,
      goplusUrl: e.GOPLUS_URL,
      waybackUrl: e.WAYBACK_URL,
      waybackTimeoutMs: e.WAYBACK_TIMEOUT_MS,
      ipfsGateways: [e.IPFS_GATEWAY, e.IPFS_FALLBACK_GATEWAY],
      xApiUrl: e.X_API_URL,
      xBearerToken: e.X_BEARER_TOKEN,
      xApiApproved: e.X_API_APPROVED,
      traceDepthBackward: e.TRACE_DEPTH_BACKWARD,
      traceDepthForward: e.TRACE_DEPTH_FORWARD,
    },
    internalDiagnostics: e.INTERNAL_DIAGNOSTICS,
    watch: {
      port: e.WATCH_PORT,
      webhookAuth: e.WATCH_WEBHOOK_AUTH,
      publicUrl: e.WATCH_PUBLIC_URL,
      heliusApiUrl: e.HELIUS_API_URL,
      socialIntervalMs: e.WATCH_SOCIAL_INTERVAL_MS,
      clusterIntervalMs: e.WATCH_CLUSTER_INTERVAL_MS,
      syncIntervalMs: e.WATCH_SYNC_INTERVAL_MS,
    },
  };
}

/** api/.env, resolved from this file (src/ or dist/ are both one level under api/). */
export const API_DOTENV = new URL("../.env", import.meta.url);

/**
 * Loads api/.env into process.env when it exists, without overriding what the environment already
 * sets. Secrets (HELIUS_API_KEY) live there or in the real environment, never in the repository.
 */
export function loadDotEnv(file: URL = API_DOTENV): boolean {
  if (!existsSync(file)) return false;
  process.loadEnvFile(file);
  return true;
}
