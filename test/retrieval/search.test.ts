// @vitest-environment node
import { afterAll, describe, expect, test } from "vitest";
import { db, pool } from "@/db/client";
import { createSession } from "@/lib/db/repositories/sessions";
import { documents, sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { indexSpans } from "@/lib/retrieval/store";
import { searchSpans } from "@/lib/retrieval/search";

async function mkDoc(sessionId: string) {
  const [d] = await db
    .insert(documents)
    .values({ sessionId, kind: "resume", filename: "r.txt", rawText: "x", sanitisedText: "x" })
    .returning({ id: documents.id });
  return d.id;
}

const lines = ["Built React dashboards", "Managed AWS infrastructure", "Led a team of five"];
const toSpans = (ls: string[]) => {
  let o = 0;
  return ls.map((text) => {
    const span: [number, number] = [o, o + text.length];
    o += text.length + 1;
    return { text, span };
  });
};

describe("retrieval", () => {
  const created: string[] = [];
  afterAll(async () => {
    for (const id of created) await db.delete(sessions).where(eq(sessions.id, id));
    await pool.end();
  });

  test("indexed spans are retrievable by semantic query", async () => {
    const s1 = await createSession();
    const s2 = await createSession();
    created.push(s1, s2);
    const d1 = await mkDoc(s1);
    const d2 = await mkDoc(s2);
    await indexSpans(s1, d1, toSpans(lines));
    await indexSpans(s2, d2, toSpans(["Amazon cloud expert with AWS certification"]));

    const res = await searchSpans(s1, "experience with Amazon cloud", 3);
    expect(res[0].text).toBe("Managed AWS infrastructure");
    expect(res[0].documentId).toBe(d1);
    expect(res[0].span).toEqual([lines[0].length + 1, lines[0].length + 1 + lines[1].length]);
    expect(res.every((r) => r.documentId === d1)).toBe(true);
  }, 300_000);
});
