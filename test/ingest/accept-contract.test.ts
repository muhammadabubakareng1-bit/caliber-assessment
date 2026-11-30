import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyUpload, isAcceptableUpload } from "@/lib/ingest/accept";
import { parseDocument } from "@/lib/ingest/parse";
import { isAcceptable } from "@/components/Upload";

describe("frontend/backend accept contract", () => {
  it("parses the real sample .md even when the browser sends a non-text MIME", async () => {
    const buf = readFileSync(path.join(process.cwd(), "sample-data/resume-alex-rivera.md"));
    const r = await parseDocument(buf, "application/octet-stream", "resume-alex-rivera.md");
    expect(r).toEqual({ text: buf.toString("utf8") });
    expect(await parseDocument(buf, "", "resume-alex-rivera.md")).toEqual({ text: buf.toString("utf8") });
  });

  const cases: Array<[string, string, boolean]> = [
    ["r.md", "", true],
    ["r.md", "text/markdown", true],
    ["r.txt", "application/octet-stream", true],
    ["r.pdf", "application/pdf", true],
    ["r.pdf", "", true],
    ["x.exe", "text/plain", false],
    ["x.exe", "application/octet-stream", false],
    ["image.png", "image/png", false],
    ["image.png", "", false],
  ];

  it.each(cases)("%s (%s) -> accepted=%s on both sides", async (name, mime, ok) => {
    expect(isAcceptableUpload({ name, mime })).toBe(ok);
    expect(classifyUpload({ name, mime } ) !== null).toBe(ok);
    expect(isAcceptable({ name, type: mime } as File)).toBe(ok);
    // backend parses exactly what the frontend accepts (text kinds only; pdf needs real bytes)
    if (classifyUpload({ name, mime }) === "text") {
      expect(await parseDocument(Buffer.from("hello"), mime, name)).toEqual({ text: "hello" });
    } else if (!ok) {
      expect(await parseDocument(Buffer.from("hello"), mime, name)).toEqual({ error: "unreadable" });
    }
  });
});
