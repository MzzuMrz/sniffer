import { readFileSync } from "node:fs";
import vm from "node:vm";
import { differencesScript, type Difference } from "../presenters/grain-differences.js";

/**
 * Loads the frontend's contract files (web/js/data.js and web/js/mock-api.js) for the contract
 * tests. Both are classic scripts that declare top-level constants, so they are evaluated in one
 * `vm` context, in the order index.html loads them. The files are only read, never written.
 */

const WEB_JS = new URL("../../../web/js/", import.meta.url);

/** Constants data.js declares, plus `api` from mock-api.js. */
const EXPORTED = ["A", "EVIDENCE", "MODULES", "LEVELS", "FIXTURE", "SEED", "WATCH_RULES", "api"] as const;
type ExportedName = (typeof EXPORTED)[number];

/** The mock simulates latency with timers; dividing every delay keeps their order and saves the wait. */
const TIME_SCALE = 20;

export type WebContract = {
  /** A constant of data.js in wire form (after a JSON round trip). */
  constant(name: Exclude<ExportedName, "api">): unknown;
  /** Names of the functions `api` exposes. */
  methodNames(): string[];
  /** Number of declared parameters of a method of `api` (`Function.length`). */
  arity(name: string): number;
  /** A non-function member of `api`, in wire form. */
  member(name: string): unknown;
  /** Calls a method of `api` with the live arguments and returns what it returns, untouched. */
  invoke(name: string, ...args: unknown[]): unknown;
  /** Calls an async method of `api` and returns its answer in wire form. */
  call(name: string, ...args: unknown[]): Promise<unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** What travels over the wire: JSON. Also moves values out of the vm realm. */
export const toWire = (value: unknown): unknown => {
  const text = JSON.stringify(value);
  if (text === undefined) return undefined;
  const parsed: unknown = JSON.parse(text);
  return parsed;
};

/**
 * Evaluates both scripts in a fresh context: every call gets its own mock state. With `differences`,
 * the closed list of differences is applied to FIXTURE and EVIDENCE between the two scripts.
 * `timeScale` divides the mock's delays (20 by default; 1 is the mock's own pace).
 */
export function loadWebContract(options: { differences?: readonly Difference[]; timeScale?: number } = {}): WebContract {
  const scale = options.timeScale ?? TIME_SCALE;
  const context = vm.createContext({
    console,
    setTimeout: (fn: () => void, ms = 0) => setTimeout(fn, ms / scale),
    clearTimeout,
  });
  for (const file of ["data.js", "mock-api.js"]) {
    const url = new URL(file, WEB_JS);
    new vm.Script(readFileSync(url, "utf8"), { filename: url.pathname }).runInContext(context);
    /* With `differences`, data.js shows what the engine derives (presenters/grain-differences.ts). */
    if (file === "data.js" && options.differences !== undefined) {
      new vm.Script(differencesScript(options.differences), { filename: "grain-differences.js" }).runInContext(context);
    }
  }
  /* Top-level `const` is not a property of the global object, but it is in scope for a later script. */
  const scope: unknown = vm.runInContext(`({ ${EXPORTED.join(", ")} })`, context);
  if (!isRecord(scope)) throw new Error("web contract scripts did not evaluate to an object");
  const api = scope["api"];
  if (!isRecord(api)) throw new Error("mock-api.js did not define `api`");

  const invoke = (name: string, ...args: unknown[]): unknown => {
    const method = api[name];
    if (typeof method !== "function") throw new Error(`api.${name} is not a function`);
    const result: unknown = Reflect.apply(method, api, args);
    return result;
  };

  return {
    constant: name => toWire(scope[name]),
    methodNames: () => Object.keys(api).filter(key => typeof api[key] === "function"),
    arity: name => {
      const method = api[name];
      if (typeof method !== "function") throw new Error(`api.${name} is not a function`);
      return method.length;
    },
    member: name => toWire(api[name]),
    invoke,
    call: async (name, ...args) => toWire(await invoke(name, ...args)),
  };
}
