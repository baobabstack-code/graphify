# Web app for the Baobab Code Map platform (Next.js + Prisma).
# Build context: the platform/ directory.

FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

FROM node:22-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN useradd --create-home --uid 10001 app

# Standalone server + static assets.
COPY --from=build --chown=app /app/.next/standalone ./
COPY --from=build --chown=app /app/.next/static ./.next/static
COPY --from=build --chown=app /app/public ./public
# Prisma CLI + schema in a separate folder so migrations run on start.
COPY --from=deps --chown=app /app/node_modules /migrate/node_modules
COPY --from=build --chown=app /app/prisma /migrate/prisma
COPY --from=build --chown=app /app/prisma.config.ts /app/package.json /migrate/

USER app
EXPOSE 3000
CMD ["sh", "-c", "cd /migrate && node_modules/.bin/prisma migrate deploy && cd /app && exec node server.js"]
