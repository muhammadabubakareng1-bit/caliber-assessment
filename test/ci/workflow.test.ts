import { describe, expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";

type Step = { name?: string; run?: string; uses?: string; with?: Record<string, string> };

const wf = parse(
  readFileSync(path.join(process.cwd(), ".github/workflows/ci.yml"), "utf8"),
) as {
  on: Record<string, unknown>;
  jobs: Record<string, { services?: Record<string, { image: string }>; env?: Record<string, string>; steps: Step[] }>;
};

describe("ci", () => {
  test("ci workflow defines typecheck, test and eval-replay steps", () => {
    expect(Object.keys(wf.on)).toEqual(expect.arrayContaining(["push", "pull_request"]));
    const job = Object.values(wf.jobs)[0];
    const runs = job.steps.map((s) => s.run ?? "");
    expect(runs.some((r) => r.includes("tsc --noEmit"))).toBe(true);
    expect(runs.some((r) => r.includes("pnpm db:migrate"))).toBe(true);
    expect(runs.some((r) => r.includes("pnpm vitest run"))).toBe(true);
    expect(runs.some((r) => /^pnpm eval\s*$/m.test(r))).toBe(true);
    expect(runs.join("\n")).not.toMatch(/eval:live|eval:record/);
    const pg = Object.values(job.services ?? {}).find((s) => s.image.startsWith("pgvector/pgvector"));
    expect(pg).toBeDefined();
    expect(job.env?.DATABASE_URL).toMatch(/^postgres:\/\//);
    expect(JSON.stringify(wf)).not.toMatch(/OPENROUTER_API_KEY/);  });

  test("db:migrate runs before unit tests and eval; model cache dir is fixed", () => {
    const job = Object.values(wf.jobs)[0];
    const idx = (needle: string) => job.steps.findIndex((s) => (s.run ?? "").includes(needle));
    const migrate = idx("pnpm db:migrate");
    expect(migrate).toBeGreaterThan(-1);
    expect(migrate).toBeLessThan(idx("pnpm vitest run"));
    expect(migrate).toBeLessThan(idx("pnpm eval"));
    expect(job.env?.HF_CACHE_DIR).toBeTruthy();
    const cache = job.steps.find((s) => s.uses?.startsWith("actions/cache"));
    expect(cache?.with?.key).toBe("hf-bge-small-en-v1.5-v1");
    expect(cache?.with?.path).toBe(job.env?.HF_CACHE_DIR);
  });
});
