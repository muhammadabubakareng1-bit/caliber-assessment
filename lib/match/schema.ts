import { z } from "zod";
import type { Span } from "@/lib/extract/schemas";

export type Verdict = "met" | "partial" | "missing";

/** Final result consumed by downstream tasks. */
export type Match = {
  /** Stable id: `req-<index>` of the requirement in the input array. */
  requirementId: string;
  verdict: Verdict;
  confidence: number;
  rationale: string;
  /** The supporting profile item's existing sourceSpan; null when missing. */
  evidenceProfileSpan: Span | null;
  /** The requirement's own sourceSpan. */
  evidenceRequirementSpan: Span;
};

/**
 * What the model returns. It refers to requirements and profile items by
 * INDEX only; it never emits character offsets.
 */
export const matchModelSchema = z.object({
  results: z.array(
    z.object({
      requirement: z.number().int(),
      verdict: z.enum(["met", "partial", "missing"]),
      confidence: z.number(),
      rationale: z.string(),
      evidenceItem: z.number().int().nullable(),
    }),
  ),
});
export type MatchModelOutput = z.infer<typeof matchModelSchema>;
