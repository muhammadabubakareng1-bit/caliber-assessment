import { config } from "@/lib/config";
import { generateStructured } from "@/lib/llm/client";
import { createLocator, UNTRUSTED_NOTE, wrapDocument } from "./spans";
import {
  profileModelSchema,
  type Item,
  type Profile,
  type Role,
} from "./schemas";

export const extractionModel = () => config.extractionModel;

export const PROFILE_SYSTEM = `You extract a structured profile from a resume.
${UNTRUSTED_NOTE}
Return JSON with skills (array of strings), roles (array of {title, bullets}) and education (array of strings).
CRITICAL: every string MUST be copied VERBATIM, character for character, as a contiguous substring of the resume text. Do not paraphrase, normalise, reorder or combine.
- skills: individual skills/technologies exactly as written.
- roles: one object per job: "title" is the line naming the job (title/company/dates) exactly as written; "bullets" are that job's experience lines (accomplishments/responsibilities), each exactly as written, one string per line, without any leading bullet marker.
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
  const roles = data.roles.flatMap((r): Role[] => {
    const titleSpan = locate(r.title);
    if (!titleSpan) return []; // an unverifiable title drops the role (and its bullets)
    return [{ title: cleanText.slice(titleSpan[0], titleSpan[1]), titleSpan, bullets: map(r.bullets) }];
  });
  return {
    skills: map(data.skills),
    roles,
    education: map(data.education),
  };
}
