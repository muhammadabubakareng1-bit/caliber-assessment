import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Dissection } from "@/components/Dissection";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduce"),
    media: q, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  }));
}

describe("Dissection", () => {
  test("dissection renders plain progress under reduced motion", () => {
    mockMatchMedia(true);
    render(<Dissection events={[{ stage: "parse", progress: 0 }, { stage: "extract-profile", progress: 40 }]} />);
    const list = screen.getByRole("list", { name: /ingest progress/i });
    expect(list.textContent).toMatch(/Extract profile/i);
    expect(list.textContent).toContain("40%");
    expect(list.querySelectorAll("li").length).toBe(6);
    expect(document.querySelector("[data-scanline]")).toBeNull();
  });

  test("renders the animated scan when motion is allowed", () => {
    mockMatchMedia(false);
    render(<Dissection events={[{ stage: "parse", progress: 10 }]} />);
    expect(document.querySelector("[data-scanline]")).not.toBeNull();
  });

  test("shows error", () => {
    mockMatchMedia(true);
    render(<Dissection events={[{ stage: "error", error: "Resume is unreadable.", fatal: true }]} />);
    expect(screen.getByRole("alert").textContent).toContain("unreadable");
  });
});
