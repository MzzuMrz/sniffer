import type { z } from "zod";
import { defineModule } from "./define.js";

/**
 * 08 Watchlists & alerts. The module payload is empty: watches and alerts travel through their
 * own routes (/watches, /alerts).
 */
export const watchlistsModule = defineModule("watchlists", {});
export type WatchlistsPayload = z.infer<typeof watchlistsModule.payload>;
