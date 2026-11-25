import { describe, expect, test } from "vitest";
import type { Match, Verdict } from "@/lib/match/schema";
import { summarise } from "@/lib/match/summary";

function m(verdict: Verdict, i = 0): Match {
  return {
    requirementId: `req-${i}`,
    verdict,
    confidence: 0.9,
    rationale: "",
    evidenceProfileSpan: null,
    evidenceRequirementSpan: [0, 1],
  };
}

function build(met: number, partial: number, missing: number): Match[] {
  const out: Match[] = [];
  let i = 0;
  for (let k = 0; k < met; k++) out.push(m("met", i++));
  for (let k = 0; k < partial; k++) out.push(m("partial", i++));
  for (let k = 0; k < missing; k++) out.push(m("missing", i++));
  return out;
}

describe("summarise", () => {
  test("counts tally correctly", () => {
    const r = summarise([
      m("met", 0),
      m("met", 1),
      m("partial", 2),
      m("missing", 3),
      m("missing", 4),
      m("missing", 5),
    ]);
    expect(r.metCount).toBe(2);
    expect(r.partialCount).toBe(1);
    expect(r.missingCount).toBe(3);
  });

  test("empty matches yield all-zero counts and the stretch band", () => {
    expect(summarise([])).toEqual({
      metCount: 0,
      partialCount: 0,
      missingCount: 0,
      band: "stretch",
    });
  });

  test("band thresholds map counts to strong/moderate/stretch including boundaries", () => {
    // strong: weighted ratio >= 80% AND zero missing
    expect(summarise(build(4, 0, 0)).band).toBe("strong"); // 100%
    expect(summarise(build(4, 1, 0)).band).toBe("strong"); // 90%
    expect(summarise(build(0, 4, 0)).band).toBe("moderate"); // 50%, partial = half weight

    // missing must-haves block strong even when ratio clears 80%
    expect(summarise(build(4, 0, 1)).band).toBe("moderate"); // exactly 80% but 1 missing

    // moderate: weighted ratio >= 50%
    expect(summarise(build(2, 0, 2)).band).toBe("moderate"); // exactly 50%
    expect(summarise(build(1, 2, 1)).band).toBe("moderate"); // exactly 50%, partial half-weight

    // stretch: below 50%
    expect(summarise(build(5, 0, 6)).band).toBe("stretch"); // 45.45%, just below
    expect(summarise(build(1, 1, 2)).band).toBe("stretch"); // 37.5%
    expect(summarise(build(0, 0, 3)).band).toBe("stretch"); // 0%
  });
});
