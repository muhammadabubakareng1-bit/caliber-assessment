// Prerequisite: a running Postgres — start it with `docker compose up -d db`.
// DATABASE_URL defaults to localhost:5436 (see vitest.config.ts).
import { test, expect } from "vitest";
import { GET } from "@/app/api/health/route";

test("health reports ok and db reachable", async () => {
  const res = await GET();
  expect(await res.json()).toEqual({ ok: true, db: true });
});
