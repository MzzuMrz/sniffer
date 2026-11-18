import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { alerts, authNonces, builds, notes, sessions, snapshots, users, watches } from "../db/schema.js";
import { newNonce, signInMessage } from "./siws.js";

export type UserRow = typeof users.$inferSelect;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who is calling: the cookie's session and, once signed in, the user and the session that holds their data. */
export type Principal = {
  /** The cookie's session. */
  sessionId: string;
  /** Where notes, snapshots, watches and alerts live: the session itself, or the user's data session. */
  ownerId: string;
  user: { id: string; wallet: string } | null;
  /** The session's CSRF token; null for a request without a session (a read that stores nothing). */
  csrf: string | null;
};

/** A request without a cookie that only reads: no row, no cookie (hardening B11). Matches no row. */
export const NO_SESSION: Principal = { sessionId: "00000000-0000-0000-0000-000000000000", ownerId: "00000000-0000-0000-0000-000000000000", user: null, csrf: null };

/** An anonymous session lives this long after its last use (hardening B11). */
export const ANONYMOUS_TTL_MS = 30 * 24 * 3600 * 1000;

export type NonceProblem = "unknown" | "used" | "expired" | "other_session" | "other_wallet" | "other_message";

/**
 * Sign-in with a wallet (ADR 0022): challenges, users, and the move of an anonymous session's notes
 * and watches to the user when it signs in. A signed-in user's data lives in a session row of its
 * own that no cookie ever names, so an old anonymous cookie never reaches it.
 */
export class AuthStore {
  constructor(private readonly db: Db) {}

  /** The session a cookie names, unless it expired. An anonymous one in use is kept alive (its expiry slides, at most once a day). */
  async principal(sessionId: string, now = new Date()): Promise<Principal | undefined> {
    if (!UUID.test(sessionId)) return undefined;
    const [row] = await this.db
      .select({ id: sessions.id, csrf: sessions.csrfToken, expiresAt: sessions.expiresAt, userId: users.id, wallet: users.wallet, data: users.dataSessionId })
      .from(sessions)
      .leftJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, sessionId), or(isNull(sessions.expiresAt), gt(sessions.expiresAt, now))));
    if (row === undefined) return undefined;
    if (row.userId === null || row.wallet === null || row.data === null) {
      const renewed = new Date(now.getTime() + ANONYMOUS_TTL_MS);
      if (row.expiresAt !== null && renewed.getTime() - row.expiresAt.getTime() > 24 * 3600 * 1000) {
        await this.db.update(sessions).set({ expiresAt: renewed }).where(eq(sessions.id, row.id));
      }
      return { sessionId: row.id, ownerId: row.id, user: null, csrf: row.csrf };
    }
    return { sessionId: row.id, ownerId: row.data, user: { id: row.userId, wallet: row.wallet }, csrf: row.csrf };
  }

  /** A challenge for `wallet`, bound to the asking session, valid for `ttlMs`. */
  async issueNonce(sessionId: string, wallet: string, site: { domain: string; uri: string }, ttlMs: number, now: Date) {
    const nonce = newNonce();
    const expiresAt = new Date(now.getTime() + ttlMs);
    const message = signInMessage({ domain: site.domain, uri: site.uri, wallet, nonce, issuedAt: now, expiresAt });
    await this.db.insert(authNonces).values({ nonce, sessionId, wallet, message, issuedAt: now, expiresAt });
    return { nonce, message, expiresAt };
  }

  /**
   * Spends a nonce once: only for the session that asked for it, the wallet it names and the exact
   * message it issued, before it expires. Two requests with the same nonce: one wins.
   */
  async consumeNonce(input: { nonce: string; sessionId: string; wallet: string; message: string }, now: Date): Promise<{ ok: true } | { ok: false; problem: NonceProblem }> {
    const [row] = await this.db.select().from(authNonces).where(eq(authNonces.nonce, input.nonce));
    if (row === undefined) return { ok: false, problem: "unknown" };
    if (row.sessionId !== input.sessionId) return { ok: false, problem: "other_session" };
    if (row.wallet !== input.wallet) return { ok: false, problem: "other_wallet" };
    if (row.message !== input.message) return { ok: false, problem: "other_message" };
    if (row.usedAt !== null) return { ok: false, problem: "used" };
    if (row.expiresAt.getTime() <= now.getTime()) return { ok: false, problem: "expired" };
    const spent = await this.db
      .update(authNonces)
      .set({ usedAt: now })
      .where(and(eq(authNonces.nonce, input.nonce), isNull(authNonces.usedAt), gt(authNonces.expiresAt, now)))
      .returning({ nonce: authNonces.nonce });
    return spent.length === 1 ? { ok: true } : { ok: false, problem: "used" };
  }

  /**
   * Signs `wallet` in from the anonymous session `anonId`: creates the user the first time, moves the
   * anonymous session's notes, snapshots, watches, alerts and builds to the user's data (dropping
   * the copies it already has), deletes the anonymous session and returns a new session for the
   * cookie (a new id: the one used before signing in is never promoted).
   */
  async signIn(anonId: string, wallet: string, now: Date, maxAgeS = 30 * 24 * 3600): Promise<{ sessionId: string; user: UserRow; moved: { notes: number; watches: number } }> {
    return this.db.transaction(async tx => {
      let [user] = await tx.select().from(users).where(eq(users.wallet, wallet)).for("update");
      if (user === undefined) {
        /* The user's data session: no cookie names it, it never expires. */
        const [data] = await tx.insert(sessions).values({ expiresAt: null }).returning({ id: sessions.id });
        if (data === undefined) throw new Error("could not create the user's data session");
        [user] = await tx.insert(users).values({ wallet, dataSessionId: data.id, lastSignInAt: now }).returning();
        if (user === undefined) throw new Error("could not create the user");
      } else {
        await tx.update(users).set({ lastSignInAt: now }).where(eq(users.id, user.id));
      }
      const data = user.dataSessionId;
      const [anon] = await tx.select({ userId: sessions.userId }).from(sessions).where(eq(sessions.id, anonId));
      let moved = { notes: 0, watches: 0 };
      /* Only an anonymous session hands its rows over; a signed-in one is just replaced. */
      if (anon !== undefined && anon.userId === null && anonId !== data) {
        await tx.execute(sql`
          delete from ${notes} a using ${notes} d
          where a.session_id = ${anonId} and d.session_id = ${data}
            and a.case_id = d.case_id and a.text = d.text and a.at = d.at`);
        const movedNotes = await tx.update(notes).set({ sessionId: data }).where(eq(notes.sessionId, anonId)).returning({ seq: notes.seq });

        await tx.execute(sql`
          delete from ${snapshots} a using ${snapshots} d
          where a.session_id = ${anonId} and d.session_id = ${data}
            and a.case_id = d.case_id and a.public_id = d.public_id and a.taken_at = d.taken_at`);
        /*
         * Snapshots are never updated (rule 5, a trigger refuses it): they are copied, content and
         * date unchanged, and the originals deleted. Ids count per case ("snap-N"): where the user
         * already has some for a case, the copies continue the count.
         */
        await tx.execute(sql`
          insert into ${snapshots} (session_id, case_id, public_id, taken_at, "by", "values")
          select ${data}, a.case_id,
                 case when d.n > 0 then 'snap-' || (d.n + row_number() over (partition by a.case_id order by a.seq)) else a.public_id end,
                 a.taken_at, a."by", a."values"
          from ${snapshots} a
          left join lateral (select count(*) as n from ${snapshots} x where x.session_id = ${data} and x.case_id = a.case_id) d on true
          where a.session_id = ${anonId}
          order by a.seq`);
        await tx.delete(snapshots).where(eq(snapshots.sessionId, anonId));

        /* The same watch in both (the seed's, or one made twice) is kept once; its alerts go with the kept one. */
        await tx.execute(sql`
          delete from ${watches} a using ${watches} d
          where a.session_id = ${anonId} and d.session_id = ${data}
            and a.kind = d.kind and a.target = d.target and a.rule = d.rule`);
        await tx.execute(sql`
          update ${watches} a set public_id = 'w' || (extract(epoch from a.created_at) * 1000)::bigint || '-' || a.seq
          where a.session_id = ${anonId}
            and exists (select 1 from ${watches} d where d.session_id = ${data} and d.public_id = a.public_id)`);
        const movedWatches = await tx.update(watches).set({ sessionId: data }).where(eq(watches.sessionId, anonId)).returning({ seq: watches.seq });

        await tx.execute(sql`
          delete from ${alerts} a using ${alerts} d
          where a.session_id = ${anonId} and d.session_id = ${data}
            and (a.public_id = d.public_id or (a.dedup_key is not null and a.dedup_key = d.dedup_key))`);
        await tx.update(alerts).set({ sessionId: data }).where(eq(alerts.sessionId, anonId));
        await tx.update(builds).set({ sessionId: data }).where(eq(builds.sessionId, anonId));
        moved = { notes: movedNotes.length, watches: movedWatches.length };
      }
      await tx.delete(sessions).where(eq(sessions.id, anonId));
      const [fresh] = await tx.insert(sessions).values({ userId: user.id, expiresAt: new Date(now.getTime() + maxAgeS * 1000) }).returning({ id: sessions.id });
      if (fresh === undefined) throw new Error("could not create the signed-in session");
      return { sessionId: fresh.id, user, moved };
    });
  }

  /** Ends a session; its owner's data stays with the user. */
  async signOut(sessionId: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
  }

  async user(id: string): Promise<UserRow | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row;
  }

  async recordHistory(userId: string, hasHistory: boolean, firstTxAt: Date | null, at: Date): Promise<void> {
    await this.db.update(users).set({ hasHistory, firstTxAt, historyCheckedAt: at }).where(eq(users.id, userId));
  }
}
