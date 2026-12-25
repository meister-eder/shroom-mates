# ── Stage 1: Install with Bun (avoids npm oclif hang) ───────
FROM oven/bun:1-alpine AS deps

WORKDIR /app

COPY backend/package.json backend/bun.lock ./
RUN bun install --frozen-lockfile

# ── Stage 2: Build with Node.js (Medusa tools require Node) ──
FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src
COPY backend/medusa-config.ts ./
COPY backend/tsconfig.json ./

RUN npm run build

# ── Stage 3: Production Runtime ──────────────────────────────
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system medusa && adduser --system --ingroup medusa medusa

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.medusa ./.medusa
COPY --from=builder /app/src ./src
COPY --from=builder /app/medusa-config.ts ./
COPY --from=builder /app/tsconfig.json ./

# Local file provider stores uploads in ./static (served at /static); a volume
# is mounted there so admin uploads survive rebuilds.
RUN mkdir -p /app/static
# Seed product images (copied into the uploads volume when it is first created)
COPY backend/static/seed /app/static/seed
# Second copy outside the volume: images added later are filled in at start
COPY backend/static/seed /app/seed-images
# Legal texts for the order confirmation (src/lib/legal-texts.ts)
COPY packages/ui/src/legal /app/legal
RUN chown -R medusa:medusa /app

# Medusa server expects admin HTML at ./public/admin but build puts it in .medusa/server/public/admin
RUN mkdir -p /app/public && ln -s /app/.medusa/server/public/admin /app/public/admin

USER medusa

EXPOSE 9000

# Without the flag a changed link table makes db:migrate wait for an answer forever.
# Safe = never alters or drops a link table; see DEPLOYMENT.md, "Medusa updates".
CMD ["sh", "-c", "for f in seed-images/*; do [ -e static/seed/${f##*/} ] || { mkdir -p static/seed && cp $f static/seed/; }; done; npx medusa db:migrate --execute-safe-links && npx medusa start"]
