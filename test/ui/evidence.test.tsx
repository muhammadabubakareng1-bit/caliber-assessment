import { afterEach, describe, expect, test } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Evidence } from "@/components/Evidence";

afterEach(cleanup);

describe("Evidence", () => {
  test("missing verdict shows resume-has-no-mention state", () => {
    render(<Evidence profileText={null} profileSpan={null} requirementText="Need Rust daily." requirementSpan={[5, 9]} />);
    expect(screen.getByTestId("evidence-requirement").textContent).toBe("Rust");
    expect(screen.getByTestId("evidence-none").textContent).toMatch(/doesn.t mention/i);
    expect(screen.queryByTestId("evidence-profile")).toBeNull();
  });
});

describe("Evidence long context", () => {
  test("marks exact slice and trims with ellipses on both sides", () => {
    const mk = (n: number, c: string) => c.repeat(n);
    const req = mk(400, "a") + "REQUIRED SKILL" + mk(400, "b");
    const res = mk(400, "c") + "RESUME LINE" + mk(400, "d");
    const rs: [number, number] = [400, 414], ps: [number, number] = [400, 411];
    const { container } = render(
      <Evidence profileText={res} profileSpan={ps} requirementText={req} requirementSpan={rs} />,
    );
    expect(screen.getByTestId("evidence-requirement").textContent).toBe(req.slice(...rs));
    expect(screen.getByTestId("evidence-profile").textContent).toBe(res.slice(...ps));
    for (const t of ["evidence-requirement", "evidence-profile"]) {
      const p = screen.getByTestId(t).parentElement!;
      expect(p.textContent!.startsWith("…")).toBe(true);
      expect(p.textContent!.endsWith("…")).toBe(true);
    }
    expect(container.querySelectorAll("mark").length).toBe(2);
  });
});
