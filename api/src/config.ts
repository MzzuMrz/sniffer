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
  /**
   * Proxies in front of the API that set X-Forwarded-For (hardening B11): the client IP is the one
   * that many hops back. 0 (local): the socket's address. OpenShift's router is one hop.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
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
  /** Where X's written approval is filed (a ticket, an email's subject and date): X_API_APPROVED needs it (hardening B15). */
  X_API_APPROVAL_REF: z.string().min(1).optional(),
  /**
   * Third-party sources whose terms do not yet allow this use in writing (audit, Anexo C; hardening
   * B15): off by default in live mode, each behind its flag, until the permission is filed.
   * GoPlus (the security module's third-party check), Jupiter (the overview's holder count) and the
   * Wayback Machine (the social module's archive captures, and the watch service's).
   */
  GOPLUS_ENABLED: booleanFlag.default(false),
  /**
   * CoinGecko's Pro API (ADR 0037): the peak market cap and last active day of the token and of the
   * deployer's earlier launches. Its terms allow this use (ADR 0020) but it needs a key: off by default,
   * and on without COINGECKO_API_KEY does not start. The key lives only in api/.env.
   */
  COINGECKO_ENABLED: booleanFlag.default(false),
  COINGECKO_API_KEY: z.string().trim().transform(value => value || undefined).optional(),
  COINGECKO_URL: z.url().default("https://pro-api.coingecko.com/api/v3/"),
  /** Requests per second to CoinGecko (the hackathon's Analyst access allows 500 per minute). */
  COINGECKO_RPS: z.coerce.number().positive().default(8),
  /** CoinGecko's answers are deleted this many hours after their last fetch (its terms, 6.1.1: refresh at least every 24 h). */
  COINGECKO_RAW_RETENTION_HOURS: z.coerce.number().int().positive().max(24).default(24),
  /**
   * Market history read from the chain with Helius (ADR 0046), used when CoinGecko is off. Off by default:
   * a launch costs hundreds of credits, so CASE_BUDGET_CREDITS has to allow for it.
   */
  CHAIN_MARKETS_ENABLED: booleanFlag.default(false),
  /** Pages of 100 transactions read per curve or pool in one build (10 credits each). */
  CHAIN_MARKETS_MAX_PAGES: z.coerce.number().int().positive().default(50),
  /** Where the trades read are kept (`pnpm markets:pull` fills it); unset: only in memory. */
  CHAIN_MARKETS_DIR: z.string().min(1).optional(),
  /** Hours a saved market is used as it is before it is brought up to date. */
  CHAIN_MARKETS_MAX_AGE_HOURS: z.coerce.number().positive().default(24),
  /**
   * The launch survival study (ADR 0038): an hourly job that counts launches, follows a sample with
   * CoinGecko and keeps a daily picture. Off by default; on needs live mode and CoinGecko on.
   */
  STUDY_ENABLED: booleanFlag.default(false),
  /** Followed launches per thousand, by launchpad (`pump.fun:25,meteora-dbc:250`); unnamed ones follow all. */
  STUDY_SAMPLE_PERMILLE: z
    .string()
    .default("pump.fun:25,meteora-dbc:250")
    .transform((value, ctx) => {
      const out: Record<string, number> = {};
      for (const part of value.split(",").map(p => p.trim()).filter(p => p !== "")) {
        const [pad, rate] = part.split(":");
        const n = Number(rate);
        if (pad === undefined || pad === "" || !Number.isInteger(n) || n < 0 || n > 1000) {
          ctx.addIssue({ code: "custom", message: `STUDY_SAMPLE_PERMILLE: "${part}" is not launchpad:0-1000` });
          return z.NEVER;
        }
        out[pad] = n;
      }
      return out;
    }),
  /** Helius credits the study may spend in a UTC day (still inside DAILY_CREDIT_CAP). */
  STUDY_DAILY_CREDITS: z.coerce.number().int().nonnegative().default(15_000),
  /** CoinGecko calls the study may make in a UTC day, leaving the rest to cases. */
  STUDY_COINGECKO_DAILY_CALLS: z.coerce.number().int().nonnegative().default(12_000),
  /** The first day of pump.fun creations the study counts on chain. */
  STUDY_FROM: z.iso.date().default("2026-11-01"),
  JUPITER_HOLDERS_ENABLED: booleanFlag.default(false),
  SOCIAL_ARCHIVE_ENABLED: booleanFlag.default(false),
  /**
   * Behind a proxy that adds it (Vercel's rewrite to the API, ADR 0039): a request without this
   * header is refused, so nobody reaches the API directly with a forged X-Forwarded-For. Unset: no check.
   */
  ORIGIN_SECRET: z.string().min(32).optional(),
  /** Credits one case build may spend with Helius; past it, modules end partial with the reason (ADR 0018). */
  CASE_BUDGET_CREDITS: z.coerce.number().int().positive().default(2_000),
  /** Credits every paid request together may spend per UTC day, builds or not (hardening B10). */
  DAILY_CREDIT_CAP: z.coerce.number().int().positive().default(150_000),
  /** A case is not rebuilt more often than this, Cache-Control: no-cache or not (hardening B10). */
  REBUILD_MIN_INTERVAL_MS: z.coerce.number().int().min(0).default(900_000),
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
  /** Serve GET /internal/cases/{id}/diagnostics (calls, cache hits, timings and cost per module). Off by default. */
  INTERNAL_DIAGNOSTICS: booleanFlag.default(false),
  /** Bearer token the /internal routes require (hardening B13); at least 32 characters, mandatory when they are on. */
  ADMIN_TOKEN: z.string().min(32).optional(),
  /**
   * Wallets that test without limits (comma-separated addresses): no free quota, no wallet-history
   * check, no per-user or per-minute limits, no wait between rebuilds. The global daily credit cap
   * still applies to them. Empty: nobody.
   */
  ADMIN_WALLETS: z
    .string()
    .default("")
    .transform(v => v.split(",").map(w => w.trim()).filter(w => w !== ""))
    .pipe(z.array(z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "ADMIN_WALLETS: every entry must be a Solana address"))),
  /** Sign-in with a wallet (ADR 0022): the site named in the message the wallet signs, and how long a challenge lives. */
  /**
   * The site the wallet sees in the sign-in message. `auto`: the host the request came to (a tunnel
   * whose URL changes on every start); the URI is then https or http after COOKIE_SECURE.
   */
  AUTH_DOMAIN: z.string().min(1).default("localhost:5180"),
  AUTH_URI: z.url().default("http://localhost:5180"),
  AUTH_NONCE_TTL_MS: z.coerce.number().int().positive().default(300_000),
  /** How long a signed-in session lasts (30 days). */
  SESSION_MAX_AGE_S: z.coerce.number().int().positive().default(2_592_000),
  /** The free week (docs/tokenomics.md 1, ADR 0023): analyses in total, when it closes, builds at once. */
  FREE_QUOTA_TOTAL: z.coerce.number().int().min(0).default(100),
  FREE_WEEK_ENDS_AT: z.iso.datetime().optional(),
  /**
   * Free analyses one wallet may take over the whole week (ADR 0023: one); 0: no cap per wallet. The
   * week's quota, the cap per connection (FREE_PER_IP) and the daily credit cap still apply.
   */
  FREE_PER_WALLET: z.coerce.number().int().min(0).default(1),
  /**
   * Anti-sybil (ADR 0035): a free analysis needs a wallet whose first transaction came before this
   * instant (the free week's start); unset, one earlier transaction is enough. And at most
   * FREE_PER_IP free analyses per client IP (an IPv6 /64 counts as one) over the whole week; 0: no cap.
   */
  FREE_WALLET_FIRST_TX_BEFORE: z.iso.datetime().optional(),
  FREE_PER_IP: z.coerce.number().int().min(0).default(3),
  BUILD_CONCURRENCY: z.coerce.number().int().positive().default(5),
  /** A queued build still running this long after it started frees its slot. */
  QUEUE_BUILD_TIMEOUT_MS: z.coerce.number().int().positive().default(600_000),
  QUEUE_TICK_MS: z.coerce.number().int().positive().default(1_000),
  /** Rate limits of the API (ADR 0024), per minute: per IP, per user (or anonymous session), new cases, sign-in. */
  RATE_LIMITS: booleanFlag.default(true),
  RATE_LIMIT_IP_PER_MIN: z.coerce.number().int().positive().default(600),
  RATE_LIMIT_USER_PER_MIN: z.coerce.number().int().positive().default(240),
  RATE_LIMIT_NEW_CASE_PER_MIN: z.coerce.number().int().positive().default(6),
  RATE_LIMIT_AUTH_PER_MIN: z.coerce.number().int().positive().default(20),
  /** Caps per session (hardening B12): notes, snapshots per case, watches, and a watch target's length. */
  NOTES_PER_SESSION: z.coerce.number().int().positive().default(500),
  SNAPSHOTS_PER_CASE: z.coerce.number().int().positive().default(50),
  WATCHES_PER_SESSION: z.coerce.number().int().positive().default(100),
  WATCH_TARGET_MAX: z.coerce.number().int().positive().default(120),
  /** Raw provider answers are kept this many days after their last fetch, unless a case cites them (hardening B16). */
  RAW_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  /** Anonymous funnel events (ADR 0030) are kept this many days. */
  EVENTS_RETENTION_DAYS: z.coerce.number().int().positive().default(90),
  /** How often the workers purge old raw answers and expired sessions. */
  RETENTION_INTERVAL_MS: z.coerce.number().int().positive().default(3_600_000),
  /** `json` (one object per line, production) or `text`. */
  LOG_FORMAT: z.enum(["json", "text"]).default("json"),
  /**
   * Port of every process's operations server: GET /health, /ready and /metrics. Apart from the
   * API's port so the public route never exposes the metrics; the workers have only this one.
   */
  METRICS_PORT: z.coerce.number().int().min(0).max(65535).default(9464),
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
  trustProxyHops: number;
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
    dailyCredits: number;
    rebuildMinIntervalMs: number;
    goplusUrl: string;
    waybackUrl: string;
    waybackTimeoutMs: number;
    ipfsGateways: string[];
    xApiUrl: string;
    xBearerToken: string | undefined;
    xApiApproved: boolean;
    xApiApprovalRef: string | null;
    sources: { goplus: boolean; jupiterHolders: boolean; socialArchive: boolean };
    /** Null when off (ADR 0037). */
    coingecko: { apiKey: string; url: string; rps: number } | null;
    /** Null when off (ADR 0046). */
    chainMarkets: { maxPages: number; dir: string | null; maxAgeMs: number } | null;
    traceDepthBackward: number;
    traceDepthForward: number;
  };
  /** The header a fronting proxy adds (ADR 0039); null: requests are not checked for it. */
  originSecret: string | null;
  /** The launch survival study (ADR 0038); null when off. */
  study: { samplePermille: Record<string, number>; dailyCredits: number; coingeckoDailyCalls: number; from: string } | null;
  internalDiagnostics: boolean;
  adminToken: string | null;
  auth: { domain: string; uri: string; nonceTtlMs: number; sessionMaxAgeS: number };
  /** Wallets without limits (ADMIN_WALLETS); the daily credit cap still applies. */
  adminWallets: ReadonlySet<string>;
  queue: { freeTotal: number; closesAt: Date | null; walletFirstTxBefore: Date | null; perWallet: number; perIp: number; concurrency: number; buildTimeoutMs: number; tickMs: number };
  rateLimits: { enabled: boolean; ipPerMin: number; userPerMin: number; newCasePerMin: number; authPerMin: number };
  limits: { notesPerSession: number; snapshotsPerCase: number; watchesPerSession: number; watchTargetMax: number };
  retention: { rawDays: number; eventDays: number; intervalMs: number; providerHours: { coingecko: number } };
  logFormat: "json" | "text";
  metricsPort: number;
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
  /* X is read only with its approval on file, named here (ADR 0019, hardening B15). */
  if (e.X_API_APPROVED && e.X_API_APPROVAL_REF === undefined) {
    throw new Error("Invalid environment: X_API_APPROVED=true needs X_API_APPROVAL_REF (where X's written approval is filed)");
  }
  /* CoinGecko on needs its key, named here (ADR 0037). */
  if (e.COINGECKO_ENABLED && e.COINGECKO_API_KEY === undefined) {
    throw new Error("Invalid environment: COINGECKO_ENABLED=true needs a CoinGecko Pro API key in COINGECKO_API_KEY");
  }
  if (e.COINGECKO_ENABLED && new URL(e.COINGECKO_URL).hostname === "api.coingecko.com") {
    throw new Error("Invalid environment: COINGECKO_URL must use the CoinGecko Pro endpoint for this integration");
  }
  /* The survival study reads live sources with CoinGecko (ADR 0038). */
  if (e.STUDY_ENABLED && (e.DATA_MODE !== "live" || !e.COINGECKO_ENABLED)) {
    throw new Error("Invalid environment: STUDY_ENABLED=true needs DATA_MODE=live and COINGECKO_ENABLED=true");
  }
  /* The internal routes show costs, timings and raw answers: never without a token (hardening B13). */
  if (e.INTERNAL_DIAGNOSTICS && e.ADMIN_TOKEN === undefined) {
    throw new Error("Invalid environment: INTERNAL_DIAGNOSTICS=true needs ADMIN_TOKEN (32+ characters, in api/.env)");
  }
  /* Cookies cross origins only to the web's own domain: a wildcard would hand them to any site. */
  if (e.CORS_ORIGINS.split(",").some(origin => origin.trim() === "*")) {
    throw new Error("Invalid environment: CORS_ORIGINS must name the web's origins; '*' is not allowed with cookies");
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
    trustProxyHops: e.TRUST_PROXY_HOPS,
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
      dailyCredits: e.DAILY_CREDIT_CAP,
      rebuildMinIntervalMs: e.REBUILD_MIN_INTERVAL_MS,
      goplusUrl: e.GOPLUS_URL,
      waybackUrl: e.WAYBACK_URL,
      waybackTimeoutMs: e.WAYBACK_TIMEOUT_MS,
      ipfsGateways: [e.IPFS_GATEWAY, e.IPFS_FALLBACK_GATEWAY],
      xApiUrl: e.X_API_URL,
      xBearerToken: e.X_BEARER_TOKEN,
      xApiApproved: e.X_API_APPROVED,
      xApiApprovalRef: e.X_API_APPROVAL_REF ?? null,
      sources: { goplus: e.GOPLUS_ENABLED, jupiterHolders: e.JUPITER_HOLDERS_ENABLED, socialArchive: e.SOCIAL_ARCHIVE_ENABLED },
      coingecko: e.COINGECKO_ENABLED && e.COINGECKO_API_KEY !== undefined ? { apiKey: e.COINGECKO_API_KEY, url: e.COINGECKO_URL, rps: e.COINGECKO_RPS } : null,
      chainMarkets: e.CHAIN_MARKETS_ENABLED ? { maxPages: e.CHAIN_MARKETS_MAX_PAGES, dir: e.CHAIN_MARKETS_DIR ?? null, maxAgeMs: e.CHAIN_MARKETS_MAX_AGE_HOURS * 3_600_000 } : null,
      traceDepthBackward: e.TRACE_DEPTH_BACKWARD,
      traceDepthForward: e.TRACE_DEPTH_FORWARD,
    },
    originSecret: e.ORIGIN_SECRET ?? null,
    study: e.STUDY_ENABLED ? { samplePermille: e.STUDY_SAMPLE_PERMILLE, dailyCredits: e.STUDY_DAILY_CREDITS, coingeckoDailyCalls: e.STUDY_COINGECKO_DAILY_CALLS, from: e.STUDY_FROM } : null,
    internalDiagnostics: e.INTERNAL_DIAGNOSTICS,
    adminToken: e.ADMIN_TOKEN ?? null,
    auth: { domain: e.AUTH_DOMAIN, uri: e.AUTH_URI, nonceTtlMs: e.AUTH_NONCE_TTL_MS, sessionMaxAgeS: e.SESSION_MAX_AGE_S },
    adminWallets: new Set(e.ADMIN_WALLETS),
    queue: {
      freeTotal: e.FREE_QUOTA_TOTAL,
      closesAt: e.FREE_WEEK_ENDS_AT === undefined ? null : new Date(e.FREE_WEEK_ENDS_AT),
      walletFirstTxBefore: e.FREE_WALLET_FIRST_TX_BEFORE === undefined ? null : new Date(e.FREE_WALLET_FIRST_TX_BEFORE),
      perWallet: e.FREE_PER_WALLET,
      perIp: e.FREE_PER_IP,
      concurrency: e.BUILD_CONCURRENCY,
      buildTimeoutMs: e.QUEUE_BUILD_TIMEOUT_MS,
      tickMs: e.QUEUE_TICK_MS,
    },
    rateLimits: {
      enabled: e.RATE_LIMITS,
      ipPerMin: e.RATE_LIMIT_IP_PER_MIN,
      userPerMin: e.RATE_LIMIT_USER_PER_MIN,
      newCasePerMin: e.RATE_LIMIT_NEW_CASE_PER_MIN,
      authPerMin: e.RATE_LIMIT_AUTH_PER_MIN,
    },
    retention: { rawDays: e.RAW_RETENTION_DAYS, eventDays: e.EVENTS_RETENTION_DAYS, intervalMs: e.RETENTION_INTERVAL_MS, providerHours: { coingecko: e.COINGECKO_RAW_RETENTION_HOURS } },
    limits: { notesPerSession: e.NOTES_PER_SESSION, snapshotsPerCase: e.SNAPSHOTS_PER_CASE, watchesPerSession: e.WATCHES_PER_SESSION, watchTargetMax: e.WATCH_TARGET_MAX },
    logFormat: e.LOG_FORMAT,
    metricsPort: e.METRICS_PORT,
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
