import { db } from "@/db/client";
import { embeddings } from "@/db/schema";
import { embed } from "./embed";

export type SpanText = { text: string; span: [number, number] };
/** Anything with insert(): the global db or a transaction. */
type Executor = Pick<typeof db, "insert">;

/** Insert embedding rows from precomputed vectors (vectors[i] belongs to spans[i]). */
export async function insertEmbeddings(
  exec: Executor,
  documentId: string,
  spans: SpanText[],
  vectors: number[][],
): Promise<void> {
  if (spans.length === 0) return;
  await exec.insert(embeddings).values(
    spans.map((s, i) => ({
      documentId,
      spanStart: s.span[0],
      spanEnd: s.span[1],
      text: s.text,
      vector: vectors[i],
    })),
  );
}

export async function indexSpans(
  _sessionId: string,
  documentId: string,
  spans: SpanText[],
): Promise<void> {
  if (spans.length === 0) return;
  await insertEmbeddings(db, documentId, spans, await embed(spans.map((s) => s.text)));
}
