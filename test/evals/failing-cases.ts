export const CASES = [
  { id: "ok", dimension: "verdict", expected: "met", run: async () => "met" },
  { id: "deliberately failing", dimension: "verdict", expected: "met", run: async () => "missing" },
];
