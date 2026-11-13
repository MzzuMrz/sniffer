import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    /* Integration tests start the API against Postgres and Redis; builds take a few seconds. */
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
