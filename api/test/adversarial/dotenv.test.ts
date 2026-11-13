import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { API_DOTENV } from "../../src/config.js";

/*
 * The repository's root .env holds another project's secrets (audit, Anexo B; hardening B14).
 * Threadline reads only api/.env: the one file loadDotEnv opens by default.
 */
describe("the env file the API reads", () => {
  it("is api/.env, never the repository root's", () => {
    const path = fileURLToPath(API_DOTENV);
    expect(path.endsWith("/api/.env")).toBe(true);
    expect(fileURLToPath(new URL("../../../.env", import.meta.url))).not.toBe(path);
  });
});
