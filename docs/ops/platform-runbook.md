# Platform admin runbook (A7-02, A7-04)

For the owner. First-time setup is in `platform-deploy.md`. SQL here was written from the schema and has not been run against production; try it on a Neon branch first.

## Database roles (A7-02)
Two Postgres roles, so a leak of one Worker's `DATABASE_URL` does not give the other's access:
- Books role: owns the schema, runs migrations (`PRODUCTION_DATABASE_URL`), used by the Books Worker.
- Platform role: used only by `avuny-platform-api` as its `DATABASE_URL` secret.

Create the platform role once (run as the Books/owner role; choose a strong password and keep it in your password manager, not in chat). The provisioning is one owner-run file, `packages/db/ops/platform-app-role.sql`, so it can be reviewed and run as a unit like the Books role file:

```bash
# on a Neon branch first, then production, as the schema owner role.
# The file holds no password and refuses to run without a real one: it stops on a missing value,
# on anything shorter than 24 characters, and on a value that reads like a placeholder. The secret
# comes from the environment, never from the command line, and nothing in the run prints it.
read -rs PLATFORM_APP_PASSWORD && export PLATFORM_APP_PASSWORD
psql "$PRODUCTION_DATABASE_URL" -f packages/db/ops/platform-app-role.sql
```

It grants data access only: `USAGE` on the schema with `CREATE` revoked, `SELECT, INSERT, UPDATE, DELETE` on the public tables, `USAGE, SELECT` on the sequences, and the same data access as the default for tables later migrations add. No DDL, no `TRUNCATE`, no role membership (`NOINHERIT`). The file's own footer carries the verify queries.

Why broad: the platform Worker reads and writes plans, subscriptions, invoices, payments and platform tables, and reads organizations and users for the back office. Tightening to a per-table list is possible later; the audit table is already protected by its own database rules (no UPDATE or TRUNCATE).

Check after any migration batch:
```sql
SELECT has_table_privilege('platform_app', 'public.payment_providers', 'INSERT');
```
It must return `t`. If a table was created by a different role than the one that set the default privileges, grant on it by hand.

The full check is `packages/db/ops/role-verify.sql`: read-only SELECTs, safe on production, ten blocks covering both roles, ownership, sequences, default privileges, schema CREATE and the append-only triggers on the audit table. Run blocks 1 and 2 before applying either role file, and all of them after every migration batch. Each block says what an all-clear looks like; anything else is the finding.

### Books runtime role (optional hardening, PAC13)
Today the Books Worker connects with the owner role, so it could write plan tables. `packages/db/ops/books-app-role.sql` prepares a separate `books_app` role: tenant data read and write, plans and catalog read only, platform admin tables no access. Nothing runs it automatically. It has not been applied anywhere, and the SQL was written from the schema, not run.

Steps, owner only:
1. Run the file on a Neon branch as the owner role, replace the password placeholder, then run the verify queries at the bottom of the file.
2. Point a staging Books Worker at the branch with the `books_app` URL and click through sign-in, a plan change and a manual transfer. A "permission denied for table" error in the logs means the Books code writes a table the file made read only: stop and open an issue with the table name.
3. Production: run the file, put the `books_app` URL in the Books Worker `DATABASE_URL` secret, deploy. Keep `PRODUCTION_DATABASE_URL` (owner) for migrations and the deploy seed, which write plans and catalog rows.
4. Rollback: put the owner URL back in the Worker secret. Optional cleanup is at the bottom of the file.

Rule for later migrations: a new platform or catalog table must be added to the revoke lists in the file in the same change.

## Rotating secrets
| Secret | Where | Effect of rotating | Steps |
|---|---|---|---|
| `PLATFORM_AUTH_TICKET_SECRET` | platform Worker | Signs short-lived login tickets. Anyone mid-login must start again. No stored data depends on it. | Put the new value, deploy or `wrangler secret put`, done. |
| `PLATFORM_TOTP_ENC_KEY` | platform Worker | Encrypts every admin's stored authenticator secret. The code has no key versioning, so after a change no admin can sign in with a code until re-enrolled, and there is no re-enroll route yet. Do not rotate this unless the key leaked, and then plan the recovery below first. | See "Lost authenticator" below. |
| `DATABASE_URL` (platform role) | platform Worker | Connection only. | `ALTER ROLE platform_app PASSWORD '<new>'`, then `wrangler secret put DATABASE_URL` right after. Short gap of failed requests. |
| Gateway secrets (named by each row's `secretRef`) | both Workers | New key at the gateway. | Put the new JSON on both Workers, then revoke the old key at the gateway. A webhook secret change must match on the gateway dashboard. |
| `CLOUDFLARE_API_TOKEN` | GitHub secret | Deploys. | Create the new token, update the secret, revoke the old one. |

## Backup admin and recovery
- Always keep at least two active `super_admin` admins. Invite the second one from the admin app (Admins) with a different email and a different authenticator device.
- Lost password: an admin with the right permission can disable the account and invite again; check the Admins screen for what your role allows.
- Lost authenticator, with another admin holding `reset:platform-admin` (super_admin has it): open the lost admin in Admins and press Reset authenticator. Their sessions end and you get a one-time link (24h, shown once). They open it, enter their name field, their current password, and scan a new code. Roles stay. You cannot reset yourself, and the last active super_admin cannot be reset, so keep two.
- Lost the only super admin: the bootstrap command (`pnpm --filter @avuny/platform-server bootstrap:admin`) does nothing while any admin row exists. If no admin ever finished setup (status `invited` and no TOTP), you can delete that row and run it again:
  ```sql
  SELECT id, email, status FROM platform_admins;
  DELETE FROM platform_admins WHERE status = 'invited';
  ```
  If an active admin exists but nobody can sign in, this needs a code change (a reset path). Open an issue; do not edit TOTP columns by hand.
- Invite links expire after 24 hours. If a link expired before use and no admin row exists, run the bootstrap command again.

## General Business backfill (#1867, BA-OPEN-4)
Assigns the published General Business application as primary to every live organisation that has no assignment at all. Idempotent, reversible, and it never overwrites an existing assignment. **No production run without the owner's explicit go for that named run** — the dry run and the apply are separate owner-approved steps, and the dry-run output is posted on #734 as the evidence before any apply. Nothing runs this automatically: no route, cron, seed or deploy call.

Run it from a checkout with `DATABASE_URL` set for the target database (the platform role above is enough; it is the only variable the command needs). It never prints the connection string or host. Before anything runs, every invocation first prints one identity line naming the target database — `database: <name>`, the database name only, no host, user, password or port — so check that line is the database you meant before reading the report; if no name can be read from `DATABASE_URL` the line says so explicitly, which is itself the warning to stop and fix the variable. Under `--json` the line goes to stderr so stdout stays the single JSON document.

```sh
# 1. Dry run (the default): computes the report, writes nothing.
pnpm --filter @avuny/platform-server backfill:general-business -- --json

# 2. Apply, only after the owner has seen that report and said go.
#    <n> must equal the eligible count from the dry run; the command
#    recomputes it and refuses (exit 2, both numbers printed) if it differs,
#    so a set different from the one reviewed can never be written.
pnpm --filter @avuny/platform-server backfill:general-business -- \
  --apply --confirm-eligible <n> --admin-email <active platform admin>

# 3. Rollback dry run: reports what would be removed, removes nothing.
pnpm --filter @avuny/platform-server backfill:general-business -- --rollback --json

# 4. Rollback: removes only backfill rows still exactly as written;
#    a row an admin re-pinned since is kept and counted.
pnpm --filter @avuny/platform-server backfill:general-business -- \
  --rollback --apply --confirm-removable <n> --admin-email <active platform admin>
```

`--organization <uuid>` (repeatable) limits any of the four to those organisations, for a pilot run. `--admin-email` must resolve to a `platform_admins` row with status `active`; it supplies `assigned_by` and every audit row's admin. Exit codes: 0 success (including nothing to do), 2 refused by the command's own guard (missing or mismatched confirmation, missing/inactive admin, contradictory or unknown flags), 3 the service returned an error (code and message printed, nothing written by that call — for example `GENERAL_BUSINESS_NOT_PUBLISHED` when no General Business version is published yet).

## Known gaps
- No key versioning for `PLATFORM_TOTP_ENC_KEY`. Worth building before the key ever needs rotating.
- No network allow-list for the admin app (Q17 chose none at first). `platform-network-guard.md` sets out what each mechanism needs and what the owner has to decide; it changes nothing on its own.
- Old `/admin` removal (A7-03) is not done.
