---
name: coolify-release
description: Deploy a merged commit of clipforge-web or clipforge-worker through the Coolify API, wait for it without blocking, and verify it live (status, docker health, pages, hashes). Use after a squash-merge to main.
---

# Coolify release

API: `https://coolify.bulsulabs.com/api/v1`, bearer token from the environment's credential store
(never printed, never committed). Apps: web `y11bhiffmpb3u2hdekwhjhdq`, worker
`aeoe3zdfhbhqzi89g32gkuwx`.

0. **Check the configuration first (required).** From the repo root, with the same token:
   `COOLIFY_TOKEN=… node scripts/coolify-env-check.mjs`. It reads the env var names (and only the
   mode switches' values) of both apps and applies `worker/src/dentvid/config-guard.ts`. Exit 0:
   go on. Exit 1: a variable is wrong or missing (it names it): do not deploy; report it to the
   owner with the exact fix, since env vars are changed by the owner. Exit 2: it could not check;
   that is not a pass either. Run it again after any env var change in Coolify.
1. **One at a time.** Never deploy web and worker together: the 2-core VPS runs out of memory and
   both fail without an error in the log. Avoid ~01:00 UTC (nightly jobs).
2. **Start:** `GET /deploy?uuid=<app>` (or `POST`), keep the `deployment_uuid`.
3. **Wait in the background:** poll `GET /deployments/<deployment_uuid>` every 60 s from a background
   job until `finished` or `failed`. The VPS has heavy CPU steal: web ≈ 80 min, worker ≈ 95 min.
   Never a foreground sleep loop.
4. **Verify:**
   - `GET /applications/<app>`: status `running:healthy`. Coolify often shows `unhealthy` for a while
     after a deploy; confirm with the container's own docker health before deciding.
   - Web: `/`, `/tr`, `/de`, `/guides`, `/api/health` return 200; changed static assets match the repo
     by hash; webhook routes reject unsigned requests (401), never 500.
   - Worker: `https://dentvideo.com/api/health?worker=1` healthy: `ok:true`, and `checks.config.ok`
     true. A `config` failure names the env var that is wrong on web or worker: treat it as a failed
     deploy (the rules are the same ones step 0 applies; the running apps report them themselves).
5. **Roll back** at once if anything user-facing is broken: deploy the previous commit, then find the
   cause on a branch.
