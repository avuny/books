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

## A migration must stay writable by the previous release (#1762)

`deploy.yml` migrates before it deploys, so a failed deploy leaves production on the previous release's code against the new schema until someone fixes it — about fourteen minutes on 16 Dec. No ordering closes that window; only the migration's shape makes it harmless.

**The rule: a migration must leave the schema able to accept the previous release's writes.** In practice that means a `NOT NULL` column gets a `DEFAULT` first, the code that writes it ships, and the constraint and the default come off in a later release. `packages/contracts/src/migration-compat.test.ts` fails a migration that:

- sets `NOT NULL` on a column with no default,
- adds a `NOT NULL` column with no default,
- drops a column,
- renames a column or a table.

A migration that genuinely cannot wait two releases says so in the file:

```sql
-- migration-compat: <why this cannot be additive-then-required>
```

The reason is required and the test fails on an empty one, because the marker is a sentence a reviewer reads, not a keyword someone types. `GRANDFATHERED` in `packages/contracts/src/migration-compat.ts` lists the eight migrations written before the rule; a new migration may not join it, and adding an entry is a reviewed change.

The lint also enforces `CHECK` and `UNIQUE` (#1909, Khaled's ruling of 20 December). A constraint added to a column an earlier journal entry created — that is, a column the previous release's schema contains and can therefore write — can reject what that release inserts, so it needs the same `-- migration-compat: <reason>` marker. A constraint whose columns this migration creates cannot break the previous release, because that release has no such column to write, and it is not flagged.

Where "the previous release writes this column" comes from is the journal itself, in order: a column is pre-existing when an earlier entry creates it. That is not a second list to keep true, and it is the same source the migrator reads. It is deliberately an over-approximation — a constraint on a column maintained by a trigger or computed elsewhere also asks for a reason — because the cost of that is one marker line, while the cost of guessing wrong in the other direction is a green deploy hiding a divergence.

## Nothing runs on its own

The migrator applies every pending journal entry in `when` order in one pass, so a single migration cannot be run on production in isolation. Asking for a go on one entry (for example 0061) is asking for a go on every entry still pending above the newest applied row. `deploy.yml` runs `db:migrate` before its applied check and before the Workers deploy, so a deploy that fails that check has already changed the schema.

## Release check before deploy

The deploy workflow checks the ledger before and after `db:migrate`.

Before `db:migrate`, the read-only preflight (#1952) runs the same comparison over the same two inputs — the journal and the applied rows — and classifies the difference. A normal pending suffix (unapplied entries newer than the newest applied row) passes, printing how many entries will apply and the newest tag. A historical hole (an unapplied entry at or below the newest applied row, which the migrator would skip silently forever) or an applied row no journal entry explains stops the run before any mutation, naming the tag and both timestamps, or the hash and `created_at` plus the journal tag sharing that `when` when one exists. On the v0.11.0 release the post-migrate check below found exactly that divergence — missing `0036_platform_audit_truncate_guard` and `0113_hr_training`, two unexplained rows — but only after `db:migrate` had applied `0130_unit_name_ar`, leaving the previous release serving against a moved schema; the preflight exists so that divergence is found before the schema moves. A database with no ledger table yet reads as an empty ledger, so a fresh database is all-pending and passes.

The one way past a hole or an extra row is the reviewed exceptions list, `scripts/migration-ledger-exceptions.json`: each entry names a journal `tag` or an applied `hash` plus a `reason`, nothing is inferred from a timestamp coincidence, and the preflight prints every exception it allowed so the deploy log records the decision. An exception matching no current divergence is reported as a warning to remove or re-review it. The list is empty until a divergence is reviewed and recorded there; adding an entry is a reviewed change, and it authorises no repair — reconciling the ledger itself stays a separate production decision.

After `db:migrate` and before the Workers deploy, the three existing checks run unchanged: the newest journal timestamp against the newest applied row, the journal entry count against the applied row count, and then membership — `scripts/check-migration-ledger.mjs` compares the applied hash set against the journal set and fails, naming every missing tag and every extra row, on any difference (#1778). Quantity alone passed a ledger that differed in membership, and an extra row passed both quantity checks. A preflight pass never skips these.

Membership is strict, so a database carrying a knowingly skipped entry (0036 above, restored as 0084 under different bytes) or an old row from a renumbered migration stops the deploy with those rows named. That stop is the guard working: reconcile the ledger, or record the decision to, before the deploy goes green — do not weaken the check to pass it.
