import { describe, expect, test, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { Upload, readSse, isAcceptable } from "@/components/Upload";

afterEach(cleanup);

describe("Upload", () => {
  test("upload rejects non-pdf/text files with a message", () => {
    render(<Upload onIngested={vi.fn()} />);
    const input = screen.getByLabelText(/resume file/i) as HTMLInputElement;
    const bad = new File(["x"], "photo.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [bad] } });
    expect(screen.getByRole("alert").textContent).toMatch(/photo\.png.*PDF or plain text/i);
    expect(screen.queryByText("photo.png", { selector: "li *, li" })).toBeNull();
  });

  test("accepts pdf and text files", () => {
    render(<Upload onIngested={vi.fn()} />);
    const input = screen.getByLabelText(/job files/i) as HTMLInputElement;
    const ok = new File(["x"], "job.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [ok] } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("job.txt")).toBeTruthy();
  });

  test("rejects multi-file resume and spoofed extensions", () => {
    render(<Upload onIngested={vi.fn()} />);
    const input = screen.getByLabelText(/resume file/i) as HTMLInputElement;
    const a = new File(["x"], "a.pdf", { type: "application/pdf" });
    const b = new File(["x"], "b.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [a, b] } });
    expect(screen.getByRole("alert").textContent).toMatch(/exactly one resume/i);
    expect(isAcceptable(new File(["x"], "x.exe", { type: "text/plain" }))).toBe(false);
    expect(isAcceptable(new File(["x"], "n.md", { type: "application/octet-stream" }))).toBe(true);
    expect(isAcceptable(new File(["x"], "n.md", { type: "text/x-markdown" }))).toBe(true);
  });

  test("submit disabled until one resume and a job are selected", () => {
    render(<Upload onIngested={vi.fn()} />);
    const btn = screen.getByRole("button", { name: /analyse/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/resume file/i), { target: { files: [new File(["x"], "r.pdf", { type: "application/pdf" })] } });
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/job files/i), { target: { files: [new File(["x"], "j.txt", { type: "text/plain" })] } });
    expect(btn.disabled).toBe(false);
  });

  test("fatal event prevents onIngested even if done follows", async () => {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('data: {"stage":"error","error":"boom","fatal":true}\n\ndata: {"stage":"done"}\n\n'));
        c.close();
      },
    });
    vi.stubGlobal("matchMedia", undefined);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, body })));
    const onIngested = vi.fn();
    render(<Upload onIngested={onIngested} />);
    fireEvent.change(screen.getByLabelText(/resume file/i), { target: { files: [new File(["x"], "r.pdf", { type: "application/pdf" })] } });
    fireEvent.change(screen.getByLabelText(/job files/i), { target: { files: [new File(["x"], "j.txt", { type: "text/plain" })] } });
    fireEvent.click(screen.getByRole("button", { name: /analyse/i }));
    await screen.findByText(/try again/i);
    expect(onIngested).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("readSse", () => {
  const stream = (chunks: Uint8Array[]) =>
    new ReadableStream<Uint8Array>({ start(c) { chunks.forEach((x) => c.enqueue(x)); c.close(); } });
  const collect = async (b: ReadableStream<Uint8Array>) => {
    const out: unknown[] = [];
    for await (const e of readSse(b)) out.push(e);
    return out;
  };

  test("handles split frames, CRLF, multibyte split, trailing frame, malformed JSON", async () => {
    const enc = new TextEncoder();
    const full = enc.encode('data: {"stage":"parse","error":"é"}\r\n\r\ndata: {bad\n\ndata: {"stage":"done"}');
    const cut = full.indexOf(0xc3) + 1; // split inside the 2-byte char
    const out = await collect(stream([full.slice(0, 10), full.slice(10, cut), full.slice(cut)]));
    expect(out).toEqual([{ stage: "parse", error: "é" }, { stage: "done" }]);
  });
});
