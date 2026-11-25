import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["test/**/*.test.{ts,tsx}"],
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgres://caliber:caliber@localhost:5436/caliber",
    },
  },
});
