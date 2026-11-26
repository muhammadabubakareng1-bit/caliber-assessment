// Import first: defaults that must exist before db/client builds its pool.
// Load .env so standalone scripts (run via tsx) pick up keys such as
// OPENROUTER_API_KEY. Next.js loads .env for the app automatically, but
// tsx/node do not. Node 22 ships process.loadEnvFile; guard it so a missing
// or malformed .env never crashes the script.
import { existsSync } from "node:fs";
if (existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // ignore: fall back to real environment variables
  }
}

process.env.DATABASE_URL ||= "postgres://caliber:caliber@localhost:5436/caliber";
process.env.LLM_FIXTURE_DIR ||= `${process.cwd()}/evals/fixtures/llm`;
export {};
