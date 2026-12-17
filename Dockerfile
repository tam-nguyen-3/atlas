FROM node:24-bookworm-slim

WORKDIR /app

RUN npm install --global pnpm@12.5.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY apps/api/tsconfig.json apps/api/
COPY apps/api/src/ apps/api/src/
COPY packages/shared/tsconfig.json packages/shared/
COPY packages/shared/src/ packages/shared/src/

RUN pnpm --filter '@atlas/api...' run build

ENV NODE_ENV=production
USER node

CMD ["node", "apps/api/dist/index.js"]
