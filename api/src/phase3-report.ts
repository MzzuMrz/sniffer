import { readFileSync, writeFileSync } from "node:fs";

/**
 * `node dist/phase3-report.js <api-url> <tokens.json> <out.json>`: runs each token through a live
 * API (DATA_MODE=live, INTERNAL_DIAGNOSTICS=true, ADMIN_TOKEN in the environment of both) over HTTP, one at a time, as a user would: open
 * the case, follow its status until every module ends, then read social and security (the phase 3
 * sources: token metadata, Wayback Machine, GoPlus, the X API when on) and the case's diagnostics
 * (calls, credits, dollars, time and gaps per module). Writes what
 * docs/backend/research/phase3-report.md is built from. Never sees a key: it only talks to our API.
 *
 * tokens.json: [{ "mint": "...", "kind": "graduated" | "curve", "program": "spl" | "token-2022", "note": "..." }]
 */

type Token = { mint: string; kind: string; program: string; note?: string };
type Answer = { status: number; body: unknown; ms: number };

const [apiUrl, tokensFile, outFile] = process.argv.slice(2);
if (apiUrl === undefined || tokensFile === undefined || outFile === undefined) {
  console.error("usage: node dist/phase3-report.js <api-url> <tokens.json> <out.json>");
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
  let complete: number | null = null;
  while (performance.now() - started < 150_000) {
    const answer = await session.call("GET", `/cases/${caseId}`);
    modules = (get(answer.body, ["data", "modules"]) as Record<string, string> | undefined) ?? {};
    for (const [module, status] of Object.entries(modules)) if (TERMINAL.has(status) && seen[module] === undefined) seen[module] = performance.now() - started;
    if (MODULES.every(m => TERMINAL.has(modules[m] ?? ""))) {
      complete = performance.now() - started;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const social = await session.call("GET", `/cases/${caseId}/modules/social`);
  const security = await session.call("GET", `/cases/${caseId}/modules/security`);
  const socialExplained = await session.call("GET", `/cases/${caseId}/modules/social?explain=1`);
  const diagnostics = await session.call("GET", `/internal/cases/${caseId}/diagnostics`);
  results.push({
    token,
    case_id: caseId,
    complete_ms: complete,
    client_ms: seen,
    statuses: modules,
    http_statuses: [...new Set(session.statuses)].sort(),
    social: get(social.body, ["data"]),
    security: get(security.body, ["data"]),
    social_explain: get(socialExplained.body, ["explain", "items"]),
    diagnostics: diagnostics.body,
  });
  const socialDiag = get(diagnostics.body, ["modules", "social"]);
  console.log(
    `${token.mint} case ${caseId}: complete ${complete === null ? "no" : Math.round(complete)} ms, social ${String(modules["social"])} in ${String(get(socialDiag, ["ended_ms"]))} ms with ${String(get(socialDiag, ["totals", "calls"]))} calls, security ${String(modules["security"])}, credits ${String(get(diagnostics.body, ["totals", "credits"]))}, usd ${String(get(diagnostics.body, ["totals", "cost_usd"]))}, http ${[...new Set(session.statuses)].join(",")}`,
  );
  writeFileSync(outFile, JSON.stringify(results, null, 1));
}
