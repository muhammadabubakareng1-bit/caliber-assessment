// @vitest-environment node
import { afterAll, beforeAll, expect, test } from "vitest";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { runMigrations } from "@/db/migrate";
import { sessions } from "@/db/schema";

const base = process.env.DATABASE_URL!;
const dbName = `caliber_test_${Date.now()}`;
const url = new URL(base);
url.pathname = `/${dbName}`;
let admin: Pool;
let pool: Pool;

beforeAll(async () => {
  admin = new Pool({ connectionString: base });
  await admin.query(`CREATE DATABASE ${dbName}`);
  await runMigrations(url.toString());
  pool = new Pool({ connectionString: url.toString() });
});

afterAll(async () => {
  await pool?.end();
  await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin.end();
});

test("migrations apply and a session round-trips", async () => {
  const d = drizzle(pool);
  const [row] = await d.insert(sessions).values({}).returning();
  const [read] = await d.select().from(sessions).where(eq(sessions.id, row.id));
  expect(read.id).toBe(row.id);
  expect(read.createdAt).toBeInstanceOf(Date);
  const { rows } = await pool.query(
    "select table_name from information_schema.tables where table_schema='public'",
  );
  const names = rows.map((r) => r.table_name);
  for (const t of ["sessions","documents","profiles","requirements","matches","job_summaries","embeddings","traces"])
    expect(names).toContain(t);
});

test("embeddings column is vector type", async () => {
  const { rows } = await pool.query(
    "select format_type(a.atttypid, a.atttypmod) as t from pg_attribute a where a.attrelid='embeddings'::regclass and a.attname='vector'",
  );
  expect(rows[0].t).toBe("vector(384)");
});
