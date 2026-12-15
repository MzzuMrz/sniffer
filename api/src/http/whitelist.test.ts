import { asc } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { allRoutes } from "../contract/index.js";
import { whitelist } from "../db/schema.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { testWallet } from "../testing/wallet.js";

/*
 * The whitelist (contract-changes.md C40, ADR 0044): POST /whitelist stores an email and a Solana wallet in
 * Postgres, one row per wallet, behind the session's CSRF token and a per-IP limit. The answer is the same
 * whether the wallet was new, so the route never says who is on the list; the email is never logged.
 */

let db: TestDatabase;
let api: TestApi;
let limited: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false });
  /* The same database, another API with the limits on: two joins a minute from one IP. */
  limited = await startTestApi({ databaseUrl: db.url, workers: false, env: { RATE_LIMITS: "true", RATE_LIMIT_AUTH_PER_MIN: "2" } });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await limited?.close();
  await db?.drop();
});

const refusal = z.object({ ok: z.literal(false), data: z.null(), error: z.object({ code: z.string(), message: z.string() }) }).loose();
const rows = () => api.runtime.database.db.select().from(whitelist).orderBy(asc(whitelist.id));
const rowOf = async (wallet: string) => (await rows()).filter(r => r.wallet === wallet);

describe("POST /whitelist", () => {
  it("stores the email, trimmed and lowercased, with the wallet, and answers the contract's envelope", async () => {
    const wallet = testWallet().address;
    const answer = await new HttpSession(api.url).call("POST", "/whitelist", { email: "  Cat.Owner@Example.COM ", wallet: ` ${wallet} ` });
    expect(answer.status).toBe(201);
    const body = parseOrFail(allRoutes.joinWhitelist.success, answer.body, "joined");
    expect(body.data).toEqual({ joined: true });
    expect(body.meta.read_at).toBeTruthy();
    const [row, ...more] = await rowOf(wallet);
    expect(more).toEqual([]);
    expect(row).toMatchObject({ wallet, email: "cat.owner@example.com" });
    expect(row?.createdAt).toBeInstanceOf(Date);
  });

  it("a wallet asked for again keeps its first row and gets the same answer", async () => {
    const wallet = testWallet().address;
    const first = await new HttpSession(api.url).call("POST", "/whitelist", { email: "first@example.com", wallet });
    const again = await new HttpSession(api.url).call("POST", "/whitelist", { email: "second@example.com", wallet });
    expect([first.status, again.status]).toEqual([201, 201]);
    expect(again.body).toMatchObject({ ok: true, data: { joined: true } });
    expect((await rowOf(wallet)).map(r => r.email)).toEqual(["first@example.com"]);
  });

  it("one email may come with more than one wallet", async () => {
    const [a, b] = [testWallet().address, testWallet().address];
    const session = new HttpSession(api.url);
    for (const wallet of [a, b]) expect((await session.call("POST", "/whitelist", { email: "shared@example.com", wallet })).status).toBe(201);
    expect((await rows()).filter(r => r.email === "shared@example.com").map(r => r.wallet).sort()).toEqual([a, b].sort());
  });

  it("an address that is not an email, or a wallet that is not a Solana address, is refused and nothing is stored", async () => {
    const before = (await rows()).length;
    const session = new HttpSession(api.url);
    const cases: [unknown, RegExp][] = [
      [{ email: "not-an-email", wallet: testWallet().address }, /valid email/],
      [{ email: `${"a".repeat(250)}@example.com`, wallet: testWallet().address }, /valid email/],
      [{ wallet: testWallet().address }, /valid email/],
      [{ email: "ok@example.com", wallet: "0xNotSolana" }, /Solana wallet/],
      [{ email: "ok@example.com" }, /Solana wallet/],
      ["just text", /valid email/],
    ];
    for (const [body, message] of cases) {
      const answer = await session.call("POST", "/whitelist", body);
      expect(answer.status).toBe(400);
      const refused = refusal.parse(answer.body);
      expect(refused.error.code).toBe("bad_request");
      expect(refused.error.message).toMatch(message);
    }
    expect((await rows()).length).toBe(before);
  });

  it("a request without the session's CSRF token is refused (a form posted from another site)", async () => {
    const forged = new HttpSession(api.url);
    forged.sendCsrf = false;
    const wallet = testWallet().address;
    const answer = await forged.call("POST", "/whitelist", { email: "forged@example.com", wallet });
    expect(answer.status).toBe(403);
    expect(refusal.parse(answer.body).error.code).toBe("csrf_invalid");
    expect(await rowOf(wallet)).toEqual([]);
  });

  it("one IP joins at most RATE_LIMIT_AUTH_PER_MIN times a minute: then 429 with Retry-After", async () => {
    const statuses: number[] = [];
    let last;
    for (let i = 0; i < 3; i++) {
      last = await new HttpSession(limited.url).call("POST", "/whitelist", { email: `limit${i}@example.com`, wallet: testWallet().address });
      statuses.push(last.status);
    }
    expect(statuses).toEqual([201, 201, 429]);
    expect(refusal.parse(last?.body).error.code).toBe("rate_limited");
    expect(Number(last?.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("never writes an email to the logs", async () => {
    await new HttpSession(api.url).call("POST", "/whitelist", { email: "private.person@example.com", wallet: testWallet().address });
    await new HttpSession(api.url).call("POST", "/whitelist", { email: "private.person@", wallet: testWallet().address });
    const lines = [...api.log.infos, ...api.log.errors, ...limited.log.infos, ...limited.log.errors].join("\n");
    expect(lines).not.toMatch(/@example\.com|private\.person/);
  });
});
