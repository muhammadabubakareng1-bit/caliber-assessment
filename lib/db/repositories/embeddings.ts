import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { embeddings } from "@/db/schema";
import type { Executor } from "./executor";

export type EmbeddingRow = {
  documentId: string;
  spanStart: number;
  spanEnd: number;
  text: string;
  vector: number[];
};

export async function insertEmbeddingRows(rows: EmbeddingRow[], exec: Executor = db): Promise<void> {
  if (rows.length === 0) return;
  await exec.insert(embeddings).values(rows);
}

/** pgvector cosine-distance nearest spans within a session. `vectorLiteral` is a pgvector text literal. */
export async function searchSimilar(
  sessionId: string,
  vectorLiteral: string,
  k: number,
): Promise<{ documentId: string; text: string; span: [number, number] }[]> {
  const res = await db.execute(sql`
    SELECT e.document_id, e.text, e.span_start, e.span_end
    FROM embeddings e
    JOIN documents d ON d.id = e.document_id
    WHERE d.session_id = ${sessionId}
    ORDER BY e.vector <=> ${vectorLiteral}::vector
    LIMIT ${k}`);
  return res.rows.map((r) => ({
    documentId: r.document_id as string,
    text: r.text as string,
    span: [r.span_start as number, r.span_end as number] as [number, number],
  }));
}
