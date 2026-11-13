import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { breakingChanges, compareVersions, major } from "./breaking.js";
import { buildOpenApi } from "./spec.js";

/*
 * `node dist/openapi/cli.js generate|check|publish` (pnpm openapi, openapi:check, openapi:publish),
 * ADR 0026:
 *   generate: writes api/openapi/openapi.json from api/src/contract.
 *   check:    compares it with the last published version (api/openapi/published/<version>.json):
 *             fails on a breaking change that keeps the major, and on any change that keeps the
 *             version. Part of `pnpm verify`, so CI runs it on every push.
 *   publish:  copies the current document to published/<version>.json (when it is released to the front).
 */

const ROOT = new URL("../../openapi/", import.meta.url);
const CURRENT = new URL("openapi.json", ROOT);
const PUBLISHED = new URL("published/", ROOT);
const render = (doc: unknown) => `${JSON.stringify(doc, null, 2)}\n`;

type Doc = Record<string, unknown> & { info: { version: string } };

export function latestPublished(): { version: string; doc: Doc } | null {
  if (!existsSync(PUBLISHED)) return null;
  const versions = readdirSync(PUBLISHED)
    .map(f => /^(\d+\.\d+\.\d+)\.json$/.exec(f)?.[1])
    .filter((v): v is string => v !== undefined)
    .sort(compareVersions);
  const version = versions.at(-1);
  if (version === undefined) return null;
  return { version, doc: JSON.parse(readFileSync(new URL(`${version}.json`, PUBLISHED), "utf8")) as Doc };
}

/** What `check` decides, so the test can call it without a process. */
export function checkAgainst(current: Doc, published: { version: string; doc: Doc } | null): { ok: boolean; lines: string[] } {
  if (published === null) return { ok: true, lines: ["no published version yet: nothing to compare"] };
  const version = current.info.version;
  const breaking = breakingChanges(published.doc, current);
  const same = render(current) === render(published.doc);
  const lines = breaking.map(b => `breaking: ${b}`);
  if (same) return { ok: true, lines: [`openapi ${version}: same as the published ${published.version}`] };
  if (compareVersions(version, published.version) <= 0) {
    return { ok: false, lines: [...lines, `the contract changed but its version (${version}) is not above the published ${published.version}: bump it in src/contract/version.ts`] };
  }
  if (breaking.length > 0 && major(version) <= major(published.version)) {
    return { ok: false, lines: [...lines, `${breaking.length} breaking change(s) without a new major: ${published.version} -> ${version}. Bump the major (and tell the front: docs/backend/api-changelog.md), or make the change additive.`] };
  }
  return { ok: true, lines: [...lines, `openapi ${version}: ${breaking.length === 0 ? "additive" : "breaking, with a new major"} change from ${published.version}`] };
}

const command = process.argv[2];
if (command === "generate" || command === "check" || command === "publish") {
  const doc = buildOpenApi() as Doc;
  if (command === "generate") {
    mkdirSync(ROOT, { recursive: true });
    writeFileSync(CURRENT, render(doc));
    console.log(`openapi ${doc.info.version} written to api/openapi/openapi.json`);
  } else if (command === "check") {
    const committed = existsSync(CURRENT) ? readFileSync(CURRENT, "utf8") : "";
    if (committed !== render(doc)) {
      console.error("api/openapi/openapi.json is not what the contract generates: run `pnpm openapi` and commit it");
      process.exit(1);
    }
    const result = checkAgainst(doc, latestPublished());
    for (const line of result.lines) (result.ok ? console.log : console.error)(line);
    process.exit(result.ok ? 0 : 1);
  } else {
    mkdirSync(PUBLISHED, { recursive: true });
    const target = new URL(`${doc.info.version}.json`, PUBLISHED);
    if (existsSync(target)) {
      console.error(`version ${doc.info.version} is already published: bump it first`);
      process.exit(1);
    }
    writeFileSync(target, render(doc));
    console.log(`openapi ${doc.info.version} published`);
  }
}
