import { canonical } from "../providers/raw-store.js";

/*
 * Recorded provider answers for tests: real answers of mainnet, keyed by provider, path and request
 * body (never by URL: URLs carry the API key). `recordingFetch` wraps the real fetch to build a
 * fixture; `replayFetch` serves one, and answers 404 to anything it does not have.
 */

export type Recording = { requests: { key: string; status: number; body: unknown }[] };

export function requestKey(input: string | URL | Request, init?: RequestInit): string {
  const url = new URL(input instanceof Request ? input.url : String(input));
  url.searchParams.delete("api-key");
  const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
  /* JSON-RPC by method and params (the id may vary); a REST body (Parsed Events) whole. */
  const rpc = body === undefined ? undefined : "method" in body ? { method: body["method"], params: body["params"] } : body;
  return `${url.host}${url.pathname}${url.search}|${canonical(rpc ?? null)}`;
}

export function recordingFetch(recording: Recording, real: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const response = await real(input, init);
    const text = await response.clone().text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* keep text */
    }
    recording.requests.push({ key: requestKey(input, init), status: response.status, body });
    return response;
  };
}

export function replayFetch(recording: Recording, override?: (key: string) => Response | Promise<Response> | undefined): typeof fetch {
  const byKey = new Map(recording.requests.map(r => [r.key, r]));
  return async (input, init) => {
    const key = requestKey(input, init);
    const forced = await override?.(key);
    if (forced !== undefined) return forced;
    const hit = byKey.get(key);
    if (hit === undefined) return new Response(JSON.stringify({ error: `no recorded answer for ${key}` }), { status: 404 });
    return new Response(JSON.stringify(hit.body), { status: hit.status, headers: { "content-type": "application/json" } });
  };
}

/**
 * Answers the check that a mint exists before a live case is opened (one account, jsonParsed;
 * hardening B12) with a mint account, for every mint or the ones given; anything else goes to
 * `inner`. Recordings predate the check, and the queue tests use mints that exist nowhere.
 */
export function withMintCheck(inner: typeof fetch, mints: "any" | ReadonlySet<string> = "any"): typeof fetch {
  return async (input, init) => {
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as { method?: string; params?: unknown[] }) : undefined;
    const params = body?.params;
    const addresses = Array.isArray(params?.[0]) ? (params[0] as unknown[]) : [];
    const options = params?.[1] as { encoding?: string } | undefined;
    if (body?.method === "getMultipleAccounts" && addresses.length === 1 && options?.encoding === "jsonParsed") {
      const mint = String(addresses[0]);
      const exists = mints === "any" || mints.has(mint);
      const account = {
        lamports: 1_461_600,
        owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        executable: false,
        space: 82,
        data: { program: "spl-token", parsed: { type: "mint", info: { decimals: 6, supply: "1000000000000000", mintAuthority: null, freezeAuthority: null, isInitialized: true } } },
      };
      return Response.json({ jsonrpc: "2.0", id: 1, result: { context: { slot: 1 }, value: [exists ? account : null] } });
    }
    return inner(input, init);
  };
}
