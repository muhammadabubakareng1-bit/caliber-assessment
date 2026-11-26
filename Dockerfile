FROM node:22-slim AS base
RUN corepack enable

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

# Embedding runtime: the native onnxruntime-node binaries and the bge-small model.
# Next's standalone trace does not reliably carry these (they are externalised in
# next.config.ts), so install them flat here, bake the model in, and copy both
# into the runner. Keep the version in step with package.json.
FROM base AS embedding
WORKDIR /ext
RUN npm init -y >/dev/null && npm install --omit=dev @huggingface/transformers@4.3.2
ENV HF_CACHE_DIR=/models
RUN node -e "import('@huggingface/transformers').then(async m=>{m.env.cacheDir=process.env.HF_CACHE_DIR;const p=await m.pipeline('feature-extraction','Xenova/bge-small-en-v1.5');const o=await p(['warmup'],{pooling:'mean',normalize:true});console.log('prefetched',o.dims)})"

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=embedding /ext/node_modules/ ./node_modules/
COPY --from=embedding /models /models
ENV HF_CACHE_DIR=/models
EXPOSE 3000
CMD ["node", "server.js"]
