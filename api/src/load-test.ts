import { writeFileSync } from "node:fs";
import autocannon from "autocannon";

/**
 * `node dist/load-test.js <api-url> <demo|live> <out.json> [case ids...]`: load test with autocannon
 * (docs/backend/research/load-report.md). One run per route, each response time recorded, so the
 * percentiles are exact (autocannon itself reports p97.5, not p95).
 *
 *   demo: new case (POST /cases, a new visitor each time: session, seed and a build of nine jobs),
 *         reopen (GET /cases/0142) and the nine modules from the database.
 *   live: reopening analyzed cases (POST /cases with their mint: the existing case, no source is
 *         read), GET /cases/{id} and every module of every case, from the database.
 */

type Run = { route: string; requests: number; rps: number; p50: number; p95: number; p99: number; max: number; statuses: Record<string, number>; errors: number; connections: number; seconds: number };

const [apiUrl, mode, outFile, ...caseIds] = process.argv.slice(2);
if (apiUrl === undefined || (mode !== "demo" && mode !== "live") || outFile === undefined) {
  console.error("usage: node dist/load-test.js <api-url> <demo|live> <out.json> [case ids...]");
  process.exit(2);
}
const MODULES = ["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"];

const pct = (sorted: number[], p: number): number => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? 0;

async function run(route: string, options: { connections: number; seconds: number; requests: autocannon.Request[]; headers?: Record<string, string> }): Promise<Run> {
  const times: number[] = [];
  const statuses: Record<string, number> = {};
  const result = await new Promise<autocannon.Result>((resolve, reject) => {
    const instance = autocannon(
      { url: apiUrl ?? "", connections: options.connections, duration: options.seconds, requests: options.requests, headers: options.headers ?? {} },
      (error, answer) => (error === null || error === undefined ? resolve(answer) : reject(error)),
    );
    instance.on("response", (_client, statusCode, _bytes, responseTime) => {
      times.push(responseTime);
      statuses[String(statusCode)] = (statuses[String(statusCode)] ?? 0) + 1;
    });
  });
  const sorted = [...times].sort((a, b) => a - b);
  const out: Run = {
    route,
    requests: times.length,
    rps: Math.round(times.length / options.seconds),
    p50: Math.round(pct(sorted, 0.5) * 10) / 10,
    p95: Math.round(pct(sorted, 0.95) * 10) / 10,
    p99: Math.round(pct(sorted, 0.99) * 10) / 10,
    max: Math.round((sorted.at(-1) ?? 0) * 10) / 10,
    statuses,
    errors: result.errors + result.timeouts,
    connections: options.connections,
    seconds: options.seconds,
  };
  console.log(`${route}: ${out.requests} requests, ${out.rps}/s, p50 ${out.p50} ms, p95 ${out.p95} ms, p99 ${out.p99} ms, max ${out.max} ms, ${JSON.stringify(statuses)}, errors ${out.errors}`);
  return out;
}

/** A session cookie, as a browser would keep it. */
async function cookie(): Promise<string> {
  const response = await fetch(`${apiUrl}/queue`);
  return response.headers.getSetCookie()[0]?.split(";")[0] ?? "";
}

const runs: Run[] = [];
const json = { "content-type": "application/json" };
if (mode === "demo") {
  const mint = "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump";
  const session = await cookie();
  runs.push(await run("GET /cases/{id} (reopen)", { connections: 20, seconds: 20, headers: { cookie: session }, requests: [{ method: "GET", path: "/cases/0142" }] }));
  runs.push(await run("GET /cases/{id}/modules/{module} (cached)", { connections: 20, seconds: 20, headers: { cookie: session }, requests: MODULES.map(m => ({ method: "GET" as const, path: `/cases/0142/modules/${m}` })) }));
  /* Last: every request leaves a build of nine jobs for the workers, which would load the runs after it. */
  runs.push(await run("POST /cases (new visitor, new build)", { connections: 10, seconds: 20, requests: [{ method: "POST", path: "/cases", headers: json, body: JSON.stringify({ mint }) }] }));
  /* Meanwhile, with the workers busy with those builds: reopening again. */
  runs.push(await run("GET /cases/{id} (reopen, workers busy)", { connections: 20, seconds: 20, headers: { cookie: session }, requests: [{ method: "GET", path: "/cases/0142" }] }));
} else {
  const ids = caseIds.length > 0 ? caseIds : ["1001"];
  const mints: string[] = [];
  for (const id of ids) {
    const answer = (await (await fetch(`${apiUrl}/cases/${id}`)).json()) as { data: { mint: string } | null };
    if (answer.data !== null) mints.push(answer.data.mint);
  }
  const session = await cookie();
  runs.push(await run("POST /cases (reopen an analyzed mint)", { connections: 10, seconds: 20, headers: { cookie: session }, requests: mints.map(m => ({ method: "POST" as const, path: "/cases", headers: json, body: JSON.stringify({ mint: m }) })) }));
  runs.push(await run("GET /cases/{id} (reopen)", { connections: 20, seconds: 20, headers: { cookie: session }, requests: ids.map(id => ({ method: "GET" as const, path: `/cases/${id}` })) }));
  runs.push(await run("GET /cases/{id}/modules/{module} (cached)", { connections: 20, seconds: 20, headers: { cookie: session }, requests: ids.flatMap(id => MODULES.map(m => ({ method: "GET" as const, path: `/cases/${id}/modules/${m}` }))) }));
  /* A new visitor each time (no cookie): a session and its seed are created on every request. */
  runs.push(await run("GET /cases/{id} (new visitor)", { connections: 20, seconds: 20, requests: ids.map(id => ({ method: "GET" as const, path: `/cases/${id}` })) }));
}
writeFileSync(outFile, JSON.stringify({ mode, apiUrl, at: new Date().toISOString(), runs }, null, 1));
