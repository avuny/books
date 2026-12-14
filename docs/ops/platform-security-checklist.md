# Platform admin security checklist (Gate A7)

For the owner to sign. Gate A7 is "old admin removed, security checklist signed by the owner": the removal is A7-03 and this is the checklist. Every row names the evidence in the repository, so nothing here asks to be taken on trust. The state column is what I can show today; "owner" means it needs your action, not another commit.

Spec references are to `docs/modules/saas-architecture/PLATFORM-ADMIN-SPEC.md`.

## Identity and session boundary

| # | Item | Evidence | State |
|---|---|---|---|
| 1 | Admins live in their own tables, separate from tenant `users` | `packages/db/src/schema/platform/admins.ts` | Met |
| 2 | Session cookie is `__Host-` prefixed, `Secure`, `SameSite` from config, separate from the tenant cookie | `platform-auth.middleware.ts` (cookie name and flags), `PLATFORM_AUTH_COOKIE_NAME` | Met |
| 3 | A tenant token never authenticates against the platform API, and a platform session never authenticates against the tenant API | `platform-auth.routes.int.test.ts`, "a tenant token or garbage cookie never authenticates (PAC2)" | Met |
| 4 | Login locks after 5 failed attempts for 15 minutes and audits each attempt | same suite, "locks after 5 failed attempts for 15 minutes and audits every attempt" | Met |
| 5 | TOTP is mandatory: an admin row cannot be `active` without an enrolled secret | `platform_admins_status_totp_chk` in `admins.ts`, enrolment flow in `platform-auth.service.ts` | Met |
| 6 | No register endpoint; admins come from an invite or the bootstrap CLI | `route-inventory.spec.ts` (PAC1) | Met |
| 7 | CORS allows only the admin web origin | `CORS_ORIGINS` in `apps/platform-server/wrangler.jsonc` | Met, with a caveat: the value is the `workers.dev` origin today (Q23). It changes with the hostname decision in the guard document. |

## Authorization

| # | Item | Evidence | State |
|---|---|---|---|
| 8 | Every route declares a permission; no route is ungated by accident | `route-inventory.spec.ts` (PAC1, PA-R7) | Met |
| 9 | Every permission-gated route denies without the permission and without a session | `route-access.int.test.ts`, generated per route (PAC4) | Met |
| 10 | Anti-escalation, last-super-admin and self-edit rules hold | `platform-management.routes.int.test.ts` (PA-R2 to PA-R4, PAC3 concurrency) | Met |
| 11 | Reading a list and exporting it are separate decisions where the data is the trail | `export:platform-audit` on the audit export; subscriptions reuse `read:platform-subscription` | Met, and the second half is your call: say if subscriptions should get their own export key |

## Data

| # | Item | Evidence | State |
|---|---|---|---|
| 12 | The audit table rejects update, delete and truncate at the database level | append-only triggers from migrations `0035`, `0036`, `0084`; verified by block 10 of `packages/db/ops/role-verify.sql` | Met |
| 13 | Every mutating route writes an audit row with before and after | `route-access.int.test.ts`, PAC11 pass | Met |
| 14 | No secret in any response: password hashes, TOTP secrets, tokens | schema and DTOs omit them; credential-like keys masked on read and in exports | Met in code; a scan test for it does not exist, so this row is code review, not a test |
| 15 | The tenant Worker's database role cannot write plan or catalog tables (PAC13) | `packages/db/ops/books-app-role.sql` plus block 5 of `role-verify.sql` | Written, **not applied**. Needs you to run it. |
| 16 | The platform Worker has its own database role | `docs/ops/platform-runbook.md` (platform_app) | Written, **not applied**. Needs you to run it. |

## Network

| # | Item | Evidence | State |
|---|---|---|---|
| 17 | Separate hostname with its own cookie scope | spec 2.4.1; the app is on `workers.dev` today (Q23) | Partly: cookie scope is done, the hostname is not |
| 18 | A network guard in front of the admin hostname (Q17) | `docs/ops/platform-network-guard.md` | **Owner decision.** Access works today without a custom domain; an IP allowlist needs one |
| 19 | The guard is verified from outside, not assumed | three `curl` checks in the guard document | Not run: nothing to check yet |

## Migration off the old admin

| # | Item | Evidence | State |
|---|---|---|---|
| 20 | The legacy `/admin` routes are removed and `users.platform_role` is unused (Q19) | A7-03 | **Not done.** Waits on your word that the parallel run is over, plus the Business Application navigation migration (P5 to P7) |

## Known gaps this checklist does not close

- No key versioning for `PLATFORM_TOTP_ENC_KEY`. Rotating it locks every admin out with no re-enrol route. See the rotation table in the runbook: do not rotate it unless it leaked.
- No automated scan test for PAC12. The masking is code review plus the export tests.
- No network guard, so nothing in the Network section is proven from outside yet.

## Signature

Signed off by the owner: ____________________  Date: ____________

Rows 15, 16, 18 and 20 are the ones that cannot be signed yet. Rows 15 and 16 need you to run two SQL files; 18 needs a decision; 20 needs the parallel run declared over.
