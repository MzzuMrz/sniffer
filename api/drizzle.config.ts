import { defineConfig } from "drizzle-kit";

/** `pnpm db:generate` writes a new migration to drizzle/ from src/db/schema.ts. */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "postgres://threadline:threadline@127.0.0.1:54329/threadline",
  },
});
