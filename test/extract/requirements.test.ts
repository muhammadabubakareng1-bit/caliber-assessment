import { describe, expect, test, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { wrapDocument } from "@/lib/extract/spans";
import { writeFixture } from "@/lib/llm/replay";
import { extractionModel } from "@/lib/extract/profile";
import { extractRequirements } from "@/lib/extract/requirements";
import { REQUIREMENTS_SYSTEM } from "@/lib/extract/requirements";

const jd = `Required: 5+ years of TypeScript
Required: experience with PostgreSQL
Nice to have: Kubernetes`;

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "fx-"));
  process.env.LLM_FIXTURE_DIR = dir;
  process.env.LLM_MODE = "replay";
  writeFixture({
    key: { system: REQUIREMENTS_SYSTEM, input: wrapDocument(jd), model: extractionModel() },
    data: {
      requirements: [
        { text: "5+ years of TypeScript", category: "must" },
        { text: "experience with PostgreSQL", category: "must" },
        { text: "Kubernetes", category: "nice" },
        { text: "not in the text", category: "nice" },
      ],
    },
    usage: { model: extractionModel(), inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 },
  });
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env.LLM_FIXTURE_DIR;
  delete process.env.LLM_MODE;
});

describe("extractRequirements", () => {
  test("requirements split into must vs nice", async () => {
    const reqs = await extractRequirements(jd);
    expect(reqs.filter((r) => r.category === "must")).toHaveLength(2);
    expect(reqs.filter((r) => r.category === "nice").map((r) => r.text)).toEqual(["Kubernetes"]);
    for (const r of reqs) expect(jd.slice(r.sourceSpan[0], r.sourceSpan[1])).toBe(r.text);
  });
});
