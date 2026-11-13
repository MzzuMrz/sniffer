import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { authNonceDataSchema, meDataSchema, notesDataSchema, watchesDataSchema } from "../contract/index.js";
import { SESSION_COOKIE } from "../http/session.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { signIn, testWallet } from "../testing/wallet.js";
import { verifySignature } from "./siws.js";

/*
 * Sign-in with a wallet (ADR 0022) over HTTP: the wallet signs a message (never a transaction)
 * with a one-use nonce that expires; the session cookie is httpOnly and changes on sign-in; the
 * anonymous session's notes and watches move to the wallet; notes are private per user; the shared
 * view exposes neither notes nor the owner.
 */

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false, env: { AUTH_DOMAIN: "threadline.test", AUTH_URI: "https://threadline.test", AUTH_NONCE_TTL_MS: "1500" } });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const data = <T>(schema: z.ZodType<T>, body: unknown): T => parseOrFail(z.object({ ok: z.literal(true), data: schema }).loose(), body, "answer").data;
const errorCode = (body: unknown): string => parseOrFail(z.object({ ok: z.literal(false), error: z.object({ code: z.string() }) }).loose(), body, "error").error.code;
const challenge = async (session: HttpSession, wallet: string) => data(authNonceDataSchema, (await session.call("POST", "/auth/nonce", { wallet })).body);
const notes = async (session: HttpSession) => data(notesDataSchema, (await session.call("GET", "/cases/0142/notes")).body).map(n => n.text);
const watches = async (session: HttpSession) => data(watchesDataSchema, (await session.call("GET", "/watches")).body);

describe("sign-in with a wallet", () => {
  it("signs a message that names the site, the wallet, a nonce and its expiry, and says it is not a transaction", async () => {
    const session = new HttpSession(api.url);
    const wallet = testWallet();
    const issued = await challenge(session, wallet.address);
    expect(issued.message.split("\n").slice(0, 2)).toEqual(["threadline.test wants you to sign in with your Solana account:", wallet.address]);
    expect(issued.message).toContain("This is a message, not a transaction: signing it moves no funds and grants no permission.");
    expect(issued.message).toContain(`Nonce: ${issued.nonce}`);
    expect(issued.message).toMatch(/\nURI: https:\/\/threadline\.test\n/);
    expect(issued.message).toMatch(new RegExp(`Expiration Time: ${issued.expires_at}$`));
    /* The signature is over the text's bytes; any change breaks it. */
    const signature = wallet.signMessage(issued.message);
    expect(verifySignature(wallet.address, issued.message, signature)).toBe(true);
    expect(verifySignature(wallet.address, `${issued.message} `, signature)).toBe(false);
    expect(verifySignature(testWallet().address, issued.message, signature)).toBe(false);
  });

  it("signs in: a new httpOnly session cookie, and /auth/me names the wallet", async () => {
    const session = new HttpSession(api.url);
    const wallet = testWallet();
    expect(data(meDataSchema, (await session.call("GET", "/auth/me")).body)).toEqual({ wallet: null, free_analysis_used: false });
    const before = session.cookie;
    const issued = await challenge(session, wallet.address);
    const answer = await session.call("POST", "/auth/verify", { wallet: wallet.address, message: issued.message, signature: wallet.signMessage(issued.message) });
    expect(answer.status).toBe(200);
    expect(data(meDataSchema, answer.body)).toEqual({ wallet: wallet.address, free_analysis_used: false });
    const setCookie = answer.headers.getSetCookie().find(c => c.startsWith(`${SESSION_COOKIE}=`)) ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(session.cookie).not.toBe(before);
    expect(data(meDataSchema, (await session.call("GET", "/auth/me")).body).wallet).toBe(wallet.address);
  });

  it("a nonce works once, for its session, wallet and exact message, and not after it expires", async () => {
    const wallet = testWallet();
    const session = new HttpSession(api.url);
    const issued = await challenge(session, wallet.address);
    const body = { wallet: wallet.address, message: issued.message, signature: wallet.signMessage(issued.message) };
    /* Another session (another browser) cannot spend it. */
    const thief = new HttpSession(api.url);
    await thief.call("GET", "/auth/me");
    expect(errorCode((await thief.call("POST", "/auth/verify", body)).body)).toBe("nonce_invalid");
    /* A signature that is not the wallet's. */
    expect(errorCode((await session.call("POST", "/auth/verify", { ...body, signature: testWallet().signMessage(issued.message) })).body)).toBe("bad_signature");
    /* A message the server did not issue, signed by the wallet: still refused. */
    const forged = issued.message.replace("threadline.test wants", "evil.test wants");
    expect(errorCode((await session.call("POST", "/auth/verify", { ...body, message: forged, signature: wallet.signMessage(forged) })).body)).toBe("nonce_invalid");
    expect((await session.call("POST", "/auth/verify", body)).status).toBe(200);
    /* Replayed: refused. */
    const replay = new HttpSession(api.url);
    replay.cookie = session.cookie;
    expect(errorCode((await replay.call("POST", "/auth/verify", body)).body)).toBe("nonce_invalid");
    /* Expired (AUTH_NONCE_TTL_MS = 1.5 s here). */
    const late = new HttpSession(api.url);
    const old = await challenge(late, wallet.address);
    await new Promise(resolve => setTimeout(resolve, 1_700));
    const expired = await late.call("POST", "/auth/verify", { wallet: wallet.address, message: old.message, signature: wallet.signMessage(old.message) });
    expect(expired.status).toBe(401);
    expect(errorCode(expired.body)).toBe("nonce_invalid");
  });

  it("moves the anonymous session's notes and watches to the wallet, once, and from every browser it signs in from", async () => {
    const wallet = testWallet();
    const laptop = new HttpSession(api.url);
    await laptop.call("POST", "/cases/0142/notes", { text: "funder looks like a payout service" });
    await laptop.call("POST", "/watches", { kind: "wallet", target: "Rt5kQm2Na9bAWfTU1QzrpJ4m2nVYgvd7gsr8xNu2mNa", rule: "creates a token" });
    const seedWatches = (await watches(laptop)).length - 1;
    const anonymousCookie = laptop.cookie;
    expect((await signIn(laptop, wallet)).status).toBe(200);
    expect(await notes(laptop)).toContain("funder looks like a payout service");
    expect((await watches(laptop)).map(w => w.target)).toContain("Rt5kQm2Na9bAWfTU1QzrpJ4m2nVYgvd7gsr8xNu2mNa");

    /* A phone, anonymous first, with its own note, then the same wallet: both notes, the seed once. */
    const phone = new HttpSession(api.url);
    await phone.call("POST", "/cases/0142/notes", { text: "checked the LP burn" });
    expect((await signIn(phone, wallet)).status).toBe(200);
    expect(await notes(phone)).toEqual(expect.arrayContaining(["funder looks like a payout service", "checked the LP burn"]));
    expect((await notes(phone)).filter(n => n === "funder looks like a payout service")).toHaveLength(1);
    expect(await watches(phone)).toHaveLength(seedWatches + 1);

    /* The cookie used before signing in no longer reaches the wallet's data. */
    const stale = new HttpSession(api.url);
    stale.cookie = anonymousCookie;
    expect(await notes(stale)).not.toContain("funder looks like a payout service");
    expect(data(meDataSchema, (await stale.call("GET", "/auth/me")).body).wallet).toBeNull();
  });

  it("notes are private per user; the shared view has no notes and nothing about the owner", async () => {
    const alice = new HttpSession(api.url);
    const aliceWallet = testWallet();
    await signIn(alice, aliceWallet);
    await alice.call("POST", "/cases/0142/notes", { text: "alice's private hunch" });
    const bob = new HttpSession(api.url);
    await signIn(bob, testWallet());
    expect(await notes(bob)).not.toContain("alice's private hunch");
    for (const viewer of [alice, bob, new HttpSession(api.url)]) {
      const shared = JSON.stringify((await viewer.call("GET", "/cases/0142/share")).body);
      expect(shared).not.toContain("alice's private hunch");
      expect(shared).not.toContain(aliceWallet.address);
      expect(shared).not.toContain("notes");
    }
  });

  it("signs out: the cookie is cleared and the next request is a new anonymous visitor", async () => {
    const session = new HttpSession(api.url);
    await signIn(session, testWallet());
    await session.call("POST", "/cases/0142/notes", { text: "before signing out" });
    expect((await session.call("POST", "/auth/logout")).status).toBe(200);
    expect(data(meDataSchema, (await session.call("GET", "/auth/me")).body).wallet).toBeNull();
    expect(await notes(session)).not.toContain("before signing out");
  });

  it("refuses a write from an origin that is not the web's", async () => {
    const session = new HttpSession(api.url);
    const answer = await session.call("POST", "/cases/0142/notes", { text: "from another site" }, { origin: "https://evil.example" });
    expect(answer.status).toBe(403);
    expect(await notes(session)).not.toContain("from another site");
  });
});
