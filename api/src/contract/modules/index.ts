import { z } from "zod";
import type { ModuleId } from "../primitives.js";
import { casesModule } from "./cases.js";
import { deployerModule } from "./deployer.js";
import { fundingModule } from "./funding.js";
import { holdersModule } from "./holders.js";
import { overviewModule } from "./overview.js";
import { securityModule } from "./security.js";
import { socialModule } from "./social.js";
import { summaryModule } from "./summary.js";
import { watchlistsModule } from "./watchlists.js";

export * from "./cases.js";
export * from "./deployer.js";
export * from "./funding.js";
export * from "./holders.js";
export * from "./overview.js";
export * from "./security.js";
export * from "./social.js";
export * from "./summary.js";
export * from "./watchlists.js";

/** The nine modules, keyed by id. */
export const modules = {
  overview: overviewModule,
  holders: holdersModule,
  security: securityModule,
  deployer: deployerModule,
  funding: fundingModule,
  social: socialModule,
  summary: summaryModule,
  watchlists: watchlistsModule,
  cases: casesModule,
} as const satisfies { [Id in ModuleId]: { id: Id } };

/**
 * `data` of GET /cases/{id}/modules/{module}: `{ module, status, ...payload }`, discriminated by
 * `module`. A payload that carries `partial` must agree with `status`.
 */
export const moduleDataSchema = z
  .discriminatedUnion("module", [
    overviewModule.data,
    holdersModule.data,
    securityModule.data,
    deployerModule.data,
    fundingModule.data,
    socialModule.data,
    summaryModule.data,
    watchlistsModule.data,
    casesModule.data,
  ])
  .refine(data => !("partial" in data) || data.partial === undefined || data.partial === (data.status === "partial"), {
    message: "`partial` must agree with `status`",
    path: ["partial"],
  });
export type ModuleData = z.infer<typeof moduleDataSchema>;

/** All module payloads as data.js stores them: FIXTURE, one entry per module, nothing else. */
export const fixtureSchema = z.strictObject({
  overview: overviewModule.fixture,
  holders: holdersModule.fixture,
  security: securityModule.fixture,
  deployer: deployerModule.fixture,
  funding: fundingModule.fixture,
  social: socialModule.fixture,
  summary: summaryModule.fixture,
  watchlists: watchlistsModule.fixture,
  cases: casesModule.fixture,
});
export type Fixture = z.infer<typeof fixtureSchema>;
