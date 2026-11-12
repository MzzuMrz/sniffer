import { z } from "zod";
import { displayTextSchema } from "../primitives.js";
import { findingSchema, gapSchema, kvSchema } from "../shared.js";
import { defineModule } from "./define.js";

/** 01 Token overview: what the token is and what is known so far. */
export const overviewModule = defineModule("overview", {
  name: displayTextSchema,
  symbol: displayTextSchema,
  chips: z.array(displayTextSchema),
  intro: displayTextSchema,
  token: z.array(kvSchema),
  findings: z.array(findingSchema),
  gaps: z.array(gapSchema),
});
export type OverviewPayload = z.infer<typeof overviewModule.payload>;
