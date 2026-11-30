# Platform admin deploy (avuny-platform-api and avuny-platform-web)

The platform admin apps (`apps/platform-server`, `apps/platform-web`) deploy as two Cloudflare Workers next to the Books Workers. Issue: #111.

## How it works
`.github/workflows/deploy.yml` job `deploy` runs the platform steps after the Books API and web steps. They run only when the repository variable `PLATFORM_DEPLOY_ENABLED` is `true`, so merging this change does not touch production until the owner switches it on. The smoke job checks `/api/health` on the platform API and the platform web root when the same variable is on.

The `verify` job also runs `scripts/check-wrangler-vars.mjs` on `apps/platform-server/wrangler.jsonc` (skipped when the file is absent).

## Owner steps (once, before turning the variable on)
1. Create the two Workers. Either use a Cloudflare API token with Workers write access (Edit Cloudflare Workers template) and let the first deploy create them, or create `avuny-platform-api` and `avuny-platform-web` in the dashboard. The token currently used for reads cannot create Workers.
2. If the GitHub secret `CLOUDFLARE_API_TOKEN` is read-only, replace it with a token that can deploy Workers.
3. Set secrets on `avuny-platform-api` (`wrangler secret put`, never in git):
   - `DATABASE_URL`: a Postgres role separate from the Books role (spec A7-02).
   - `PLATFORM_AUTH_TICKET_SECRET`: at least 32 characters.
   - `PLATFORM_TOTP_ENC_KEY`: at least 32 characters.
4. Set GitHub Actions variables: `VITE_PLATFORM_API_URL` (the platform API origin, for example `https://avuny-platform-api.khaledeveloper.workers.dev`) and `PLATFORM_DEPLOY_ENABLED=true`.
5. Create the first platform admin with `pnpm --filter @avuny/platform-server bootstrap:admin` against the platform database.

## CI/CD behavior (on push to main)
Order: verify, then the deploy job: platform preflight (fails before any database change if `VITE_PLATFORM_API_URL` or a platform Worker secret is missing), migrate and verify the newest migration is applied, seed, deploy Books API and web, deploy platform API and web, then the smoke job (health, web root and a CORS preflight for the platform API). Migrations use the Books `PRODUCTION_DATABASE_URL`; the platform Worker's own role must have privileges on new tables (grant after each migration batch, or use default privileges).

## Check after the first deploy
- `GET <platform api>/api/health` returns 200.
- The platform web origin loads and sign-in reaches the API (CORS allows only the platform web origin).
- Look at the prod probe history (`docs/ops/prod-monitoring.md`) and add the platform Workers to it (#114).

## Non-secret values
Non-secret Worker vars live in each `wrangler.jsonc`. A deploy replaces dashboard-set plain variables, so do not set non-secret values in the dashboard.

## Payment gateway secrets

Each gateway row in the admin app (Payment gateways) has a `secretRef`: the NAME of a Worker secret that holds one JSON object of that gateway's keys, for example `{"apiKey":"...","webhookSecret":"..."}`. Set the same secret on BOTH Workers: the platform Worker verifies webhooks (`POST /api/webhooks/<code>`) and the Books Worker opens checkouts. Set `BILLING_MODE` to `live` on both only when the live rows are ready (default `test`). Gateway callbacks go to `https://<platform-worker>/api/webhooks/<code>`. A gateway turns off immediately when its row is disabled. `secretRef` must be a secret NAME (`^[A-Z][A-Z0-9_]{2,63}$`, for example `PAYMOB_TEST`); platform secrets such as `DATABASE_URL` and names starting with `PLATFORM_` are refused. A row's `config` holds non-secret settings only: at most 4 KB, 3 levels deep, and no key that looks like a credential (secret, token, password, api key, hmac...). Config changes are written to the audit log, and credential-looking values are masked on read.

### Paymob

Admin app: Payment gateways, add `paymob`. Config (JSON): `{"integrationIds":[<card integration id>],"webhookBaseUrl":"https://<platform-worker-origin>"}`; optional `baseUrl`, `fallbackPhone`. Secret (JSON, named by the row's secretRef): `{"secretKey":"...","publicKey":"...","hmacSecret":"..."}`. Paymob uses the same URL for test and live; use test keys and test integration ids in the `test` row. The callback URL is sent per checkout, so nothing to paste in the Paymob dashboard except that the HMAC secret matches.

### Stripe

Admin app: Payment gateways, add `stripe` (currencies as the account allows). Secret: `{"secretKey":"sk_...","webhookSecret":"whsec_..."}`. In the Stripe dashboard add a webhook endpoint `https://<platform-worker-origin>/api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`. Stripe needs a business in a supported country before live use.
