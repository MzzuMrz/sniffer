import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema.js";

export type Db = NodePgDatabase<typeof schema>;

/** api/drizzle, from src/db/ or dist/db/. */
const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../drizzle/", import.meta.url));

export type Database = { db: Db; pool: pg.Pool; close(): Promise<void> };

export function openDatabase(url: string, onIdleError: (error: Error) => void = () => undefined): Database {
  /*
   * Bounded waits: a request never waits forever for a connection (10 s), a statement never runs
   * past 30 s, and a transaction left open is closed by Postgres after 60 s. A stall becomes an
   * error and frees the pool, instead of hanging every request behind it.
   */
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 30_000,
    idle_in_transaction_session_timeout: 60_000,
  });
  /*
   * A connection that dies while idle in the pool (a failover, the server restarting) emits an
   * error; unhandled, it would end the process. The pool drops that client and opens a new one.
   */
  pool.on("error", onIdleError);
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}

/** Applies every pending migration of api/drizzle. Safe to run from several processes. */
export async function migrateDatabase(db: Db): Promise<void> {
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
}
