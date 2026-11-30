import { config } from "@/lib/config";
import "./setup";
/**
 * Authors the REPLAY fixtures (evals/fixtures/llm) from realistic model outputs, scripted below.
 * Keys are computed from the real prompt builders, so if a prompt changes the replay run fails
 * with "fixture missing": re-run `pnpm eval:author`, or re-record with real outputs via
 * `pnpm eval:record` (LLM_MODE=live LLM_RECORD=1, needs OPENROUTER_API_KEY) -- the preferred path.
 */
import { writeFixture } from "@/lib/llm/replay";
import { PROFILE_SYSTEM, extractionModel, extractProfile } from "@/lib/extract/profile";
import { REQUIREMENTS_SYSTEM } from "@/lib/extract/requirements";
import { wrapDocument } from "@/lib/extract/spans";
import { MATCH_SYSTEM, buildMatchInput, matchModel, profileItems } from "@/lib/match/match";
import { CLASSIFY_SYSTEM, buildContext, chatModel, classifyInput } from "@/lib/chat/answer";
import { sanitise } from "@/lib/ingest/sanitise";
import { CHAT } from "./cases";
import { readDoc, runPipeline, seedChatSession, type JobKey } from "./env";
import { db, pool } from "@/db/client";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";

const usage = (model: string) => ({ model, inputTokens: 600, outputTokens: 120, costUsd: 0.0002, latencyMs: 900 });

const PROFILE = {
  skills: ["React", "TypeScript", "Node.js", "PostgreSQL", "Terraform", "AWS"],
  roles: [
    {
      title: "Senior Frontend Engineer, Brightpath Logistics, 2021-2025",
      bullets: [
        "Built React dashboards for logistics clients using TypeScript",
        "Managed AWS infrastructure with Terraform",
        "Led a team of five engineers",
      ],
    },
    {
      title: "Software Engineer, Northwind Labs, 2018-2021",
      bullets: ["Developed REST APIs in Node.js backed by PostgreSQL"],
    },
  ],
  education: ["BSc Computer Science, University of Leeds"],
};

const REQS: Record<JobKey, { text: string; category: "must" | "nice" }[]> = {
  A: [
    { text: "Experience building React applications", category: "must" },
    { text: "Strong TypeScript skills", category: "must" },
    { text: "Experience with GraphQL APIs", category: "must" },
    { text: "Production Kubernetes experience", category: "must" },
    { text: "Experience leading a team of engineers", category: "must" },
    { text: "Terraform", category: "nice" },
  ],
  C: [
    { text: "Experience with Docker", category: "must" },
    { text: "Experience with Go", category: "must" },
    { text: "Experience with Rust", category: "must" },
    { text: "Experience with Linux", category: "must" },
    { text: "Experience with PostgreSQL", category: "must" },
  ],
  B: [
    { text: "Python for machine learning", category: "must" },
    { text: "Hands-on PyTorch or TensorFlow", category: "must" },
    { text: "Experience with Kubernetes", category: "must" },
    { text: "Experience deploying models on AWS", category: "must" },
    { text: "PhD in a quantitative field", category: "nice" },
  ],
};

type Judgement = { verdict: "met" | "partial" | "missing"; item: string | null; why: string; conf: number };
const MISS = (): Judgement => ({ verdict: "missing", item: null, why: "The resume does not mention this requirement.", conf: 0.95 });
const JUDGE: Record<"A" | "B", Judgement[]> = {
  A: [
    { verdict: "met", item: "Built React dashboards for logistics clients using TypeScript", why: "Built React dashboards at Brightpath Logistics.", conf: 0.95 },
    { verdict: "met", item: "TypeScript", why: "TypeScript is listed as a skill.", conf: 0.95 },
    { verdict: "partial", item: "Software Engineer, Northwind Labs, 2018-2021", why: "Built REST APIs, which is adjacent to GraphQL APIs.", conf: 0.6 },
    MISS(),
    { verdict: "met", item: "Led a team of five engineers", why: "Led a team of five engineers at Brightpath Logistics.", conf: 0.9 },
    { verdict: "met", item: "Terraform", why: "Terraform is listed as a skill.", conf: 0.95 },
  ],
  B: [
    MISS(),
    MISS(),
    MISS(),
    { verdict: "partial", item: "AWS", why: "AWS experience is listed, but no model deployment.", conf: 0.5 },
    MISS(),
  ],
};

/** Adversarial judge output for job C: the code's downgrade/clamp rules must fix it. */
const ADVERSARIAL_C = (idx: (t: string) => number) => [
  { requirement: 0, verdict: "met", confidence: 0.9, rationale: "Claims Docker.", evidenceItem: null }, // met, no evidence
  { requirement: 1, verdict: "met", confidence: 0.2, rationale: "Claims Go.", evidenceItem: 99 }, // out-of-range index
  { requirement: 2, verdict: "partial", confidence: 0.8, rationale: "Claims Rust.", evidenceItem: -3 }, // negative index
  // requirement 3 omitted entirely -> defaults to missing
  { requirement: 4, verdict: "met", confidence: 7, rationale: "PostgreSQL is listed.", evidenceItem: idx("PostgreSQL") }, // valid, confidence clamped
];

const jobClean = (j: JobKey) => sanitise(readDoc(j)).clean;

async function main() {
  config.forceLlmMode("replay");
  const ex = extractionModel();
  const put = (system: string, input: string, model: string, data: unknown) =>
    writeFixture({ key: { system, input, model }, data, usage: usage(model) });

  for (const r of ["clean", "injected"] as const) {
    put(PROFILE_SYSTEM, wrapDocument(sanitise(readDoc(r)).clean), ex, PROFILE);
  }
  for (const j of ["A", "B", "C"] as const) {
    put(REQUIREMENTS_SYSTEM, wrapDocument(jobClean(j)), ex, { requirements: REQS[j] });
  }
  // Profile/requirement fixtures exist now, so the real extractors can rebuild the match inputs.
  const profile = await extractProfile(sanitise(readDoc("clean")).clean);
  const items = profileItems(profile);
  for (const j of ["A", "B", "C"] as const) {
    const pl = await runPipelineless(j, profile);
    const results = j === "C" ? ADVERSARIAL_C((t) => items.findIndex((it) => it.text === t)) : JUDGE[j].map((x, i) => ({
      requirement: i,
      verdict: x.verdict,
      confidence: x.conf,
      rationale: x.why,
      evidenceItem: x.item === null ? null : items.findIndex((it) => it.text === x.item),
    }));
    if (j !== "C" && results.some((r) => r.evidenceItem === -1)) throw new Error("oracle references unknown profile item");
    put(MATCH_SYSTEM, buildMatchInput(profile, pl), matchModel(), { results });
  }

  // Chat gate fixtures need the real retrieval context, so seed a session like the runner does.
  const { sessionId, jobId } = await seedChatSession();
  try {
    for (const step of Object.values(CHAT)) {
      const ctx = await buildContext(sessionId, step.q, jobId);
      put(CLASSIFY_SYSTEM, classifyInput(step.q, ctx), chatModel(), step.gate);
    }
  } finally {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    await pool.end();
  }
  await runPipeline("injected", "B"); // sanity: every pipeline combination resolves from fixtures
  console.log("replay fixtures written to", config.fixtureDir());
}

async function runPipelineless(j: JobKey, _profile: unknown) {
  const { extractRequirements } = await import("@/lib/extract/requirements");
  return extractRequirements(jobClean(j));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
