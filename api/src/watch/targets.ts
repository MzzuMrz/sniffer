import { desc, eq, sql } from "drizzle-orm";
import type { WatchKind } from "../contract/index.js";
import type { Db } from "../db/client.js";
import { builds, cases, moduleResults } from "../db/schema.js";
import { grainFacts, W } from "../domain/fixtures/grain.js";
import { short } from "../format/index.js";

export type TargetRef = { address?: string; mint?: string; handle?: string };

/**
 * What a watch's display target is, complete. A full address or mint is itself; an @handle is a
 * handle (and the mint of a case whose social module shows it, for "posts about the mint"); a
 * $TICKER is the mint of a case whose overview shows it; a shortened address is a wallet of a case
 * (demo: GRAIN's). Anything else is left unresolved (null): the watch is kept, and the watch
 * service cannot evaluate it.
 */
export class TargetResolver {
  constructor(
    private readonly db: Db,
    private readonly demo: boolean,
  ) {}

  async resolve(kind: WatchKind, target: string): Promise<TargetRef | null> {
    const clean = target.trim();
    if (kind === "account") {
      const handle = /^@?([A-Za-z0-9_]{1,15})$/.exec(clean)?.[1];
      if (handle === undefined) return null;
      const mint = await this.mintShowing("social", `@${handle}`);
      return { handle, ...(mint === null ? {} : { mint }) };
    }
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)) return kind === "token" ? { mint: clean } : { address: clean };
    if (kind === "token" && clean.startsWith("$")) {
      const mint = await this.mintShowing("overview", `"symbol":"${clean.replace(/"/g, "")}"`);
      return mint === null ? null : { mint };
    }
    if (kind === "wallet" && this.demo) {
      const address = Object.values(W).find(a => short(a) === clean);
      return address === undefined ? null : { address };
    }
    return null;
  }

  /** The mint of the most recent case whose module payload contains `needle` (demo: GRAIN). */
  private async mintShowing(module: "social" | "overview", needle: string): Promise<string | null> {
    if (this.demo) {
      const grain = grainFacts();
      if (module === "overview" && needle === `"symbol":"$${grain.token.symbol}"`) return grain.token.mint;
      if (module === "social" && grain.social !== null && needle.toLowerCase() === `@${grain.social.profiles.at(-1)?.username ?? ""}`.toLowerCase()) return grain.token.mint;
    }
    const [row] = await this.db
      .select({ mint: cases.mint })
      .from(moduleResults)
      .innerJoin(builds, eq(builds.id, moduleResults.buildId))
      .innerJoin(cases, eq(cases.id, builds.caseId))
      .where(sql`${moduleResults.module} = ${module} and ${moduleResults.payload}::text like ${`%${needle}%`}`)
      .orderBy(desc(builds.createdAt))
      .limit(1);
    return row?.mint ?? null;
  }
}
