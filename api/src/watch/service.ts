import { createHash } from "node:crypto";
import { z } from "zod";
import type { HeliusClient } from "../providers/helius.js";
import type { ProviderHttp } from "../providers/http.js";
import { cdxInstant, WaybackClient, type CdxRow } from "../providers/wayback.js";
import { mentionsToken, parseProfileTitle } from "../live/social.js";
import { short } from "../format/index.js";
import { quote } from "../text/policy.js";
import { template } from "../text/templates.js";
import type { WatchRule } from "./catalog.js";
import type { WatchRow, WatchStore } from "./store.js";
import { addressesOf, evaluate, webhookBodySchema, type AlertDraft, type EnhancedTx } from "./webhook.js";

/**
 * The watch service (ADR 0021): a process apart from the API that only writes alerts. It receives
 * Helius webhooks for the watched wallets and tokens, and runs periodic jobs for what no webhook
 * covers: archive captures of watched accounts and changes in the share of related wallets. Every
 * alert carries its evidence (a transaction, a capture, two reads) or a gap, and one event never
 * fires two alerts (a redelivered webhook is recognised by its signature; an alert by its key).
 */

export type GroupsRead = { groups: { members: string[]; pct: number }[]; readAt: string };

export type WatchConfig = {
  /** What Helius sends back in `Authorization` (its `authHeader`): a webhook without it is refused. */
  webhookAuth: string;
  /** Where Helius reaches this service; without it, no webhook is registered. */
  publicUrl: string | undefined;
  socialIntervalMs: number;
  clusterIntervalMs: number;
  syncIntervalMs: number;
  minFundingLamports: number;
  /** Captured posts read per account and run. */
  postReads: number;
};

export type WatchDeps = {
  store: WatchStore;
  config: WatchConfig;
  helius?: HeliusClient;
  wayback?: WaybackClient;
  /** Helius webhook management (metered), with its API base and key. */
  webhooks?: { http: ProviderHttp; apiUrl: string; apiKey: string };
  /** The groups of related wallets of a token, read now (live holders and engine). */
  groups?: (mint: string) => Promise<GroupsRead | null>;
  now?: () => Date;
  log: { info(message: string): void; error(message: string): void };
  /** An alert was written: the time from its event (the metric of ADR 0021 and 0025). */
  onAlert?: (msFromEvent: number) => void;
};

const T = {
  capture: template(
    "watch.account.capture",
    (p: { handle: string; day: string }) => `New archive capture of @${p.handle} on ${p.day} (Wayback Machine).`,
    [{ handle: "graincoinsol", day: "2026-10-16" }],
  ),
  profile: template(
    "watch.account.profile",
    (p: { handle: string; day: string; what: string; before: string; after: string; since: string }) =>
      `A capture of @${p.handle} on ${p.day} shows its ${p.what} as ${p.after}; the capture of ${p.since} showed ${p.before}. The change happened between those two captures.`,
    [{ handle: "graincoinsol", day: "2026-10-17", what: "bio", before: '"fair launch, no team wallets"', after: '"community token"', since: "2026-03-20" }],
  ),
  post: template(
    "watch.account.post",
    (p: { handle: string; day: string; text: string }) => `A capture of ${p.day} shows a post by @${p.handle} that names the token: ${p.text}`,
    [{ handle: "graincoinsol", day: "2026-10-17", text: '"$GRAIN community week"' }],
  ),
  cluster: template(
    "watch.token.cluster",
    (p: { count: number; before: string; after: string; from: string; to: string }) =>
      `A group of ${p.count} related wallets went from ${p.before} to ${p.after} of supply between the holder reads of ${p.from} and ${p.to}.`,
    [{ count: 4, before: "18.4%", after: "19.1%", from: "2026-10-18 22:00", to: "2026-10-18 23:00" }],
  ),
  newCluster: template(
    "watch.token.new_cluster",
    (p: { count: number; after: string; to: string }) => `A group of ${p.count} related wallets holding ${p.after} of supply appears in the holder read of ${p.to}; it was not in the previous one.`,
    [{ count: 3, after: "6.2%", to: "2026-10-18 23:00" }],
  ),
};

const pct = (value: number): string => `${value.toFixed(1)}%`;
const minute = (iso: string): string => iso.slice(0, 16).replace("T", " ");

export class WatchService {
  private readonly now: () => Date;
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly running = new Set<Promise<unknown>>();

  constructor(private readonly deps: WatchDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /* ---- webhooks ---------------------------------------------------------------------------------- */

  /**
   * A webhook delivery: each transaction is stored once by signature, then evaluated. The answer
   * goes back as soon as the events are stored (Helius waits one second); evaluation follows.
   */
  async receive(body: unknown, authorization: string | undefined): Promise<{ status: 200 | 400 | 401; accepted: number; repeated: number }> {
    if (authorization !== this.deps.config.webhookAuth) return { status: 401, accepted: 0, repeated: 0 };
    const parsed = webhookBodySchema.safeParse(body);
    if (!parsed.success) return { status: 400, accepted: 0, repeated: 0 };
    const receivedAt = this.now();
    let accepted = 0;
    let repeated = 0;
    for (const tx of parsed.data) {
      const fresh = await this.deps.store.recordEvent(tx.signature, tx, receivedAt);
      if (!fresh) {
        repeated += 1;
        continue;
      }
      accepted += 1;
      this.track(this.process(tx, receivedAt));
    }
    return { status: 200, accepted, repeated };
  }

  /** Waits for the evaluations in flight (tests, shutdown). */
  async idle(): Promise<void> {
    while (this.running.size > 0) await Promise.allSettled(this.running);
  }

  private track(work: Promise<unknown>): void {
    const tracked = work.catch((error: unknown) => this.deps.log.error(`watch: ${error instanceof Error ? error.message : String(error)}`)).finally(() => this.running.delete(tracked));
    this.running.add(tracked);
  }

  /** Every watch the transaction touches, every rule: the alerts it fires, written once. */
  async process(tx: EnhancedTx, receivedAt: Date): Promise<number> {
    const watched = await this.deps.store.watchesTouching(addressesOf(tx));
    let fired = 0;
    for (const watch of watched) {
      const drafts = await evaluate(tx, watch.targetRef ?? {}, watch.rules as WatchRule[], {
        minFundingLamports: this.deps.config.minFundingLamports,
        isFirstActivity: (wallet, signature) => this.isFirstActivity(wallet, signature),
      });
      fired += await this.write(watch, drafts, receivedAt);
    }
    await this.deps.store.markProcessed(tx.signature, this.now());
    return fired;
  }

  private async write(watch: WatchRow, drafts: readonly AlertDraft[], receivedAt: Date): Promise<number> {
    let fired = 0;
    for (const draft of drafts) {
      const firedAt = this.now();
      if (await this.deps.store.addAlert(watch, draft, receivedAt, firedAt)) {
        fired += 1;
        this.deps.onAlert?.(firedAt.getTime() - draft.eventAt.getTime());
        this.deps.log.info(`alert ${draft.ruleId} for watch ${watch.publicId}: ${firedAt.getTime() - receivedAt.getTime()} ms after it arrived, ${firedAt.getTime() - draft.eventAt.getTime()} ms after the event`);
      }
    }
    return fired;
  }

  /** Whether this transaction is the wallet's first (its earliest signature); null if not readable. */
  private async isFirstActivity(wallet: string, signature: string): Promise<boolean | null> {
    if (this.deps.helius === undefined) return null;
    try {
      const page = await this.deps.helius.signatures(wallet, { sortOrder: "asc", limit: 2 }, { module: "watchlists" });
      return page.data.data[0]?.signature === signature;
    } catch {
      return null;
    }
  }

  /** Events stored and not evaluated (a stop in between): evaluated now. */
  async processPending(): Promise<void> {
    for (const event of await this.deps.store.pendingEvents()) {
      const tx = webhookBodySchema.element.safeParse(event.payload);
      if (tx.success) await this.process(tx.data, event.receivedAt);
    }
  }

  /* ---- jobs ------------------------------------------------------------------------------------- */

  /** Starts the periodic jobs; each also runs once now. */
  start(): void {
    const every = (ms: number, job: () => Promise<void>, name: string) => {
      const run = () => this.track(job().catch((error: unknown) => this.deps.log.error(`watch ${name}: ${error instanceof Error ? error.message : String(error)}`)));
      run();
      this.timers.push(setInterval(run, ms));
    };
    this.track(this.processPending());
    every(this.deps.config.syncIntervalMs, () => this.syncWebhook(), "webhook sync");
    every(this.deps.config.socialIntervalMs, () => this.pollAccounts(), "accounts");
    every(this.deps.config.clusterIntervalMs, () => this.pollClusters(), "clusters");
  }

  async stop(): Promise<void> {
    for (const timer of this.timers) clearInterval(timer);
    await this.idle();
  }

  /**
   * Keeps one Helius webhook (enhanced) on every watched wallet and mint. Edited only when the set
   * changes, or where it delivers: its URL or its secret (a tunnel's URL and secret change on every
   * start, ADR 0028; 100 credits per edit). Without a public URL nothing is registered, and the log
   * says so. The secret is never stored: only a hash of URL and secret, to notice a change.
   */
  async syncWebhook(): Promise<void> {
    const hooks = this.deps.webhooks;
    if (hooks === undefined || this.deps.config.publicUrl === undefined) return;
    const addresses = await this.deps.store.watchedAddresses();
    const webhookURL = `${this.deps.config.publicUrl.replace(/\/$/, "")}/webhooks/helius`;
    const target = createHash("sha256").update(`${webhookURL}\n${this.deps.config.webhookAuth}`).digest("hex");
    const known = await this.deps.store.state<{ id: string; addresses: string[]; target?: string }>("helius-webhook");
    if (known !== undefined && JSON.stringify(known.addresses) === JSON.stringify(addresses) && known.target === target) return;
    if (addresses.length === 0 && known === undefined) return;
    if (addresses.length === 0 && known !== undefined) {
      /* Nothing left to watch: the webhook goes (an empty one is not an edit Helius takes, and it would cost for nothing). */
      const gone = new URL(`v0/webhooks/${known.id}`, hooks.apiUrl.replace(/\/?$/, "/"));
      gone.searchParams.set("api-key", hooks.apiKey);
      await hooks.http.request(
        {
          provider: "helius",
          endpoint: "webhooks/delete",
          url: gone.toString(),
          method: "DELETE",
          query: { delete: known.id },
          ttlMs: 0,
          responseType: "text",
          keep: () => "",
          schema: z.string(),
          credits: () => 0,
        },
        { module: "watchlists" },
      );
      await this.deps.store.deleteState("helius-webhook");
      this.deps.log.info(`watch: Helius webhook ${known.id} deleted, nothing is watched`);
      return;
    }
    const url = new URL(known === undefined ? "v0/webhooks" : `v0/webhooks/${known.id}`, hooks.apiUrl.replace(/\/?$/, "/"));
    url.searchParams.set("api-key", hooks.apiKey);
    const body = {
      webhookURL,
      transactionTypes: ["ANY"],
      accountAddresses: addresses,
      webhookType: "enhanced",
      authHeader: this.deps.config.webhookAuth,
    };
    const answer = await hooks.http.request(
      {
        provider: "helius",
        endpoint: known === undefined ? "webhooks/create" : "webhooks/edit",
        url: url.toString(),
        method: known === undefined ? "POST" : "PUT",
        body,
        query: { addresses, edit: known?.id ?? null },
        ttlMs: 0,
        /* Helius answers with the whole webhook, its authHeader included: only the id is kept and stored. */
        keep: payload => ({ webhookID: typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>)["webhookID"] : undefined }),
        schema: z.object({ webhookID: z.string() }),
        credits: () => 100,
        estimate: 100,
      },
      { module: "watchlists" },
    );
    await this.deps.store.setState("helius-webhook", { id: answer.data.webhookID, addresses, target }, this.now());
    this.deps.log.info(`watch: Helius webhook ${answer.data.webhookID} covers ${addresses.length} addresses`);
  }

  /**
   * Watched accounts, through the Wayback Machine: new captures, a profile that changed between two
   * captures, a captured post that names the token. The first run only remembers where things
   * stand: nothing that happened before the watch is alerted.
   */
  async pollAccounts(): Promise<void> {
    const wayback = this.deps.wayback;
    if (wayback === undefined) return;
    const byHandle = new Map<string, WatchRow[]>();
    for (const watch of await this.deps.store.watchesOfKind("account")) {
      const handle = watch.targetRef?.handle;
      if (handle !== undefined) byHandle.set(handle, [...(byHandle.get(handle) ?? []), watch]);
    }
    for (const [handle, watched] of byHandle) {
      type Seen = { last: string; username?: string; bio?: string; captured_at?: string; url?: string; posts_last?: string };
      const key = `account:${handle.toLowerCase()}`;
      const seen = await this.deps.store.state<Seen>(key);
      const ctx = { module: "watchlists" as const };
      const rows = (
        await Promise.all([`x.com/${handle}`, `twitter.com/${handle}`].map(url => wayback.cdx({ url, limit: 200, ...(seen === undefined ? {} : { from: seen.last }) }, ctx).then(a => a.data)))
      )
        .flat()
        .filter(row => seen === undefined || row.timestamp > seen.last)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      const newest = rows.filter(r => r.statuscode === "200" && r.mimetype.startsWith("text/html")).at(-1);
      const profile = newest === undefined ? null : await wayback.capture(newest.timestamp, newest.original, ctx).then(a => a.data).catch(() => null);
      const title = parseProfileTitle(profile?.title ?? null);
      const next: Seen = {
        ...seen,
        last: rows.at(-1)?.timestamp ?? seen?.last ?? "0",
        ...(title === null || newest === undefined
          ? {}
          : {
              username: title.handle,
              ...(profile === null || profile.description === null ? {} : { bio: profile.description }),
              captured_at: cdxInstant(newest.timestamp),
              url: WaybackClient.replayUrl(newest.timestamp, newest.original),
            }),
      };
      if (seen !== undefined) {
        for (const watch of watched) await this.accountAlerts(watch, handle, rows, seen, next);
      }
      await this.deps.store.setState(key, next, this.now());
    }
  }

  private async accountAlerts(watch: WatchRow, handle: string, rows: readonly CdxRow[], seen: { username?: string; bio?: string; captured_at?: string; url?: string; posts_last?: string }, next: { username?: string; bio?: string; captured_at?: string; url?: string }): Promise<void> {
    const received = this.now();
    const rules = (watch.rules as WatchRule[]).map(r => r.rule_id);
    const drafts: AlertDraft[] = [];
    if (rules.includes("account.new_capture")) {
      for (const row of rows) {
        const at = cdxInstant(row.timestamp);
        drafts.push({
          ruleId: "account.new_capture",
          dedupKey: `account.new_capture|@${handle}|${row.timestamp}|${row.original}`,
          text: T.capture({ handle, day: at.slice(0, 10) }),
          eventAt: new Date(at),
          evidence: [{ kind: "capture", url: WaybackClient.replayUrl(row.timestamp, row.original), captured_at: at }],
        });
      }
    }
    if (rules.includes("account.profile_change") && next.captured_at !== undefined && next.url !== undefined && seen.captured_at !== undefined && seen.url !== undefined) {
      for (const [what, before, after] of [
        ["username", seen.username, next.username],
        ["bio", seen.bio, next.bio],
      ] as const) {
        if (before === undefined || after === undefined || before === after) continue;
        drafts.push({
          ruleId: "account.profile_change",
          dedupKey: `account.profile_change|@${handle}|${what}|${next.captured_at}`,
          text: T.profile({ handle, day: next.captured_at.slice(0, 10), what, before: what === "bio" ? quote(before) : `@${before}`, after: what === "bio" ? quote(after) : `@${after}`, since: seen.captured_at.slice(0, 10) }),
          eventAt: new Date(next.captured_at),
          evidence: [
            { kind: "capture", url: seen.url, captured_at: seen.captured_at },
            { kind: "capture", url: next.url, captured_at: next.captured_at },
          ],
        });
      }
    }
    const mint = watch.targetRef?.mint;
    if (rules.includes("account.posts_about_mint") && mint !== undefined && this.deps.wayback !== undefined) {
      const wayback = this.deps.wayback;
      const ctx = { module: "watchlists" as const };
      const posts = (
        await Promise.all(
          [`x.com/${handle}/status/`, `twitter.com/${handle}/status/`].map(url =>
            wayback.cdx({ url, matchType: "prefix", limit: 100, ...(seen.posts_last === undefined ? {} : { from: seen.posts_last }) }, ctx).then(a => a.data).catch(() => [] as CdxRow[]),
          ),
        )
      )
        .flat()
        .filter(r => r.statuscode === "200" && (seen.posts_last === undefined || r.timestamp > seen.posts_last))
        .slice(-this.deps.config.postReads);
      for (const row of posts) {
        const extract = await wayback.capture(row.timestamp, row.original, ctx).then(a => a.data).catch(() => null);
        const text = extract?.description;
        if (text === undefined || text === null || !mentionsToken(text, mint, "")) continue;
        const at = cdxInstant(row.timestamp);
        drafts.push({
          ruleId: "account.posts_about_mint",
          dedupKey: `account.posts_about_mint|@${handle}|${row.original}`,
          text: T.post({ handle, day: at.slice(0, 10), text: quote(text) }),
          eventAt: new Date(at),
          evidence: [{ kind: "capture", url: WaybackClient.replayUrl(row.timestamp, row.original), captured_at: at }],
        });
      }
    }
    await this.write(watch, drafts, received);
  }

  /**
   * Watched tokens with the cluster rule: the groups of related wallets read now against the last
   * read; a group whose share moved more than the rule's threshold, or that appeared, fires. The
   * first read only sets where things stand.
   */
  async pollClusters(): Promise<void> {
    const groupsOf = this.deps.groups;
    if (groupsOf === undefined) return;
    const byMint = new Map<string, WatchRow[]>();
    for (const watch of await this.deps.store.watchesOfKind("token")) {
      const mint = watch.targetRef?.mint;
      if (mint !== undefined && (watch.rules as WatchRule[]).some(r => r.rule_id === "token.cluster_change_over")) byMint.set(mint, [...(byMint.get(mint) ?? []), watch]);
    }
    for (const [mint, watched] of byMint) {
      /*
       * Reading a mint's groups is the core of an analysis: only for mints with a case, which went
       * through the free quota or a verified payment (ADR 0027). A watch on any other mint never reads.
       */
      if (!(await this.deps.store.hasCase(mint))) continue;
      /* One mint that cannot be read (a provider error, an address that does not decode) never stops the others' alerts. */
      let read: GroupsRead | null;
      try {
        read = await groupsOf(mint);
      } catch (error) {
        this.deps.log.error(`watch clusters: the groups of ${short(mint)} could not be read: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      if (read === null) continue;
      const key = `cluster:${mint}`;
      const before = await this.deps.store.state<GroupsRead>(key);
      await this.deps.store.setState(key, read, this.now());
      if (before === undefined) continue;
      for (const watch of watched) {
        const rule = (watch.rules as WatchRule[]).find(r => r.rule_id === "token.cluster_change_over");
        const threshold = Number(rule?.params["min_pct"] ?? 0.5);
        const drafts: AlertDraft[] = [];
        for (const group of read.groups) {
          /* The same group: the one of the previous read that shares most of its members. */
          const match = before.groups
            .map(g => ({ g, shared: g.members.filter(m => group.members.includes(m)).length }))
            .sort((a, b) => b.shared - a.shared)[0];
          const same = match !== undefined && match.shared * 2 >= Math.max(match.g.members.length, group.members.length);
          const evidence = [
            { kind: "read" as const, source: "helius-rpc", read_at: before.readAt },
            { kind: "read" as const, source: "helius-rpc", read_at: read.readAt },
          ];
          const id = [...group.members].sort().join(",").slice(0, 400);
          if (same && match !== undefined && Math.abs(group.pct - match.g.pct) > threshold) {
            drafts.push({
              ruleId: "token.cluster_change_over",
              dedupKey: `token.cluster_change_over|${mint}|${id}|${read.readAt}`,
              text: T.cluster({ count: group.members.length, before: pct(match.g.pct), after: pct(group.pct), from: minute(before.readAt), to: minute(read.readAt) }),
              eventAt: new Date(read.readAt),
              evidence,
            });
          } else if (!same && group.pct > threshold) {
            drafts.push({
              ruleId: "token.cluster_change_over",
              dedupKey: `token.cluster_change_over|${mint}|${id}|${read.readAt}`,
              text: T.newCluster({ count: group.members.length, after: pct(group.pct), to: minute(read.readAt) }),
              eventAt: new Date(read.readAt),
              evidence,
            });
          }
        }
        await this.write(watch, drafts, this.now());
      }
      this.deps.log.info(`watch: ${short(mint)} read ${read.groups.length} groups`);
    }
  }
}
