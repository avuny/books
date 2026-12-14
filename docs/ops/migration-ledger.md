# Migration ledger and journal order

Checked Nov 30, 2026 (drizzle-orm 0.38.4, drizzle-kit 0.30.6).

## How the migrator decides

`drizzle-kit migrate` reads the single newest `created_at` in `drizzle.__drizzle_migrations` and runs every journal entry whose `when` is greater. It does not compare hashes or tags. An entry whose `when` is lower than the newest applied row is skipped without an error.

## Known inversions (frozen)

| Entry | `when` | Lower than | Effect |
|---|---|---|---|
| 0036_platform_audit_truncate_guard | 1795815858060 | 0035 (1795847385153) | Skipped on the database checked on Nov 30 (hash not in the ledger, no TRUNCATE guard). Restored by PR #203, which landed in the journal as `0084_platform_audit_truncate_guard_restore` (renumbered at merge time; 0060 was taken). |
| 0054_crm_leads | 1795972070920 | 0053 (1795986333584) | Applied on that database (hash in the ledger, `crm_leads` and `crm_opportunities` exist). |

Do not change either `when`. Local runs with the real migrator (Postgres 16):

- A database whose newest row is 0053 or 0054 and that already ran 0054, with 0054 bumped above 0053: 0054 runs again and fails with `relation "crm_leads" already exists`.
- A database at 0053 without 0054 and the current journal: 0054 is skipped and 0055 fails with `relation "public.crm_leads" does not exist`. Fix such a database by hand (run the 0054 SQL, then migrate).
- A database whose newest row is 0058 (the database checked on Nov 30): a bump changes nothing.
- A fresh database: every entry runs in journal order, so the order of `when` does not matter.

If 0054 is ever bumped, make its SQL idempotent first (`IF NOT EXISTS`).

## CI invariant

`packages/contracts/src/migration-journal.test.ts` fails when a new entry's `when` is not above every earlier entry, when idx or tag prefixes are not sequential, when an entry has no SQL file or an SQL file has no entry, or when a frozen entry's `when` changes.

## Nothing runs on its own

The migrator applies every pending journal entry in `when` order in one pass, so a single migration cannot be run on production in isolation. Asking for a go on one entry (for example 0061) is asking for a go on every entry still pending above the newest applied row. `deploy.yml` runs `db:migrate` before its applied check and before the Workers deploy, so a deploy that fails that check has already changed the schema.

## Release check before deploy

The deploy workflow compares the journal entry count to the applied row count. The count can differ legitimately (a skipped entry, or an old ledger row from a renumbered migration), so read both numbers and the missing tags before a release.
