import { afterEach, expect, test, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { Chat } from "@/components/Chat";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const sse = (events: unknown[]) => {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const e of events) c.enqueue(enc.encode(`data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`));
      c.close();
    },
  });
  return new Response(body, { status: 200 });
};

test("chat renders streamed answer with clickable citations", async () => {
  const f = vi.fn(async () => sse([
    { type: "text", delta: "You know " },
    { type: "text", delta: "Python." },
    { type: "citations", citations: [{ documentId: "d1", span: [0, 6], text: "Python developer for 5 years" }] },
    "[DONE]",
  ]));
  vi.stubGlobal("fetch", f);
  render(<Chat jobId="j1" />);
  fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Python?" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  await waitFor(() => expect(screen.getByTestId("chat-answer").textContent).toBe("You know Python."));
  const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
  expect(body).toEqual({ question: "Python?", jobId: "j1" });
  const chip = await screen.findByTestId("citation-chip");
  expect(chip.textContent).toContain("Python developer");
  fireEvent.click(chip);
  expect(screen.getByTestId("citation-evidence").textContent).toBe("Python developer for 5 years");
});

test("chat shows error event", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => sse([{ type: "error", error: "Answer generation failed." }, "[DONE]"])));
  render(<Chat />);
  fireEvent.change(screen.getByLabelText("Question"), { target: { value: "x" } });
  fireEvent.click(screen.getByRole("button", { name: "Ask" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/failed/);
});
