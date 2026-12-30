---
name: wavespace-deploy
description: Prepare and deploy this Wavespace Spring Boot, React, and PostgreSQL repository to an Oracle Cloud ARM VM shared with Calfit (Docker Compose, Cloudflare Tunnel, GHCR) and Cloudflare Pages. Use for release checks, migrations, backups, smoke tests, and rollback; not ordinary feature work.
---

# Wavespace Deploy

Deploy this repository without losing user data or exposing secrets.

## Required context

Read these files before planning or changing deployment state:

1. `../../../AGENTS.md`
2. `../../../docs/deployment.md`
3. The current `application*.properties`, `Dockerfile`, `compose.prod.yaml`, `.env.example`, `frontend/.env.example`,
   `deploy/nginx/nginx.conf`, and `scripts/ops/*.sh`

Treat `docs/deployment.md` as the provider and runbook source of truth. If code and the runbook differ,
report the mismatch and fix it only within the user's requested scope.

## Decide the operating mode

- For design or review requests, perform read-only inspection and return blockers and the safe order of work.
- For deployment preparation, edit local configuration and run local checks, but stop before mutating a live service.
- For an explicitly requested live deployment, confirm the exact target environment and backup state immediately
  before the first external mutation. Approval for one provider does not authorize changes to another provider or DNS.

## Preflight

Before deployment:

- Inspect the branch, worktree, remote, and intended production commit.
- Run the backend test suite and frontend lint and production build.
- Confirm Flyway owns the production schema and Hibernate uses `validate`.
- Confirm migrations succeed from an empty PostgreSQL database and validate against a restored production copy.
- Confirm production seed data, H2 Console, detailed error messages, and stacktraces are disabled.
- Check tracked files and diffs for `.env` files, database files, dumps, credentials, and generated artifacts.
- Confirm the frontend API URL and backend CORS origin match the exact deployed domains.
- Recheck current free-plan limits using official provider documentation.

Do not describe the release as ready while a required check is failing or unverified.

## Database safety

- Back up an existing database and test the restore before migrating it.
- Use Flyway V1 normally for an empty database.
- Baseline a non-empty imported database only once, after verifying its schema matches V1.
- Never enable `baseline-on-migrate` as a permanent shortcut.
- Never edit an applied migration or run `flyway clean` against shared or production data.
- Use a new migration and forward-fix for rollback-sensitive schema changes.
- The previous version keeps serving while a migration runs. Do not hold long locks on large tables.

## Shared VM

The Oracle VM also runs Calfit (Compose project `calfit-oracle`, `/opt/calfit/BE`, `127.0.0.1:8080`, host cloudflared).

- Never modify Calfit containers, volumes, files, systemd units, or its tunnel hostname.
- Never run `docker system|volume|network prune` on the VM.
- Treat swap, OS updates, SSH, NSG, and cloudflared changes as host changes that affect Calfit: inspect first,
  change only with explicit approval.
- Do not build images on the VM; deploy GHCR images pinned by digest.

## Deployment order

Use this dependency order unless the runbook documents a safer exception:

1. Verify the image in CI (`scripts/ci/verify-image.sh`) and read the `Release plan` summary for the digest,
   new environment variables, risky migrations, and whether a manual deploy is required.
2. Prepare `/opt/wavespace` (`.env.prod`, volume, backup config) on the VM.
3. Merging the dev → main PR is the deploy approval. `Release` moves the GHCR `production` tag by itself, and waits for
   the user to approve the `production` environment only when the summary says so (destructive or data-changing
   migrations, no verified rollback, new environment variables, manual deploys, unapplied or reverted releases).
   The VM timer then runs `scripts/ops/deploy.sh`. Until the timer is enabled, or when the summary asks for a manual
   deploy, the user runs `scripts/ops/deploy.sh <image@digest>` on the VM. Never approve or move the tag for the user.
   Confirm readiness and the `/actuator/info` revision through the tunnel.
   `deploy.sh` is blue-green: it starts the idle color, switches the nginx `proxy` to it, then stops the old color; on
   failure the old color keeps serving. Never start or stop a color by hand, and never edit `.ops/proxy` or `.env.image`.
   Apply `.env.prod` changes with `deploy.sh --recreate`. When the summary says the previous image cannot run on the new
   schema, the user holds the VM timer first and deploys with `--stop-first` (30-60 seconds of downtime).
4. Configure Cloudflare Pages with the same registrable domain as the API. When the repository variable
   `PAGES_DEPLOY_ENABLED` is `true`, `Release` deploys the frontend after the backend is confirmed and checks
   `https://wavespace.site/version.json`; otherwise Pages deploys on merge. Treat the deploy hook URL as a secret.
5. Confirm Calfit is still healthy, enable the backup timer, run the first backup and a restore check.
6. Run the documented smoke tests.

Stop after the first failed stage. Keep the last known-good frontend, backend, and database state available;
do not continue changes in the hope that later stages will repair an earlier failure.

## Secret handling

- Show environment variable names and masked values only.
- Do not print provider connection strings, passwords, JWT keys, tokens, or full environment exports.
- Do not write real values to repository files or command history.
- If a secret appears in tracked content or tool output, stop deployment, report the exposure without repeating the
  value, and recommend rotation before continuing.

## Completion report

Report:

- Deployed environment, branch, and commit
- Frontend and backend public URLs
- Flyway version and whether backup restoration was verified
- Tests and smoke checks actually run, with failures separated from passes
- Remaining free-tier limitations and rollback point
- A concise Korean commit message when local files changed

Never claim that a provider mutation, test, migration, or rollback succeeded unless its result was observed.
