import { embed, toVectorLiteral } from "./embed";
import { searchSimilar } from "@/lib/db/repositories/embeddings";

export async function searchSpans(
  sessionId: string,
  query: string,
  k: number,
): Promise<{ documentId: string; text: string; span: [number, number] }[]> {
  const [qv] = await embed([query]);
  return searchSimilar(sessionId, toVectorLiteral(qv), k);
}
