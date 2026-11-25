import type { NextConfig } from "next";

// `agentRules: false` stops `next dev` from regenerating an AGENTS.md at the repo
// root; the project's assistant rules live in docs/ai-coding-guidelines.md instead.
const nextConfig: NextConfig & { agentRules?: boolean } = {
  output: "standalone",
  serverExternalPackages: ["pdfjs-dist", "@huggingface/transformers", "onnxruntime-node"],
  agentRules: false,
};

export default nextConfig;
