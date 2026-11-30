import { config } from "@/lib/config";
import { generateStructured } from "@/lib/llm/client";
import { createLocator, UNTRUSTED_NOTE, wrapDocument } from "./spans";
import {
  profileModelSchema,
  type Item,
  type Profile,
} from "./schemas";

export const extractionModel = () => config.extractionModel;

export const PROFILE_SYSTEM = `You extract a structured profile from a resume.
${UNTRUSTED_NOTE}
Return JSON with three arrays of strings: skills, roles, education.
CRITICAL: every string MUST be copied VERBATIM, character for character, as a contiguous substring of the resume text. Do not paraphrase, normalise, reorder or combine.
- skills: individual skills/technologies exactly as written.
- roles: the line naming each job (title/company/dates) exactly as written.
- education: the line(s) naming each degree/institution exactly as written.`;

export async function extractProfile(cleanText: string): Promise<Profile> {
  const { data } = await generateStructured({
    system: PROFILE_SYSTEM,
    input: wrapDocument(cleanText),
    schema: profileModelSchema,
    model: extractionModel(),
  });
  const locate = createLocator(cleanText);
  const map = (xs: string[]): Item[] =>
    xs.flatMap((x) => {
      const span = locate(x);
      return span ? [{ text: cleanText.slice(span[0], span[1]), sourceSpan: span }] : [];
    });
  return {
    skills: map(data.skills),
    roles: map(data.roles),
    education: map(data.education),
  };
}
