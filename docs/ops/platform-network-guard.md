# Network guard in front of the platform admin app (A7-04)

Status: design for review. Nothing here is applied and no config is changed. Q17's answer is "none at first, Cloudflare Access or an IP allowlist as soon as there is a fixed way to reach it", and the mechanism is the owner's call.

## How the admin app is reachable today

Both platform Workers are scaffolds. They are not deployed and not wired into `deploy.yml` (`PLATFORM_DEPLOY_ENABLED` is not set), and neither `apps/platform-web/wrangler.jsonc` nor `apps/platform-server/wrangler.jsonc` has `routes`, a custom domain or `workers_dev`. So the first deploy puts them on `avuny-platform-web.<account-subdomain>.workers.dev` and `avuny-platform-api.<account-subdomain>.workers.dev`, which is what Q23 chose and what the server config's `WEB_APP_URL` and `CORS_ORIGINS` already name.

Two things follow that the guard has to account for:

- **A custom domain alone is not a guard.** If a Worker gets a custom domain and `workers_dev` stays on, the same code stays reachable, ungated, at its `workers.dev` address. Cloudflare's own guidance is to set `workers_dev: false` (or add `routes`, which infers it) when serving on a domain ([workers/configuration/routing/workers-dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)).
- **There are more entry points than the two hostnames.** `wrangler versions upload` and preview aliases publish version and preview URLs for the same Worker. Disabling `workers.dev` does not disable those, which the same page states.

## What each mechanism needs

| | Cloudflare Access | IP allowlist (WAF / IP Access rule) |
|---|---|---|
| Works while the app is on `workers.dev` | Yes, as a Worker-scoped application | No |
| Needs a custom domain | No | Yes, a hostname in a zone the account owns |
| Covers version and preview URLs | Yes when scoped to the Worker | Only if those URLs are separately handled |
| Where it lives | Zero Trust > Access | Zone WAF rules |
| Not covered | Worker-level policies reject WebSocket upgrades (403) | Does not identify a person: anyone on an allowed network is in |

On Access and `workers.dev`, Cloudflare's documentation disagrees with itself. The Workers Access page ([workers/configuration/cloudflare-access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)) says a Worker-scoped application protects every domain the Worker has, including its `workers.dev` hostname, its previews and its version URLs, and that a hostname-based application can target a `workers.dev` hostname. The Zero Trust page for self-hosted applications ([cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)) says the application domain must belong to a zone in the account, and does not mention `workers.dev`. A Worker-scoped application is the option both pages support, so that is the one to use.

The admin app is HTTP only today: no WebSocket anywhere in `apps/platform-web/src` or `apps/platform-server/src`. The WebSocket limit is therefore not a blocker, and would be one if anything there moved to WebSockets later.

## What this means for Q17

"As soon as there is a fixed way to reach it" is exactly right for an IP allowlist, and not required for Access. So the owner's question splits in two:

1. **Access now, still on `workers.dev`.** One Zero Trust application per Worker, scoped to the Worker so previews and version URLs are covered too. No domain, no DNS change, no wrangler change. This is buildable today.
2. **Custom domain first, then either mechanism.** Add the domain, set `workers_dev: false` in the same change, and either put Access on the hostname or add a WAF IP rule. The `WEB_APP_URL` and `CORS_ORIGINS` values in `apps/platform-server/wrangler.jsonc` and the `VITE_PLATFORM_API_URL` repository variable all change with it, which is why this is a deploy-config change and not only a firewall change.

Recommendation: (1) now, because it needs nothing from the owner but a decision, and (2) when a domain exists. Keep Access at that point rather than replacing it with an IP list: Access checks who is signed in, an IP rule only checks where the request came from, and a leaked admin session from an allowed network would pass an IP rule.

## The check after either one

A guard nobody tested from outside is a guess. Run these after enabling it and put the three codes in the deploy notes:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://avuny-platform-web.<subdomain>.workers.dev/
curl -sS -o /dev/null -w '%{http_code}\n' https://avuny-platform-api.<subdomain>.workers.dev/
```

All clear: a redirect to the Access login (302) or a block (403), never 200. If the app moves to a custom domain, repeat for the domain, for the `workers.dev` hostname if it is still enabled, and for the preview URL of the latest version.

## Not in this document

- No wrangler, WAF or Zero Trust change. Each of them either changes the hostname the web app calls or needs an account-level setting the owner holds.
- `ctx.access` / the Access JWT would give the audit log the signed-in identity. That is an auth change, not part of A7-04.
- Removing the old `/admin` routes is A7-03.

## Sources

Read on 2026-12-07, quoted above only in substance, since Cloudflare's docs move:

- https://developers.cloudflare.com/workers/configuration/cloudflare-access/ — Worker-scoped Access covers every domain the Worker has including `workers.dev`, previews and version URLs; hostname-based Access can target a `workers.dev` hostname; Worker-level policies reject WebSocket upgrades; adding `routes` infers `workers_dev: false`.
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/ — a self-hosted application's domain must belong to an active zone in the account; `workers.dev` is not mentioned.
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ — the `workers.dev` route, how to disable it, and that disabling it does not disable version, preview or deployment URLs.
