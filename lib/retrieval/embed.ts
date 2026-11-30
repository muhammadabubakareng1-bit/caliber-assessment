import { config } from "@/lib/config";
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

// transformers.js reads no cache env var itself; let CI pin a fixed, cacheable dir.
if (config.hfCacheDir) env.cacheDir = config.hfCacheDir;

export const EMBED_MODEL = "Xenova/bge-small-en-v1.5";
export const EMBED_DIM = 384;

let extractor: Promise<FeatureExtractionPipeline> | null = null;

function getExtractor(): Promise<FeatureExtractionPipeline> {
  extractor ??= pipeline("feature-extraction", EMBED_MODEL) as Promise<FeatureExtractionPipeline>;
  return extractor;
}

/** Local mean-pooled, L2-normalised 384-dim embeddings. */
export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ex = await getExtractor();
  const out = await ex(texts, { pooling: "mean", normalize: true });
  return out.tolist() as number[][];
}

export const toVectorLiteral = (v: number[]) => `[${v.join(",")}]`;
