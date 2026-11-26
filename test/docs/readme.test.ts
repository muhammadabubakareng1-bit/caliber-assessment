import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const readme = readFileSync(path.resolve(__dirname, "../../README.md"), "utf8");
const headings = readme
  .split("\n")
  .filter((l) => /^#{1,3}\s/.test(l))
  .map((l) => l.toLowerCase());

const required = [
  "setup",
  "architecture",
  "productionisation",
  "rag/llm approach",
  "key technical decisions",
  "engineering standards",
  "how i used ai tools",
  "what i'd do differently",
  "screenshots",
];

test("README contains all brief-required section headings", () => {
  for (const r of required) {
    expect(headings.some((h) => h.includes(r)), `missing heading: ${r}`).toBe(true);
  }
});

test("AI coding guidelines exist with rules", () => {
  const rules = readFileSync(path.resolve(__dirname, "../../docs/ai-coding-guidelines.md"), "utf8");
  expect(rules).toMatch(/Do's/);
  expect(rules).toMatch(/Don'ts/);
});
