import { readFileSync, writeFileSync } from "node:fs";

/**
 * `node dist/phase1-report.js <api-url> <tokens.json> <out.json>`: runs each token through a live
 * API (DATA_MODE=live, INTERNAL_DIAGNOSTICS=true, ADMIN_TOKEN in the environment of both) over HTTP, one at a time, as a user would: open
 * the case, follow its status until every module ends, read every module, then reopen it from a new
 * session. Writes what docs/backend/research/phase1-report.md is built from. Never sees the API key:
 * it only talks to our API.
 *
 * tokens.json: [{ "mint": "...", "kind": "graduated" | "curve", "program": "spl" | "token-2022", "note": "..." }]
 */

type Token = { mint: string; kind: string; program: string; note?: string };
type Answer = { status: number; body: unknown; ms: number };

const [apiUrl, tokensFile, outFile] = process.argv.slice(2);
if (apiUrl === undefined || tokensFile === undefined || outFile === undefined) {
  console.error("usage: node dist/phase1-report.js <api-url> <tokens.json> <out.json>");
  process.exit(2);
}
const tokens = JSON.parse(readFileSync(tokensFile, "utf8")) as Token[];

class Session {
  private cookie: string | undefined;
  /* Since the hardening stage: writes carry the session's CSRF token (B11), diagnostics need ADMIN_TOKEN (B13). */
  private csrf: string | undefined;
  readonly statuses: number[] = [];

  async call(method: string, path: string, body?: unknown): Promise<Answer> {
    const started = performance.now();
    const writes = method === "POST" || method === "DELETE";
    if (writes && this.csrf === undefined) await this.call("GET", "/auth/me");
    const admin = process.env["ADMIN_TOKEN"];
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(this.cookie === undefined ? {} : { cookie: this.cookie }),
        ...(writes && this.csrf !== undefined ? { "x-csrf-token": this.csrf } : {}),
        ...(path.startsWith("/internal/") && admin !== undefined ? { authorization: `Bearer ${admin}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const set of response.headers.getSetCookie()) this.cookie = set.split(";")[0];
    this.csrf = response.headers.get("x-csrf-token") ?? this.csrf;
    const text = await response.text();
    this.statuses.push(response.status);
    return { status: response.status, body: text === "" ? undefined : (JSON.parse(text) as unknown), ms: performance.now() - started };
  }
}

const MODULES = ["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"];
const TERMINAL = new Set(["ready", "partial", "failed"]);
const get = (value: unknown, path: string[]): unknown => path.reduce<unknown>((node, key) => (typeof node === "object" && node !== null ? (node as Record<string, unknown>)[key] : undefined), value);

const results: unknown[] = [];
for (const token of tokens) {
  const session = new Session();
  const started = performance.now();
  const created = await session.call("POST", "/cases", { mint: token.mint });
  const caseId = String(get(created.body, ["data", "case_id"]) ?? "");
  const seen: Record<string, number> = {};
  let modules: Record<string, string> = {};
  while (performance.now() - started < 120_000) {
    const answer = await session.call("GET", `/cases/${caseId}`);
    modules = (get(answer.body, ["data", "modules"]) as Record<string, string> | undefined) ?? {};
    for (const [module, status] of Object.entries(modules)) if (TERMINAL.has(status) && seen[module] === undefined) seen[module] = performance.now() - started;
    if (MODULES.every(m => TERMINAL.has(modules[m] ?? ""))) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const payloads: Record<string, { status: number; ok: boolean }> = {};
  for (const module of MODULES) {
    const answer = await session.call("GET", `/cases/${caseId}/modules/${module}`);
    payloads[module] = { status: answer.status, ok: get(answer.body, ["ok"]) === true };
  }
  const overview = await session.call("GET", `/cases/${caseId}/modules/overview`);
  const holders = await session.call("GET", `/cases/${caseId}/modules/holders`);
  const security = await session.call("GET", `/cases/${caseId}/modules/security`);

  /* Reopen: a new session reads the case and its nine modules from the database. */
  const reopenSession = new Session();
  const reopenStart = performance.now();
  await reopenSession.call("GET", `/cases/${caseId}`);
  for (const module of MODULES) await reopenSession.call("GET", `/cases/${caseId}/modules/${module}`);
  const reopenMs = performance.now() - reopenStart;

  const diagnostics = await session.call("GET", `/internal/cases/${caseId}/diagnostics`);
  results.push({
    token,
    case_id: caseId,
    client_ms: seen,
    statuses: modules,
    payloads,
    reopen_ms: reopenMs,
    http_statuses: [...new Set([...session.statuses, ...reopenSession.statuses])].sort(),
    overview: get(overview.body, ["data"]),
    holders: get(holders.body, ["data"]),
    security: get(security.body, ["data"]),
    diagnostics: diagnostics.body,
  });
  const ended = (get(diagnostics.body, ["modules"]) ?? {}) as Record<string, { ended_ms: number | null; status: string; totals: { credits: number } }>;
  console.log(
    `${token.mint} case ${caseId}: overview ${ended["overview"]?.status} ${ended["overview"]?.ended_ms} ms, holders ${ended["holders"]?.status} ${ended["holders"]?.ended_ms} ms, security ${ended["security"]?.status}, credits ${String(get(diagnostics.body, ["totals", "credits"]))}, reopen ${Math.round(reopenMs)} ms, http ${[...new Set(session.statuses)].join(",")}`,
  );
  writeFileSync(outFile, JSON.stringify(results, null, 1));
}
