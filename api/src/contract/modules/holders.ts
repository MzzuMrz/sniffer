import { concentrationMetricsSchema } from "../accounting.js";
import { custodyFactSchema } from "../../domain/facts.js";
import { z } from "zod";
import { linkSchema } from "../link.js";
import { displayTextSchema } from "../primitives.js";
import { kvSchema } from "../shared.js";
import { defineModule } from "./define.js";

/** Segment classes of the supply bar. They are CSS classes of the frontend. */
export const supplyClassSchema = z.enum(["pool", "clu", "oth", "oth faded", "rest"]);
export type SupplyClass = z.infer<typeof supplyClassSchema>;

export const supplySegmentSchema = z.strictObject({
  cls: supplyClassSchema,
  pct: z.number().min(0).max(100),
  label: displayTextSchema,
});
export type SupplySegment = z.infer<typeof supplySegmentSchema>;

/** Node kinds of the holder map; a plain holder carries no `kind`. */
export const nodeKindSchema = z.enum(["known", "clu", "fund", "zero"]);
export type NodeKind = z.infer<typeof nodeKindSchema>;

/** A wallet on the holder map. `x` and `y` are positions on the frontend's 760 x 460 canvas. */
export const holderNodeSchema = z.strictObject({
  x: z.number(),
  y: z.number(),
  pct: z.number().min(0).max(100),
  label: displayTextSchema,
  kind: nodeKindSchema.optional(),
});
export type HolderNode = z.infer<typeof holderNodeSchema>;

/** 02 Holder connections: who holds the supply and which wallets are related. */
export const holdersModule = defineModule("holders", {
  holders: displayTextSchema,
  concentration: concentrationMetricsSchema.optional(),
  custody: z.array(custodyFactSchema).optional(),
  supply: z.array(supplySegmentSchema),
  nodes: z.record(z.string().min(1), holderNodeSchema),
  links: z.array(linkSchema),
  groups: z.array(kvSchema),
});
export type HoldersPayload = z.infer<typeof holdersModule.payload>;
