# LevelUp — Self-Hosted Deployment (storytime)

LevelUp (this app) is self-hosted on the **storytime** box (`52.18.195.224`, user `ubuntu`),
mirroring the KYS deploy pattern. No Render / Netlify / Fly.

- **Backend:** FastAPI via `uvicorn` under systemd. Celery worker + beat as separate units.
- **Web:** `expo export --platform web` → static `dist/`, served by nginx (SPA fallback).
- **Deploy:** GitHub Actions → SSH/rsync → systemd. **Dev on push to `main`; prod on git tag `v*`.**
- **TLS:** nginx + certbot, auto-provisioned idempotently on first deploy (needs DNS first).

## Domains (levelup.com.ng — LevelUp is the flagship at the root; KYS prepends `kys.`)

| Env | Web | API | uvicorn port |
|-----|-----|-----|--------------|
| dev | `dev.levelup.com.ng` | `api.dev.levelup.com.ng` | `:8000` |
| prod | `levelup.com.ng` | `api.levelup.com.ng` | `:8001` |

## Redis DB indices (shared 6379; `0–9` reserved for storytime)

| App | dev | prod |
|-----|-----|------|
| storytime | 0–9 | 0–9 |
| KYS | 10 | 11 |
| **LevelUp** | **12** | **13** |

`REDIS_URL`, `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND` in each env's `.env` must use the
right index (dev → `redis://localhost:6379/12`, prod → `…/13`). **Critical:** dev and prod both
run celery-beat — a shared broker index would double-fire every scheduled task.

## Server directory layout (user `ubuntu`)

| Path | Contents |
|------|----------|
| `~/levelup-backend` | dev backend + `.env` + `.venv` + `logs/` + `systemd/*.service` |
| `~/levelup-backend-prod` | prod backend (same shape; units derived with `-prod` suffix + port 8001) |
| `~/levelup-frontend` | dev web `dist/` (nginx root) |
| `~/levelup-frontend-prod` | prod web `dist/` |

systemd units: `levelup-backend`, `levelup-celery-worker`, `levelup-celery-beat` (+ `-prod` variants).
nginx sites: `levelup-api-dev`, `levelup-web-dev`, `levelup-api-prod`, `levelup-web-prod`.

---

## What you must provision (one-time)

### 1. DNS — A records → `52.18.195.224` (needed before first deploy, so certbot can validate)
`dev.levelup.com.ng`, `api.dev.levelup.com.ng`, `levelup.com.ng`, `api.levelup.com.ng`

### 2. GitHub Environments (this repo → Settings → Environments)
Create **`development`** and **`production`** (add a required reviewer on production).

### 3. Secrets (per environment)
| Secret | Notes |
|--------|-------|
| `SSH_PRIVATE_KEY` | the storytime deploy key (`~/.ssh/storytime_rsa`) |
| `SERVER_HOST` | `52.18.195.224` |
| `SERVER_USER` | `ubuntu` |
| `ENV_FILE` | **entire backend `.env`** (see below) — written to the server once on first deploy, never overwritten |
| `EXPO_PUBLIC_PRIVY_APP_ID` | web build-time |
| `EXPO_PUBLIC_PRIVY_CLIENT_ID` | web build-time |
| `EXPO_PUBLIC_PRIVY_WEB_CLIENT_ID` | web build-time |
| `EXPO_PUBLIC_PRIVY_NATIVE_CLIENT_ID` | web build-time |

### 4. Variables (per environment)
| Var | dev | prod |
|-----|-----|------|
| `EXPO_PUBLIC_API_URL` | `https://api.dev.levelup.com.ng` | `https://api.levelup.com.ng` |
| `EMAIL_FROM` | `LevelUp (dev) <noreply@hello.levelup.com.ng>` | `LevelUp <noreply@hello.levelup.com.ng>` |
| `EXPO_PUBLIC_LEGAL_OPERATOR_NAME` | registered company name | same |
| `EXPO_PUBLIC_LEGAL_OPERATOR_ADDRESS` | company service address in Nigeria | same |

The two company values are public text for the Privacy Policy ("Who controls the data"), so they are
variables, not secrets. They are the same everywhere, so set them once: Settings → Secrets and
variables → Actions → Variables → New repository variable. They are built into the site, so rebuild
the web app after changing them. While they are empty the page names "Sifter LevelUp" and says the
registered entity and address are still to be supplied. Web and phone builds made by Expo do not read
GitHub variables: set the same two names on the Expo project (Environment variables).

### Data files sent with the backend
Social Sciences pages and printed plans read six files kept outside `backend/`.
`scripts/copy-server-data.sh` adds them (about 54 MB) before each deploy sends `backend/`, and the
`Dockerfile` copies the same six. Nothing needs setting. A change to those files alone does not start
a dev deploy; run "Deploy Backend (dev)" by hand.

### 5. `ENV_FILE` contents (backend `.env`, per env)
Required keys (full list in `backend/config.py`):
```
SUPABASE_URL=...            SUPABASE_ANON_KEY=...      SUPABASE_SERVICE_KEY=...
JWT_SECRET=...              SINGLE_DEVICE_ENFORCEMENT=true   DEBUG=false
REDIS_URL=redis://localhost:6379/12          # prod: /13
CELERY_BROKER_URL=redis://localhost:6379/12  # prod: /13
CELERY_RESULT_BACKEND=redis://localhost:6379/12  # prod: /13
PRIVY_APP_ID=...  PRIVY_APP_SECRET=...  PRIVY_VERIFICATION_KEY=...
RESEND_API_KEY=re_...       # signup verification email; without it signup 502s
EMAIL_FROM=LevelUp (dev) <noreply@hello.levelup.com.ng>   # prod: drop the "(dev)"
                                              # see "Resend sender" below
ALLOWED_ORIGINS=https://dev.levelup.com.ng   # prod: https://levelup.com.ng
API_BASE_URL=https://api.dev.levelup.com.ng  # prod: https://api.levelup.com.ng
WEB_DASHBOARD_URL=https://dev.levelup.com.ng # prod: https://levelup.com.ng
```

Optional integrations as needed: `ANTHROPIC_API_KEY`, `FCM_SERVER_KEY`, `AIRTABLE_*`,
`GITHUB_CLIENT_ID/SECRET`, `TELEGRAM_BOT_TOKEN`, OAuth `*_CLIENT_ID/SECRET`.

### Resend sender

**`hello.levelup.com.ng` is verified** (Resend, region `eu-west-1`, since
2026-08-20). Sending and receiving are both enabled and all four DNS records
report `verified`. Real users can receive signup codes; `EMAIL_FROM` should be
the value in §5, not the old `onboarding@resend.dev` sandbox sender.

For context on why that sandbox sender was a launch blocker: with no verified
domain Resend permits only `onboarding@resend.dev`, and that sender delivers
*only* to the Resend account owner's own address -- every other recipient is
rejected outright, which `email_delivery.py` surfaces as a signup 502.

#### Why a subdomain and not the root

The verified domain is **`hello.levelup.com.ng`**, not `levelup.com.ng`, for two
reasons that would both bite later:

1. **The root MX must stay free.** Resend is a sending API, not a mailbox host
   -- it gives you no inbox at `@levelup.com.ng`. If we ever want real mailboxes
   (Google Workspace, Zoho, WhoGoHost cPanel mail), that provider needs the root
   MX. Verifying Resend on the root would put the two in conflict.
2. **The root SPF is already spoken for.** `levelup.com.ng` currently publishes
   WhoGoHost's shared-hosting default,
   `v=spf1 +a +mx +include:relay.mailchannels.net +include:spf.antispamcloud.com ~all`.
   Editing it risks breaking whatever WhoGoHost sends on our behalf; a subdomain
   gets its own clean SPF and leaves the root alone.

#### DNS records (live at WhoGoHost, all verified)

Hosts are written the way WhoGoHost's editor wants them -- **relative**, with
the zone `levelup.com.ng` appended automatically. Pasting a fully-qualified name
here produces `resend._domainkey.hello.levelup.com.ng.levelup.com.ng`, which
fails verification with no useful error. This is the single most likely thing to
go wrong if these ever need re-entering.

| Purpose | Type | Host | Value |
|---------|------|------|-------|
| DKIM | TXT | `resend._domainkey.hello` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDCgjI2OjXH5FuINLRz3byGFARG9FbYrV/COb9Qq/vmECpGgqP98VMDojBIGDc+gmOqK6mYeyh3yzw2pBAkiWFLCCEnuKzk3XgAXnMTB4AGkBBKk2x6j0TzrTtb3COpVU5lSb0bH2x2qac83IrEbgSCghxbSr+0zCqA7KbdAnZEXQIDAQAB` |
| SPF | TXT | `send.hello` | `v=spf1 include:amazonses.com ~all` |
| Return-Path | MX (prio 0) | `send.hello` | `feedback-smtp.eu-west-1.amazonses.com` |
| Receiving | MX (prio 0) | `hello` | `inbound-smtp.eu-west-1.amazonaws.com` |

Resend's setup screen asks for MX priority **10**; what is actually published at
WhoGoHost is **0**, and the domain verifies anyway. Priority only breaks ties
between multiple MX hosts and each of these names has exactly one, so the value
is cosmetic here. Recorded as-published so a future `dig` does not look like
drift.

Note the SPF TXT sits at **`send.hello`**, not at `hello` -- it authorises the
Return-Path (bounce) domain, which is where SPF is actually evaluated. DKIM is
what authenticates the visible `From:`.

Verify from a shell after any DNS change:

```bash
dig +short TXT resend._domainkey.hello.levelup.com.ng
dig +short TXT send.hello.levelup.com.ng
dig +short MX  send.hello.levelup.com.ng
dig +short MX  hello.levelup.com.ng
```

#### Receiving is enabled

The `hello` MX means inbound mail to `@hello.levelup.com.ng` reaches Resend.
Resend is not a mailbox host -- there is no inbox to log into. Inbound mail is
delivered to a webhook, so anything sent there is dropped unless a webhook is
configured to consume it. If we want a replyable address, either add that
webhook or point `Reply-To:` at a real mailbox on another provider.

#### Known defect: mail to `@levelup.com.ng` is black-holed

Separate from the above, and worth fixing whoever owns DNS. The root still
carries WhoGoHost's default self-pointing `MX 0 levelup.com.ng`, and the root A
record now resolves to `52.18.195.224` -- the app server, which runs nginx and
no mail daemon. Anything addressed to `@levelup.com.ng` today goes nowhere.
Verifying the Resend subdomain does not fix this; it only avoids making it
worse. Fix it by pointing the root MX at a real mailbox provider, or by removing
it so senders get a clean rejection instead of silence.

#### Secrets

`EMAIL_FROM` is not a secret and is set directly in each `.env`.
`RESEND_API_KEY` is; generate it in the Resend dashboard, put it straight into
the server `.env`, and never commit it.

### 6. Server prerequisites (already true for KYS, verify)
`ubuntu` has passwordless `sudo` (systemctl/nginx/certbot); `nginx`, `certbot` (+`python3-certbot-nginx`),
`redis-server`, and `uv` installed; Redis running on `:6379`.

---

## Release flow
- **Dev:** `git push origin main` → `deploy-backend.yml` + `deploy-frontend.yml`.
- **Prod:** `git tag v1.0.0 && git push origin v1.0.0` → `deploy-prod.yml` (production approval gate).

---

## Deploy safety model (how the workflows avoid stepping on KYS)

- **Concurrency.** Both dev workflows share one fixed group `levelup-deploy-dev-storytime`
  (not ref-scoped) with `cancel-in-progress: false`, so rsync + `systemctl restart` can
  never overlap and a cancelled run can't leave a half-copied tree. Prod uses its own
  fixed group so a release isn't queued behind a dev push.
- **nginx/certbot lock.** Every nginx step takes `flock` on `/tmp/levelup-nginx-deploy.lock`
  before touching config — prod runs its backend and frontend jobs in parallel, and
  `nginx -t` / `systemctl reload nginx` / `certbot` are global to the box (shared with KYS).
- **nginx rollback.** If `nginx -t` fails after our site is symlinked, the symlink is removed
  and the step fails — otherwise a bad LevelUp config would break the *next* nginx reload
  performed by a KYS deploy.
- **Port guard.** Before first start, the deploy aborts if `:8000` (dev) / `:8001` (prod) is
  already bound by something that isn't our unit.
- **Loopback binding.** uvicorn binds `127.0.0.1`, not `0.0.0.0` — the API is only reachable
  through nginx/TLS, so no firewall rule is required to keep `:8000`/`:8001` off the internet.
- **Host key.** The runner pins the host key with `ssh-keyscan` into a fresh `known_hosts`
  and then uses `StrictHostKeyChecking=yes`. This is trust-on-first-use *per run*; the
  stronger option is a committed/pinned host key, which would need a new secret — see
  "Human decisions" below.
- **Secrets on the runner.** The private key and the `ENV_FILE` temp copy are written under
  `umask 077`, mode `0600`, into `$RUNNER_TEMP`, deleted via `trap ... EXIT`, and the key is
  removed again in a `if: always()` cleanup step so a failed deploy doesn't leave it behind.
  `.env` is `chmod 600` immediately after upload, and is never echoed.
- **`.env` never overwritten.** Seeded only when absent; deploy aborts if the `ENV_FILE`
  secret is empty rather than writing an empty `.env` and restarting into a broken app.
- **No automatic rollback.** A failed `uv sync` aborts before any restart (`set -euo pipefail`),
  so the running service keeps serving. But if the *new* code starts and fails its health
  check, the deploy fails **red with the service down** — recovery is manual: re-run the
  previous green commit/tag, or `git checkout` the old ref and re-deploy. Adding a
  release-directory + symlink swap would fix this properly and is out of scope here.
- **Prod/dev Redis split.** The prod deploy refuses to run if prod's `CELERY_BROKER_URL`
  is identical to dev's, which would make both beats double-fire every scheduled task.

## Human decisions still open

1. **Host key pinning.** Add a `SSH_HOST_KEY` secret (output of `ssh-keyscan -H 52.18.195.224`)
   and write it to `known_hosts` instead of scanning at deploy time. Deliberately not done
   here — it introduces a new secret.
2. **Firewall.** With loopback binding, `ufw` is not required for `:8000`/`:8001`. If you
   want defence in depth anyway, enable `ufw` allowing only 22/80/443 — do this by hand,
   since a wrong rule locks out both LevelUp and KYS.
3. **systemd syscall filtering.** The units stop short of `SystemCallFilter=@system-service`;
   it's usually fine for Python but can break native extensions, so it should be enabled and
   verified on the box rather than blind-shipped.
4. **KYS Redis migration** (below) is still a manual, separately-scheduled step.

## Migrating KYS off Redis 0/1 → 10/11 (separate step — touches live KYS)
In `BillyInc/sifter-kys-bot`: update `REDIS_URL` (and any `CELERY_*`) in the dev `ENV_FILE` secret
`…/0 → …/10` and prod `…/1 → …/11`; update `~/sifter-backend/.env` and `~/sifter-backend-prod/.env`
on the server; `sudo systemctl restart` the KYS backend + celery units. (Redis DB is a broker/cache —
in-flight queued jobs in the old index are dropped on switch, which is fine.)

## Decommissioning

**Done in this PR:** `render.yaml`, `netlify.toml`, `fly.toml` and
`.github/workflows/deploy-web.yml` are removed here, so the old Netlify/Render
path can no longer deploy from `main` and PR builds stop failing against it.

**Still manual, and ordering matters** — do these only after LevelUp is verified
live on storytime, since merging this PR removes the previous deploy path:
- Disconnect the two Netlify sites (`sifter-skillup`, and the stray `skiliup`) in
  the Netlify dashboard. Until this is done Netlify keeps building every PR from
  the repo connection alone — deleting `netlify.toml` does not stop it.
- Delete the Render service.
