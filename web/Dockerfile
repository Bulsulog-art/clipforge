FROM node:22-alpine AS base
RUN corepack enable

FROM base AS deps
# Coolify passes NODE_ENV=production as a build arg, which made pnpm skip
# devDependencies; `next build` then reinstalled TypeScript on every deploy
# (about 5 minutes on the VPS). Only the standalone output reaches the runner.
WORKDIR /app
COPY package.json pnpm-lock.yaml* package-lock.json* yarn.lock* ./
RUN \
  if [ -f pnpm-lock.yaml ]; then NODE_ENV=development pnpm install --frozen-lockfile; \
  elif [ -f package-lock.json ]; then npm ci; \
  elif [ -f yarn.lock ]; then yarn install --frozen-lockfile; \
  else npm install; fi

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
# IP -> country database for /api/dentvideo/geo and the funnel's country
# (src/lib/dentvid/geo-ip.ts): DB-IP "IP to Country Lite", CC BY 4.0, read
# in-process, no third-party call at runtime. This layer re-runs with every
# source change, so each deploy takes the month's current file. Never fails
# the build: without the file the country is just unknown (as before).
RUN mkdir -p geoip && (node scripts/fetch-geoip.mjs geoip || true)

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
# Docker sets HOSTNAME to the container id, and the standalone server binds
# to $HOSTNAME — so it never listened on localhost and Coolify's healthcheck
# (GET localhost:3000/api/health) was refused, rolling back every deploy.
ENV HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
# tini as PID 1: reaps orphaned/zombie children (the 10s healthcheck spawns a
# node process each time; node as PID 1 never reaps) and forwards SIGTERM.
RUN apk add --no-cache tini

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Fonts the share cards (opengraph-image routes) read at runtime from
# process.cwd()/assets: since the cards render on the first request instead of at
# build time, the runner needs them (lib/dentvid/og-text.tsx, og-build.ts).
COPY --from=builder --chown=nextjs:nodejs /app/assets ./assets
# Empty when the download failed; geo-ip.ts then answers "unknown".
COPY --from=builder --chown=nextjs:nodejs /app/geoip ./geoip

USER nextjs
EXPOSE 3000
# curl is not in node:alpine; check health with node itself. Coolify's own
# health check is enabled for the web app and replaces this one in production
# (settings: /api/health, set in the Coolify UI); this one serves plain docker runs.
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
