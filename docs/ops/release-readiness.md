# Release readiness checklist (dev to main)

Written 2026-12-02 by Bot-002 from the code on dev (head c4025441) and the workflow files. Read-only check: nothing was run against production. Merging dev to main and every production setting below is Khaled's decision, not a bot's.

## 1. What a merge to main does

`.github/workflows/deploy.yml` runs on every push to main. After Typecheck & build it:

1. Runs the platform preflight (only when the repository variable `PLATFORM_DEPLOY_ENABLED` is `true`).
2. Migrates the production database (`PRODUCTION_DATABASE_URL`) and runs `pnpm seed`.
3. Deploys the Books API and web Workers, then the platform API and web Workers (same variable).
4. Runs the smoke test.

So the merge itself is the production release. There is no manual step in between except the `production` environment.

**Rollback after the PBKDF2 password migration (#1641, PR #1833) is a forward fix, not a revert.** Sign-in migrates each account's stored hash from bcrypt to `pbkdf2-sha256$...` on its first successful sign-in. Once an account has migrated, reverting to bcrypt-only verification locks it out: bcryptjs returns false for a PBKDF2 string rather than throwing, so it is a silent sign-in failure for every migrated account, not an error page. Any rollback of a release carrying #1641 must keep PBKDF2 verification in place and fix forward (#1845).

Size of the jump, measured on 2026-12-02: main is 736 commits behind dev. The main journal has 37 migrations, dev has 77, so 40 migrations would run. Main has no module gate and no plan seed, so the whole plans, entitlements and billing layer arrives at once. Migration 0039 gives every existing organization a `legacy` subscription (all modules on), so existing organizations keep what they have.

Before promoting, the owner (or a bot he names, read-only) should compare the real production database with `docs/ops/migration-ledger.md`:

- The workflow stops with "Some migrations are not applied" when the applied count is below the journal count. The ledger says the count can differ legitimately (0036 was skipped on the database checked Nov 30). If that is still true, the deploy job fails before deploying. Read both numbers and the missing tags first.
- The seed inserts starter features and limits into existing plan rows once (`backfillStarterFeatures`, `backfillStarterLimits`). After that, the admin app owns the values. Existing Free organizations get the finite Free limits at that moment.

## 1a. Migration preflight (required before Khaled runs the release)

Added 2026-12-03 (Khaled's release owner, relayed by Main). Nothing here is a production action by a bot. Dev head at the time of writing: journal 82 entries (0000 to 0081), main journal 37.

**Why a blocked deploy does not mean an unchanged database.** In `deploy.yml` the step runs `pnpm --filter @avuny/db db:migrate` first. The newest-timestamp check and the migration count check run after it, and `pnpm seed` runs only after both pass. The count check fails only when applied count is below the journal count. Production skipped 0036 (see `migration-ledger.md`), so after 45 new migrations the applied count is one below the journal count. The job then stops with "Some migrations are not applied (count mismatch). Not deploying." That is after every migration has been committed, including 0079 (rewrites stored import source values), and before the Workers deploy and the seed. Production would then be running the old Workers against the migrated schema and rewritten import values. Do not treat a red deploy as a no-op.

**Rules.** Do not rewrite applied ledger rows. Do not relax or remove the count check. Do not run the release until every step below is done and written up.

1. **Owner OK for a read-only prod check.** Khaled says yes first. Then, SELECT only: `select count(*), max(created_at) from drizzle.__drizzle_migrations`, the list of stored hashes, and a comparison with the journal tags (reconcile entry by entry, expect 0036 missing). Also re-run the account 5600 SELECT (code in use per org).
2. **Full rehearsal on a disposable copy** built from the actual ledger state found in step 1 (restore a recent backup into a separate database, never the production one), running the real `deploy.yml` migrate, count check and seed steps against it with the promotion head. Record the result: does the count check pass or stop, and what state is the copy in after a stop.
3. **Staged checks 7.1 to 7.4** below (PR #559) on that copy, with `ZZ-TEST` data only.
4. **Postcondition for the missing guard.** After the rehearsal, verify on the copy that the platform audit TRUNCATE guard exists (the corrective migration from PR #203, renumbered to the next free number at merge time) and that the schema matches the journal. Decide with Khaled how the count mismatch is resolved, by a corrective migration path that keeps the ledger honest. The decision is open; no option is chosen here.
5. **Neon snapshot or branch of production taken immediately before the deploy**, with its time written in the release issue. This is the only real database rollback (no down migrations; old Workers against the migrated schema is not safe, see section 7 step 2).
6. Release notes: migrations 0078 (assembly), 0080 (tax), 0081 (HR attendance); the deploy seed creates the plans, limits and the Free assembly limit of 10 on first run; tax is on by default and legacy gets every module at the first seed.

## 2. Free and Legacy module gate (checked on dev)

How it works: `apps/server/src/api/module-gate.ts` lists route groups and the product modules that serve them. A request to an organization route whose module is not on for that organization gets 403 `MODULE_NOT_ENABLED`. The switch `API_MODULE_GATE` defaults to `on` and is not set in `wrangler.jsonc`, so production has the gate on unless someone sets it to `off`.

Plans (`packages/contracts/src/entitlement/system-plans.ts`): Free has inventory only; Pro adds inventory_advanced, purchasing, sales, accounting; Max adds inventory_costing and assembly; Legacy has every switchable module and is hidden and not purchasable.

Tests that exist: unit test for the gate, a real-database test (plan includes the module, plan does not, unknown organization), and `feature-gates` and plan seed tests.

**Gap found (not fixed).** These route groups are mounted in `routes.ts` but are not in `MODULE_ROUTE_GROUPS` and have no gate of their own in the server code:

| Route prefix        | Module it belongs to            | Effect today                                    |
| ------------------- | ------------------------------- | ----------------------------------------------- |
| `/assemblyOrder`    | assembly (Max, Legacy)          | Free and Pro organizations can call it directly |
| `/inventoryCosting` | inventory_costing (Max, Legacy) | same                                            |
| `/posSale`          | sales (Pro, Max, Legacy)        | Free organizations can call it directly         |
| `/sync`             | depends on the synced tables    | not gated at all                                |

Groups that are fine: CRM (`lead`, `opportunity`, `activity`, `campaign`) and `employee` have service-level gates, `attachment` is gated by its own feature and by the target's permission, `dashboard` gates its widgets itself.

Recommended fix (small, needs the owner's go because it changes who can call which API): add `assemblyOrder: ["assembly"]`, `inventoryCosting: ["inventory_costing"]` and `posSale: ["sales"]` to `MODULE_ROUTE_GROUPS`, add a test that lists every mounted prefix as gated or deliberately exempt, and decide the `sync` rule with the mobile owner. The web sidebar already hides these modules, so the exposure is direct API calls only.

## 3. #204 (S5 gate) on the dev head

All seven items are in dev through #431 (commit cb187b5b is an ancestor of dev). Checked in code: the cancel result is checked, the organization row is locked before reading subscriptions, a failed trial transition no longer burns the trial and removes the half-started subscription, override values are validated against the key and a past expiry is refused, the live status list uses `SUBSCRIPTION_LIVE_STATUSES`, and reasons and days are validated in the service. Real-database tests cover concurrent assigns, override validation and service-level validation. `previewPlanChange` has no caller outside the package, so item 6 is not reachable today; a route that adds one must check the subscription belongs to the path organization. #202 is merged. Whether #204 stops being a release blocker is Khaled's call.

## 4. Document quotas

Dev has the quota service and ledger (#503), but no module calls `consumeDocumentQuota` yet (only its own integration test does). Until the owning bots add the calls, no document type is enforced. Each module owner adds one call after its document insert, in the same transaction.

## 5. What needs Khaled's explicit authorization

- Merging dev to main (this is the production deploy, section 1).
- Running the seed or any migration on production.
- Any production secret, variable or feature switch: `API_MODULE_GATE`, `PLATFORM_DEPLOY_ENABLED`, `BILLING_MODE`, gateway rows.
- Turning on payments for real organizations, and which gateway goes first.
- Plan prices (none are seeded) and the final plan limits (all starters, editable in the admin app).
- Whether the users and organizations-per-user limits get finite caps (they are still unlimited by default).

## 6. Owner steps outside the repository

From `docs/ops/platform-deploy.md`:

1. A Cloudflare API token that can deploy Workers (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), and the two platform Workers `avuny-platform-api` and `avuny-platform-web`.
2. Secrets on `avuny-platform-api`: `DATABASE_URL` (a Postgres role separate from the Books role), `PLATFORM_AUTH_TICKET_SECRET` and `PLATFORM_TOTP_ENC_KEY` (32 characters or more each).
3. GitHub variables: `VITE_API_URL`, `VITE_PLATFORM_API_URL`, `PLATFORM_DEPLOY_ENABLED=true`. GitHub secret `PRODUCTION_DATABASE_URL` in the `production` environment.
4. Create the first platform admin: `pnpm --filter @avuny/platform-server bootstrap:admin`.
5. Grant the platform role privileges on new tables after the migration batch.
6. Payment gateway: the gateway row's `secretRef` names a Worker secret holding the gateway keys JSON, set on both the platform Worker and the Books Worker. For Paymob the secret is `{"secretKey","publicKey","hmacSecret"}` and the row config has the card integration ids and the platform Worker origin. Keep `BILLING_MODE` at `test` until the live rows are ready. Paymob is the approved launch processor, with Fawry as the fallback. The payment adapters are tested against documented payloads, not live sandboxes, and no provider credentials exist yet. Do not enter credentials until Khaled provides them; bank transfer is the live path until then.
7. After the first deploy: `/api/health` on both APIs, platform web sign-in, and the prod probe history (`docs/ops/prod-monitoring.md`).

## 7. Staged release checks (before promotion to main)

There is no staging environment in the repository: `deploy.yml` has one environment, `production`, and CI has no copy of production data. These checks therefore run by hand, by the owner or an operator, against a **database copy** and a **staging deploy of the promotion head** (the dev commit that would become main). Nothing here touches production, and nothing here purges real files. Use only test data named with the prefix `ZZ-TEST` (organization, customers, vendors, items, invoices, bills, files), so it is easy to find and remove.

Set up once:

1. Restore a recent production backup into a separate Postgres database (never the production one). Point a staging Worker pair (API and web) at it with its own secrets and `BILLING_MODE=test`. Keep the daily cron off, or run it by hand only where a step below says so.
2. Check out the promotion head, apply migrations to the copy, run the seed, and note the result. Migration 0079 rewrites stored import source values (`import_jobs`, `external_identifiers`, `mapping_templates`). Before and after, run `SELECT source_system, count(*) FROM import_jobs GROUP BY 1` and the same for the other two tables. Expected: the old values are gone, the neutral `layout_1`, `layout_2`, `layout_3` counts equal the old counts, and `generic` is unchanged.

### 7.1 Import with migrated records

On the database copy, after migrations:

1. Open an organization that already has imports and external ids from before the migration. Check that an old import job opens and its report downloads.
2. Re-import a small file for an entity that has stored external ids (customers or items). Expected: existing rows are matched and updated, no duplicates are created, and the job shows the neutral layout label (or "Other or generic").
3. Import a plain file with no layout hints. Expected: it uses generic mapping and says so.
4. Open a saved mapping template created before the migration and apply it. Expected: it loads without error.
5. Pass condition: no duplicates, no errors in the job report, and the row counts in step 2 of the setup still match.

### 7.2 Attachment download and export (staging, ZZ-TEST data)

1. In a `ZZ-TEST` organization, attach files to an invoice, a bill and an item (a small PDF and a PNG each).
2. As an admin, open Data export and choose "Download all attachments". Expected: a ZIP, in parts when large (parts of about 20 MB, `GET /api/attachment/organizations/:orgId/attachments/archive` and `.../archive/:part`), organized by document, with every file present and openable.
3. As a user without the admin permission, open the same address. Expected: refused with `ATTACHMENT_ARCHIVE_FORBIDDEN`.
4. Run the normal records export (CSV or XLSX). Expected: it still works and is separate from the attachment ZIP.

### 7.3 Closure and reopen retention (staging, ZZ-TEST data)

Files are removed 30 days after an organization closes (or 30 days after a file is deleted). Do not wait 30 days: on the database copy only, move the dates back by hand.

1. Close the `ZZ-TEST` organization. Expected: it is closed, its files are still downloadable (step 7.2 works), and nothing is deleted.
2. Reopen it inside the window. Expected: files are intact and the close date is cleared.
3. Close it again, then on the copy set `organizations.deleted_at` to 31 days ago for the `ZZ-TEST` organization only, and run the daily cron once by hand (it runs `runAttachmentRetention`, up to 500 files per run). Expected: only the `ZZ-TEST` organization's files are removed; every other organization's files are untouched (compare file counts before and after).
4. Soft-delete one `ZZ-TEST` file, set its deleted date to 31 days ago, run the cron again. Expected: that file is gone and its siblings remain.
5. Never run steps 3 and 4 on production or on a copy where the date change could match a real organization.

### 7.4 Result

Write the outcome of each step (pass, fail, date, commit hash tested) in the release notes. Any failure blocks promotion until it is fixed on dev. Promotion to main, production migrations, the seed and any purge stay with Khaled (section 5).
