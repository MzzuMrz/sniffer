/*
 * Breaking changes between two OpenAPI documents (ADR 0026): what a client written against the old
 * one can no longer rely on. Answers (responses) may add fields; they may not drop or loosen one,
 * widen a type or add a value to a closed enum. Requests (bodies, parameters) may accept more; they
 * may not require something new or accept less. Unions are compared branch by branch.
 *
 * Not caught (documented limits): a stricter pattern, format, length or range.
 */

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The JSON types a schema admits (null included), from `type`, `const`, `enum` and `anyOf`. */
function typesOf(s: Json): Set<string> {
  if (Array.isArray(s["anyOf"]) || Array.isArray(s["oneOf"])) return new Set(arr(s["anyOf"] ?? s["oneOf"]).filter(isObj).flatMap(b => [...typesOf(b)]));
  const t = s["type"];
  if (typeof t === "string") return new Set([t === "integer" ? "number" : t]);
  if (Array.isArray(t)) return new Set(t.map(x => (x === "integer" ? "number" : String(x))));
  const values = "const" in s ? [s["const"]] : arr(s["enum"]);
  if (values.length > 0) return new Set(values.map(v => (v === null ? "null" : typeof v)));
  return new Set(["any"]);
}

/** Values of a closed set (enum or const), or null when the schema is not one. */
function valuesOf(s: Json): unknown[] | null {
  if ("const" in s) return [s["const"]];
  if (Array.isArray(s["enum"])) return s["enum"];
  return null;
}

const nonNull = (s: Json): Json => {
  const branches = arr(s["anyOf"]).filter(isObj);
  const rest = branches.filter(b => b["type"] !== "null");
  return branches.length === 2 && rest.length === 1 && rest[0] !== undefined ? rest[0] : s;
};

export function schemaBreaks(before: unknown, after: unknown, direction: "response" | "request", at: string): string[] {
  if (!isObj(before) || !isObj(after)) return [];
  const out: string[] = [];
  const oldTypes = typesOf(before);
  const newTypes = typesOf(after);
  if (!oldTypes.has("any")) {
    if (direction === "response") {
      for (const t of newTypes) if (!oldTypes.has(t)) out.push(`${at}: the answer may now be ${t}`);
    } else if (!newTypes.has("any")) {
      for (const t of oldTypes) if (!newTypes.has(t)) out.push(`${at}: a ${t} is no longer accepted`);
    }
  }
  const oldValues = valuesOf(before);
  const newValues = valuesOf(after);
  if (oldValues !== null && newValues !== null) {
    const has = (list: unknown[], v: unknown) => list.some(x => JSON.stringify(x) === JSON.stringify(v));
    if (direction === "response" && after["x-extensible-enum"] !== true) {
      for (const v of newValues) if (!has(oldValues, v)) out.push(`${at}: new value ${JSON.stringify(v)} in a closed set`);
    }
    if (direction === "request") for (const v of oldValues) if (!has(newValues, v)) out.push(`${at}: ${JSON.stringify(v)} is no longer accepted`);
  }
  const b = nonNull(before);
  const a = nonNull(after);
  const oldProps = isObj(b["properties"]) ? b["properties"] : {};
  const newProps = isObj(a["properties"]) ? a["properties"] : {};
  const oldRequired = new Set(arr(b["required"]).map(String));
  const newRequired = new Set(arr(a["required"]).map(String));
  for (const [name, schema] of Object.entries(oldProps)) {
    const next = newProps[name];
    if (next === undefined) {
      if (direction === "response") out.push(`${at}.${name}: removed`);
      else if (a["additionalProperties"] === false) out.push(`${at}.${name}: no longer accepted`);
      continue;
    }
    if (direction === "response" && oldRequired.has(name) && !newRequired.has(name)) out.push(`${at}.${name}: may now be missing`);
    out.push(...schemaBreaks(schema, next, direction, `${at}.${name}`));
  }
  if (direction === "request") for (const name of newRequired) if (!oldRequired.has(name)) out.push(`${at}.${name}: now required`);
  if (isObj(b["items"]) && isObj(a["items"])) out.push(...schemaBreaks(b["items"], a["items"], direction, `${at}[]`));
  /* Maps (z.record): their values, and their keys. */
  if (isObj(b["additionalProperties"]) && isObj(a["additionalProperties"])) out.push(...schemaBreaks(b["additionalProperties"], a["additionalProperties"], direction, `${at}{}`));
  if (isObj(b["propertyNames"]) && isObj(a["propertyNames"])) out.push(...schemaBreaks(b["propertyNames"], a["propertyNames"], direction, `${at}{key}`));
  const oldBranches = arr(b["anyOf"] ?? b["oneOf"]).filter(isObj);
  const newBranches = arr(a["anyOf"] ?? a["oneOf"]).filter(isObj);
  if (oldBranches.length > 0 && newBranches.length > 0) {
    if (direction === "response" && newBranches.length > oldBranches.length) out.push(`${at}: the answer has ${newBranches.length - oldBranches.length} new shape(s)`);
    if (direction === "request" && newBranches.length < oldBranches.length) out.push(`${at}: ${oldBranches.length - newBranches.length} shape(s) no longer accepted`);
    for (let i = 0; i < Math.min(oldBranches.length, newBranches.length); i++) out.push(...schemaBreaks(oldBranches[i], newBranches[i], direction, `${at}|${i}`));
  }
  return out;
}

/** Every breaking change from `before` to `after`, one line each. */
export function breakingChanges(before: Json, after: Json): string[] {
  const out: string[] = [];
  const oldPaths = isObj(before["paths"]) ? before["paths"] : {};
  const newPaths = isObj(after["paths"]) ? after["paths"] : {};
  for (const [path, ops] of Object.entries(oldPaths)) {
    if (!isObj(ops)) continue;
    for (const [method, op] of Object.entries(ops)) {
      const label = `${method.toUpperCase()} ${path}`;
      const next = isObj(newPaths[path]) ? (newPaths[path] as Json)[method] : undefined;
      if (!isObj(op)) continue;
      if (!isObj(next)) {
        out.push(`${label}: removed`);
        continue;
      }
      const oldParams = arr(op["parameters"]).filter(isObj).filter(p => p["required"] === true).map(p => String(p["name"]));
      for (const p of arr(next["parameters"]).filter(isObj)) {
        if (p["required"] === true && !oldParams.includes(String(p["name"]))) out.push(`${label}: new required parameter ${String(p["name"])}`);
      }
      const body = (o: Json) => ((((o["requestBody"] as Json | undefined)?.["content"] as Json | undefined)?.["application/json"] as Json | undefined)?.["schema"]);
      if (body(op) === undefined && body(next) !== undefined && (next["requestBody"] as Json)["required"] === true) out.push(`${label}: now requires a body`);
      out.push(...schemaBreaks(body(op), body(next), "request", `${label} body`));
      const oldResponses = isObj(op["responses"]) ? op["responses"] : {};
      const newResponses = isObj(next["responses"]) ? next["responses"] : {};
      for (const [status, response] of Object.entries(oldResponses)) {
        const success = status.startsWith("2");
        const replaced = newResponses[status];
        if (!isObj(replaced)) {
          if (success) out.push(`${label}: no longer answers ${status}`);
          continue;
        }
        const schema = (r: unknown) => (isObj(r) ? (Object.values(isObj(r["content"]) ? r["content"] : {})[0] as Json | undefined)?.["schema"] : undefined);
        out.push(...schemaBreaks(schema(response), schema(replaced), "response", `${label} ${status}`));
      }
    }
  }
  return out;
}

export const major = (version: string): number => Number(version.split(".")[0] ?? "0");

/** Semver order of x.y.z strings. */
export const compareVersions = (a: string, b: string): number => {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
};
