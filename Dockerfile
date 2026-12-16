# ── Giai đoạn 1: biên dịch TypeScript ──────────────────────────────────────
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ── Giai đoạn 2: ảnh chạy gọn nhẹ ─────────────────────────────────────────
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY web ./web
USER node
ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning", "dist/src/main.js"]
