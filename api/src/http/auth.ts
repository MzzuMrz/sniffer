import { Body, Controller, Get, Inject, Post, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { authNonceInputSchema, authVerifyInputSchema } from "../contract/index.js";
import { analysisQueue } from "../db/schema.js";
import { walletEligible } from "../auth/eligibility.js";
import { verifySignature } from "../auth/siws.js";
import { isDayCapRefusal } from "../providers/errors.js";
import type { Runtime } from "../runtime.js";
import { checkAnswer, fail, messages, ok, type RouteResult } from "./envelope.js";
import { CSRF_HEADER, principalOf, SESSION_COOKIE, setSessionCookie } from "./session.js";
import { siteOf } from "./site.js";
import { RUNTIME } from "./tokens.js";

async function send(reply: FastifyReply, runtime: Runtime, result: Promise<RouteResult> | RouteResult): Promise<void> {
  const answer = checkAnswer(await result, message => runtime.log.error(message));
  for (const [name, value] of Object.entries(answer.headers ?? {})) void reply.header(name, value);
  await reply.code(answer.status).send(answer.body);
}

/**
 * Sign-in with a wallet (ADR 0022). The web asks for a challenge for a wallet, has the wallet sign
 * the message (signMessage, never signTransaction), and sends wallet, message and signature back.
 * The answer sets a new session cookie (httpOnly); the anonymous session's notes and watches move
 * to the user.
 */
@Controller()
export class AuthController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  @Post("auth/nonce")
  async nonce(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Body() body: unknown): Promise<void> {
    const route = "POST /auth/nonce";
    const input = authNonceInputSchema.safeParse(body);
    if (!input.success) return send(reply, this.runtime, fail("authNonce", route, "bad_request", messages.badWallet));
    const { auth, config } = this.runtime;
    /* AUTH_DOMAIN=auto: the message names the host the page was opened on (a tunnel's URL changes on every start). */
    const site = siteOf(req, config);
    const issued = await auth.issueNonce(principalOf(req).sessionId, input.data.wallet, site, config.auth.nonceTtlMs, new Date());
    return send(
      reply,
      this.runtime,
      ok("authNonce", route, { nonce: issued.nonce, message: issued.message, expires_at: issued.expiresAt.toISOString().replace(/\.\d{3}Z$/, "Z") }),
    );
  }

  @Post("auth/verify")
  async verify(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Body() body: unknown): Promise<void> {
    const route = "POST /auth/verify";
    const input = authVerifyInputSchema.safeParse(body);
    if (!input.success) return send(reply, this.runtime, fail("authVerify", route, "bad_request", messages.badSignIn));
    const { wallet, message, signature } = input.data;
    const nonce = /^Nonce: ([0-9a-f]{32})$/m.exec(message)?.[1];
    const principal = principalOf(req);
    const now = new Date();
    /* The signature first: a wrong one does not spend the challenge of the session that asked for it. */
    if (!verifySignature(wallet, message, signature)) return send(reply, this.runtime, fail("authVerify", route, "bad_signature", messages.badSignature));
    const spent = nonce === undefined ? { ok: false as const } : await this.runtime.auth.consumeNonce({ nonce, sessionId: principal.sessionId, wallet, message }, now);
    if (!spent.ok) return send(reply, this.runtime, fail("authVerify", route, "nonce_invalid", messages.nonceInvalid));
    const signedIn = await this.runtime.auth.signIn(principal.sessionId, wallet, now, this.runtime.config.auth.sessionMaxAgeS);
    setSessionCookie(reply, signedIn.sessionId, { secure: this.runtime.config.cookieSecure }, this.runtime.config.auth.sessionMaxAgeS);
    /* A new session, a new CSRF token: the answer hands it over. */
    const fresh = await this.runtime.auth.principal(signedIn.sessionId, now);
    if (fresh !== undefined && fresh.csrf !== null) void reply.header(CSRF_HEADER, fresh.csrf);
    this.runtime.log.info("signed in", { user_id: signedIn.user.id, moved_notes: signedIn.moved.notes, moved_watches: signedIn.moved.watches });
    return send(
      reply,
      this.runtime,
      ok("authVerify", route, { wallet, free_analysis_used: await this.freeUsed(signedIn.user.id), ...this.adminFlag(wallet), ...(await this.eligibility(signedIn.user.id, wallet)) }),
    );
  }

  @Post("auth/logout")
  async logout(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    await this.runtime.auth.signOut(principalOf(req).sessionId);
    void reply.clearCookie(SESSION_COOKIE, { path: "/" });
    void reply.removeHeader(CSRF_HEADER);
    return send(reply, this.runtime, ok("authLogout", "POST /auth/logout", { signed_out: true }));
  }

  @Get("auth/me")
  async me(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    const user = principalOf(req).user;
    return send(
      reply,
      this.runtime,
      ok("getMe", "GET /auth/me", {
        wallet: user?.wallet ?? null,
        free_analysis_used: user === null ? false : await this.freeUsed(user.id),
        ...(user === null ? {} : this.adminFlag(user.wallet)),
        ...(user === null ? {} : await this.eligibility(user.id, user.wallet)),
      }),
    );
  }

  /** `admin: true` for a wallet of ADMIN_WALLETS; nothing for anyone else. */
  private adminFlag(wallet: string): { admin?: true } {
    return this.runtime.config.adminWallets.has(wallet) ? { admin: true } : {};
  }

  /**
   * Live mode (C28): whether the wallet may take a free analysis, said when it signs in, so the page
   * does not promise one that POST /cases would refuse. Admin wallets skip the check (ADR 0028).
   */
  private async eligibility(userId: string, wallet: string): Promise<{ eligible?: boolean | null }> {
    if (this.runtime.config.dataMode !== "live") return {};
    if (this.runtime.config.adminWallets.has(wallet)) return { eligible: true };
    try {
      const answer = await walletEligible(this.runtime, userId, wallet, this.runtime.config.queue.walletFirstTxBefore);
      return { eligible: answer === null ? null : answer === "ok" };
    } catch (error) {
      /* Today's credit cap: not checked now, which is what null says. POST /cases says when it resets. */
      if (isDayCapRefusal(error)) return { eligible: null };
      throw error;
    }
  }

  /** GET /queue: the free week as numbers (quota, used, left, when it closes, waiting and building). */
  @Get("queue")
  async queue(@Res() reply: FastifyReply): Promise<void> {
    return send(reply, this.runtime, ok("getQueue", "GET /queue", await this.runtime.queue.summary(new Date())));
  }

  private async freeUsed(userId: string): Promise<boolean> {
    const [row] = await this.runtime.database.db
      .select({ id: analysisQueue.id })
      .from(analysisQueue)
      .where(and(eq(analysisQueue.userId, userId), eq(analysisQueue.free, true)))
      .limit(1);
    return row !== undefined;
  }
}
