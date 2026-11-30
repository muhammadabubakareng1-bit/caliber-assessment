import { z } from "zod";

/** Char offsets [start, end) into the sanitised clean text. */
export type Span = [number, number];

/** An extracted item: `text` is a verbatim substring; cleanText.slice(...sourceSpan) === text. */
export type Item = { text: string; sourceSpan: Span };

/**
 * A role: `title` is the verbatim role/title line (e.g. "Senior Engineer, Acme 2019-2023"),
 * located at `titleSpan`; `bullets` are the verbatim experience lines under it, each with its own span.
 */
export type Role = { title: string; titleSpan: Span; bullets: Item[] };

export type Profile = { skills: Item[]; roles: Role[]; education: Item[] };

export type Requirement = {
  text: string;
  category: "must" | "nice";
  sourceSpan: Span;
};

/** What the model returns: verbatim strings only. Offsets are computed in code. */
export const profileModelSchema = z.object({
  skills: z.array(z.string()),
  roles: z.array(z.object({ title: z.string(), bullets: z.array(z.string()) })),
  education: z.array(z.string()),
});
export type ProfileModelOutput = z.infer<typeof profileModelSchema>;

export const requirementsModelSchema = z.object({
  requirements: z.array(
    z.object({ text: z.string(), category: z.enum(["must", "nice"]) }),
  ),
});
export type RequirementsModelOutput = z.infer<typeof requirementsModelSchema>;
