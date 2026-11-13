import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allRoutes } from "../contract/index.js";
import { breakingChanges } from "./breaking.js";
import { checkAgainst } from "./cli.js";
import { buildOpenApi, ROUTE_DOCS } from "./spec.js";

/*
 * The OpenAPI document (ADR 0026): generated from the contract, committed as generated, every route
 * in it; and the breaking-change check that CI runs, against mutations of the real document.
 */

type Doc = Record<string, unknown> & { info: { version: string } };
type Json = Record<string, unknown>;
const generated = () => buildOpenApi() as Doc;
const clone = (doc: Doc): Doc => JSON.parse(JSON.stringify(doc)) as Doc;
/** The object at `keys` inside a JSON document (throws if a step is missing). */
const at = (node: unknown, ...keys: string[]): Json => {
  let current = node;
  for (const key of keys) {
    if (typeof current !== "object" || current === null) throw new Error(`no ${key} in ${keys.join(".")}`);
    current = (current as Json)[key];
  }
  if (typeof current !== "object" || current === null) throw new Error(`nothing at ${keys.join(".")}`);
  return current as Json;
};
const op = (doc: Doc, path: string, method: string): Json => at(doc, "paths", path, method);
const success = (doc: Doc, path: string, method: string, status = "200"): Json => at(op(doc, path, method), "responses", status, "content", "application/json", "schema");
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

describe("OpenAPI document", () => {
  it("is committed exactly as the contract generates it", () => {
    const committed = readFileSync(new URL("../../openapi/openapi.json", import.meta.url), "utf8");
    expect(committed).toBe(`${JSON.stringify(generated(), null, 2)}\n`);
  });

  it("documents every route of the contract, with its success and its error codes by status", () => {
    const doc = generated();
    expect(Object.keys(ROUTE_DOCS).sort()).toEqual(Object.keys(allRoutes).sort());
    const create = op(doc, "/cases", "post");
    expect(Object.keys(at(create, "responses"))).toEqual(expect.arrayContaining(["201", "400", "401", "403", "429", "503"]));
    expect(at(create, "responses", "403", "content", "application/json", "schema", "properties", "error", "properties", "code")["enum"]).toEqual(
      expect.arrayContaining(["wallet_not_eligible", "free_analysis_used", "quota_exhausted"]),
    );
    expect(at(success(doc, "/cases/{id}", "get"), "properties", "data", "properties")).toHaveProperty("queue");
  });
});

describe("breaking changes", () => {
  const base = generated();

  it("a field removed from an answer, or one that may now be missing, is breaking", () => {
    const removed = clone(base);
    delete at(success(removed, "/cases/{id}", "get"), "properties", "data", "properties")["opened_at"];
    expect(breakingChanges(base, removed)).toContainEqual(expect.stringContaining("GET /cases/{id} 200.data.opened_at: removed"));
    const optional = clone(base);
    const data = at(success(optional, "/cases/{id}", "get"), "properties", "data");
    data["required"] = strings(data["required"]).filter(r => r !== "mint");
    expect(breakingChanges(base, optional)).toContainEqual(expect.stringContaining(".data.mint: may now be missing"));
  });

  it("a new value in a closed set of an answer is breaking; a new error code is not", () => {
    const status = clone(base);
    const values = at(success(status, "/cases/{id}", "get"), "properties", "data", "properties", "modules", "additionalProperties");
    values["enum"] = [...strings(values["enum"]), "paused"];
    expect(breakingChanges(base, status).join("\n")).toContain('new value "paused"');
    const code = clone(base);
    const errorCode = at(op(code, "/cases", "post"), "responses", "403", "content", "application/json", "schema", "properties", "error", "properties", "code");
    errorCode["enum"] = [...strings(errorCode["enum"]), "paid_plan_required"];
    expect(breakingChanges(base, code)).toEqual([]);
  });

  it("a new required field in a request, or a route removed, is breaking; a new optional answer field is not", () => {
    const required = clone(base);
    const body = at(op(required, "/cases", "post"), "requestBody", "content", "application/json", "schema");
    at(body, "properties")["payment"] = { type: "string" };
    body["required"] = [...strings(body["required"]), "payment"];
    expect(breakingChanges(base, required)).toContainEqual("POST /cases body.payment: now required");
    const gone = clone(base);
    delete at(gone, "paths")["/queue"];
    expect(breakingChanges(base, gone)).toContainEqual("GET /queue: removed");
    const added = clone(base);
    at(success(added, "/queue", "get"), "properties", "data", "properties")["eta_s"] = { type: "number" };
    expect(breakingChanges(base, added)).toEqual([]);
  });

  it("CI fails a breaking change that keeps the major, and any change that keeps the version", () => {
    /* Versions fixed here, whatever CONTRACT_VERSION is today. */
    const released = clone(base);
    released.info.version = "1.0.0";
    const published = { version: "1.0.0", doc: released };
    const broken = clone(released);
    delete at(broken, "paths")["/queue"];
    broken.info.version = "1.1.0";
    expect(checkAgainst(broken, published).ok).toBe(false);
    broken.info.version = "2.0.0";
    expect(checkAgainst(broken, published).ok).toBe(true);
    const additive = clone(released);
    at(success(additive, "/queue", "get"), "properties", "data", "properties")["eta_s"] = { type: "number" };
    expect(checkAgainst(additive, published).ok).toBe(false);
    additive.info.version = "1.1.0";
    expect(checkAgainst(additive, published).ok).toBe(true);
    expect(checkAgainst(released, published).ok).toBe(true);
  });
});
