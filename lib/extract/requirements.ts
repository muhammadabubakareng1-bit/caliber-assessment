import { generateStructured } from "@/lib/llm/client";
import { createLocator, UNTRUSTED_NOTE, wrapDocument } from "./spans";
import { extractionModel } from "./profile";
import { requirementsModelSchema, type Requirement } from "./schemas";

export const REQUIREMENTS_SYSTEM = `You extract requirements from a job description.
${UNTRUSTED_NOTE}
Return JSON {"requirements":[{"text":string,"category":"must"|"nice"}]}.
CRITICAL: each text MUST be copied VERBATIM, character for character, as a contiguous substring of the job description. Do not paraphrase or combine.
category: "must" for required/essential items, "nice" for preferred/bonus/nice-to-have items.`;

export async function extractRequirements(
  cleanText: string,
): Promise<Requirement[]> {
  const { data } = await generateStructured({
    system: REQUIREMENTS_SYSTEM,
    input: wrapDocument(cleanText),
    schema: requirementsModelSchema,
    model: extractionModel(),
  });
  const locate = createLocator(cleanText);
  return data.requirements.flatMap((r) => {
    const span = locate(r.text);
    return span
      ? [{ text: cleanText.slice(span[0], span[1]), category: r.category, sourceSpan: span }]
      : [];
  });
}
