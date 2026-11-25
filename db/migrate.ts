import path from "node:path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

export async function runMigrations(connectionString = process.env.DATABASE_URL ??
    "postgres://caliber:caliber@localhost:5436/caliber") {
  const pool = new Pool({ connectionString });
  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.join(process.cwd(), "db/migrations"),
    });
  } finally {
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("migrate.ts")) {
  runMigrations().then(
    () => console.log("migrations applied"),
    (e) => { console.error(e); process.exit(1); },
  );
}
