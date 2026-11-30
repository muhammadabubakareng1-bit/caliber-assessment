import { config } from "@/lib/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const globalForPool = globalThis as unknown as { pgPool?: Pool };

// Fall back to the local docker-compose Postgres (host port 5436) when
// DATABASE_URL isn't set — matches db/migrate.ts and the
// vitest config, so `pnpm dev` works out of the box with `docker compose up -d db`.
// Production (docker compose app service) always sets DATABASE_URL, which wins.
const connectionString = config.databaseUrl;

export const pool: Pool =
  globalForPool.pgPool ?? new Pool({ connectionString });

if (!config.isProduction) globalForPool.pgPool = pool;

export const db = drizzle(pool, { schema });

export async function createSession(): Promise<string> {
  const [row] = await db.insert(schema.sessions).values({}).returning({ id: schema.sessions.id });
  return row.id;
}
