import { afterEach, expect, test, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { InterviewPrep } from "@/components/InterviewPrep";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("interview prep renders generated questions", async () => {
  const f = vi.fn(async () => Response.json({ questions: [{ question: "How would you use Kubernetes?", targetsRequirementId: "r1", why: "Gap." }] }));
  vi.stubGlobal("fetch", f);
  render(<InterviewPrep jobId="j1" />);
  fireEvent.click(screen.getByRole("button", { name: /Generate questions/ }));
  const list = await screen.findByTestId("interview-questions");
  expect(list.textContent).toContain("How would you use Kubernetes?");
  expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ jobId: "j1" });
});

test("interview prep shows error", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Question generation failed." }, { status: 500 })));
  render(<InterviewPrep jobId="j1" />);
  fireEvent.click(screen.getByRole("button", { name: /Generate questions/ }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/failed/);
});

test("empty result shows the no-gaps state", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ questions: [] })));
  render(<InterviewPrep jobId="j1" />);
  fireEvent.click(screen.getByRole("button", { name: /Generate questions/ }));
  expect((await screen.findByRole("status")).textContent).toBe("No gaps to prep for.");
});

test("failed regenerate clears stale questions", async () => {
  const f = vi.fn()
    .mockResolvedValueOnce(Response.json({ questions: [{ question: "Old Q?", targetsRequirementId: "r1", why: "w" }] }))
    .mockResolvedValueOnce(Response.json({ error: "Question generation failed." }, { status: 500 }));
  vi.stubGlobal("fetch", f);
  render(<InterviewPrep jobId="j1" />);
  fireEvent.click(screen.getByRole("button", { name: /Generate questions/ }));
  await screen.findByTestId("interview-questions");
  fireEvent.click(screen.getByRole("button", { name: /Regenerate/ }));
  await screen.findByRole("alert");
  expect(screen.queryByTestId("interview-questions")).toBeNull();
  expect(screen.getByRole("heading", { name: "Interview prep" })).toBeTruthy();
});
