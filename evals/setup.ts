// Import first by eval scripts: eval-specific defaults (replay fixtures live
// under evals/). .env loading and everything else lives in lib/config.ts.
import { config } from "@/lib/config";

config.setDefaults({
  fixtureDir: `${process.cwd()}/evals/fixtures/llm`,
});
