import type { Claim } from "../db/schema.js";
import type { Signal } from "../signals/derive.js";
import { z } from "zod";
import { moduleIdSchema, type ModuleId } from "../contract/index.js";
import type { ExplainItem, PresentedCase } from "../presenters/index.js";

/** Faults the `x-demo-fault` header can force on a module. */
export const demoFaultSchema = z.enum(["failed", "partial", "timeout"]);
export type DemoFault = z.infer<typeof demoFaultSchema>;
export type DemoFaults = Partial<Record<ModuleId, DemoFault>>;

/**
 * Parses `x-demo-fault: security=failed, deployer=timeout` (`:` works too). Entries that name an
 * unknown module or fault are returned apart so the caller can log them; they are not applied.
 */
export function parseDemoFaults(header: string | string[] | undefined): { faults: DemoFaults; ignored: string[] } {
  const faults: DemoFaults = {};
  const ignored: string[] = [];
  const raw = Array.isArray(header) ? header.join(",") : (header ?? "");
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (trimmed === "") continue;
    const [name, fault] = trimmed.split(/[=:]/).map(part => part.trim());
    const module = moduleIdSchema.safeParse(name);
    const kind = demoFaultSchema.safeParse(fault);
    if (module.success && kind.success) faults[module.data] = kind.data;
    else ignored.push(trimmed);
  }
  return { faults, ignored };
}

/** A gap a module records about itself (rule 4). */
export type ModuleGap = { tag: string; text: string };

/** What a source answers for one module of one build. */
export type ModuleReading = {
  /** The module payload in contract shape, without `sources`. */
  payload: Record<string, unknown>;
  sources: string[];
  readAt: Date;
  partial: boolean;
  gaps: ModuleGap[];
  /** Evidence aliases the payload cites. */
  cites: string[];
  /** What explain mode answers for this module (presenters/explain.ts); empty when a source has none. */
  explain?: ExplainItem[];
  /** The links and findings it shows, with their evidence and gaps: checked on write (R0). */
  claims?: Claim[];
  /** The case in short (C26), with the summary module only. */
  signals?: Signal[];
};

/** A source that did not answer or answered with an error. Ends the module `failed`. */
export class SourceUnavailableError extends Error {
  readonly tag = "source_unavailable";
}

export type ReadRequest = {
  /** Epoch ms at which the source answers (the demo's simulated latency). */
  answerAt: number;
  fault: DemoFault | undefined;
  signal: AbortSignal;
  /** The build this read is for: live sources read the mint and meter each call against it. */
  build?: { id: string; caseId: string; mint: string; refresh?: boolean };
};

export interface ModuleSource {
  read(module: ModuleId, request: ReadRequest): Promise<ModuleReading>;
}

/** Resolves at `until`, or rejects as soon as `signal` aborts. */
export function sleepUntil(until: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    /* Node fires an overflowing delay (Infinity included) after 1 ms, so "never" sets no timer. */
    const timer = Number.isFinite(until) ? setTimeout(done, Math.max(0, until - Date.now())) : undefined;
    function done(): void {
      signal?.removeEventListener("abort", abort);
      resolve();
    }
    function abort(): void {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

/**
 * The demo adapter: every module answers its payload of case 0142, as the engine and the presenters
 * derived it from GRAIN's facts, after the latency the mock uses. Any mint gets the same case, as in
 * the mock. Faults are forced per build.
 */
export class DemoModuleSource implements ModuleSource {
  constructor(private readonly demo: PresentedCase) {}

  async read(module: ModuleId, request: ReadRequest): Promise<ModuleReading> {
    if (request.fault === "timeout") {
      /* The source never answers: only the runner's deadline ends this. */
      await sleepUntil(Number.POSITIVE_INFINITY, request.signal);
    }
    await sleepUntil(request.answerAt, request.signal);
    if (request.fault === "failed") {
      throw new SourceUnavailableError(`demo fault: the source of ${module} failed (x-demo-fault)`);
    }

    const presented = this.demo.modules[module];
    const gaps: ModuleGap[] = [...presented.gaps];
    if (request.fault === "partial") {
      gaps.push({ tag: "partial", text: `demo fault: part of the sources of ${module} did not answer (x-demo-fault)` });
    }
    return {
      payload: structuredClone(presented.payload),
      sources: [...presented.sources],
      readAt: new Date(),
      partial: presented.partial || request.fault === "partial",
      gaps,
      cites: [...presented.cites],
      explain: structuredClone(presented.explain),
      claims: structuredClone(presented.claims),
      signals: structuredClone(presented.signals),
    };
  }
}
