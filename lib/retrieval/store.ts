import { insertEmbeddingRows } from "@/lib/db/repositories/embeddings";
import type { Executor } from "@/lib/db/repositories/executor";
import { embed } from "./embed";

export type SpanText = { text: string; span: [number, number] };

/** Insert embedding rows from precomputed vectors (vectors[i] belongs to spans[i]). */
export async function insertEmbeddings(
  documentId: string,
  spans: SpanText[],
  vectors: number[][],
  exec?: Executor,
): Promise<void> {
  await insertEmbeddingRows(
    spans.map((s, i) => ({
      documentId,
      spanStart: s.span[0],
      spanEnd: s.span[1],
      text: s.text,
      vector: vectors[i],
    })),
    exec,
  );
}

export async function indexSpans(
  _sessionId: string,
  documentId: string,
  spans: SpanText[],
): Promise<void> {
  if (spans.length === 0) return;
  await insertEmbeddings(documentId, spans, await embed(spans.map((s) => s.text)));
}
