import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { embed, toVectorLiteral } from "./embed";

export async function searchSpans(
  sessionId: string,
  query: string,
  k: number,
): Promise<{ documentId: string; text: string; span: [number, number] }[]> {
  const [qv] = await embed([query]);
  const lit = toVectorLiteral(qv);
  const res = await db.execute(sql`
    SELECT e.document_id, e.text, e.span_start, e.span_end
    FROM embeddings e
    JOIN documents d ON d.id = e.document_id
    WHERE d.session_id = ${sessionId}
    ORDER BY e.vector <=> ${lit}::vector
    LIMIT ${k}`);
  return res.rows.map((r) => ({
    documentId: r.document_id as string,
    text: r.text as string,
    span: [r.span_start as number, r.span_end as number] as [number, number],
  }));
}
