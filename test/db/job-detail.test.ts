// @vitest-environment node
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { runMigrations } from "@/db/migrate";
import { documents, matches, requirements, sessions } from "@/db/schema";

const base = process.env.DATABASE_URL!;
const dbName = `caliber_test_jd_${Date.now()}`;
const url = new URL(base);
url.pathname = `/${dbName}`;
let admin: Pool;
let pool: Pool;
let jd: typeof import("@/lib/job-detail");
const ids = {} as Record<string, string>;

beforeAll(async () => {
  admin = new Pool({ connectionString: base });
  await admin.query(`CREATE DATABASE ${dbName}`);
  await runMigrations(url.toString());
  pool = new Pool({ connectionString: url.toString() });
  // point the app's db client at the scratch database
  process.env.DATABASE_URL = url.toString();
  delete (globalThis as { pgPool?: Pool }).pgPool;
  vi.resetModules(); // config parses DATABASE_URL once at import; re-evaluate it for the scratch db
  jd = await import("@/lib/job-detail");

  const d = drizzle(pool);
  const [a] = await d.insert(sessions).values({}).returning();
  const [b] = await d.insert(sessions).values({}).returning();
  ids.a = a.id; ids.b = b.id;
  const [resume] = await d.insert(documents).values({ sessionId: a.id, kind: "resume", filename: "r.pdf", rawText: "x", sanitisedText: "I know Python well." }).returning();
  const [job] = await d.insert(documents).values({ sessionId: a.id, kind: "job", filename: "j.pdf", rawText: "x", sanitisedText: "Need Python and Rust." }).returning();
  ids.resume = resume.id; ids.job = job.id;
  const [r1] = await d.insert(requirements).values({ jobDocumentId: job.id, text: "Python", category: "must", sourceSpan: { start: 5, end: 11 } }).returning();
  const [r2] = await d.insert(requirements).values({ jobDocumentId: job.id, text: "Rust", category: "must", sourceSpan: { start: 16, end: 20 } }).returning();
  const [m1] = await d.insert(matches).values({ jobDocumentId: job.id, requirementId: r1.id, verdict: "met", confidence: 0.9, rationale: "ok", evidenceProfileSpan: { start: 7, end: 13 }, evidenceRequirementSpan: { start: 5, end: 11 } }).returning();
  const [m2] = await d.insert(matches).values({ jobDocumentId: job.id, requirementId: r2.id, verdict: "missing", confidence: 0.9, rationale: "", evidenceProfileSpan: null, evidenceRequirementSpan: { start: 16, end: 20 } }).returning();
  ids.met = m1.id; ids.missing = m2.id;
});

afterAll(async () => {
  const { pool: appPool } = await import("@/db/client");
  await appPool.end();
  await pool?.end();
  await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin.end();
});

test("owner gets exact evidence for a met match", async () => {
  const ev = await jd.getEvidence(ids.a, ids.met);
  expect(ev).not.toBeNull();
  expect(ev!.profileText!.slice(...ev!.profileSpan!)).toBe("Python");
  expect(ev!.requirementText.slice(...ev!.requirementSpan)).toBe("Python");
});

test("another session cannot read evidence (no cross-session leak)", async () => {
  expect(await jd.getEvidence(ids.b, ids.met)).toBeNull();
  expect(await jd.getEvidence(ids.b, ids.missing)).toBeNull();
});

test("foreign or unknown job returns null", async () => {
  expect(await jd.getJobDetail(ids.b, ids.job)).toBeNull();
  expect(await jd.getJobDetail(ids.a, "00000000-0000-0000-0000-000000000000")).toBeNull();
  expect(await jd.getJobDetail(ids.a, "not-a-uuid")).toBeNull();
  const own = await jd.getJobDetail(ids.a, ids.job);
  expect(own!.rows.map((r) => r.label).sort()).toEqual(["Python", "Rust"]);
});

test("missing verdict has null profile fields", async () => {
  const ev = await jd.getEvidence(ids.a, ids.missing);
  expect(ev!.verdict).toBe("missing");
  expect(ev!.profileText).toBeNull();
  expect(ev!.profileSpan).toBeNull();
  expect(ev!.requirementText.slice(...ev!.requirementSpan)).toBe("Rust");
});
