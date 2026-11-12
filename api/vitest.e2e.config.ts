import { defineConfig } from "vitest/config";

/** Browser test of web/dist with http-api.js (`pnpm test:e2e`). Needs `pnpm exec playwright install chromium`. */
export default defineConfig({
  test: {
    include: ["src/**/*.e2e.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
