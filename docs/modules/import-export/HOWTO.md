# Trying import and export by hand

For the owner. Run the app on dev (or your dev deploy), sign in to an organization and replace `{orgId}` below with its id. Screen names are the English labels in the app. Use fake data. A click-by-click test list is in `TESTING.md`. Imports cannot be undone, so try them in a test organization.

What works without any Cloudflare resource: every screen below. Everything runs while the page is open. What is not available yet is listed at the end.

## 1. Export a small file

1. Open `/organization/{orgId}/data/export`.
2. "What do you want to export?": pick a data type (for example units or customers).
3. Pick "Format" CSV, optionally choose "Fields", then press "Export and download".
4. Open the file. Expect a header row and one row per record. Arabic text should read correctly in Excel when "Add a byte order mark" is on.
5. Open `/organization/{orgId}/data/export/history`. The export is listed with its status and a "Download" link until it expires (24 hours).
6. Try XLSX with a few rows. Above its row limit the page says to use CSV.

## 2. Import a CSV, step by step

Make a small CSV for the data type you picked, with a header row (take the file from step 1, change a few rows, add two new ones).

1. Open `/organization/{orgId}/data/import`.
2. "What do you want to import?": pick the data type. Choose the file.
3. Format step: check "Encoding", "Delimiter", "Header row". The preview shows "First rows".
4. Under the file info the wizard says "This looks like a ... file. Change?" or says it could not tell and will use generic mapping. For a plain Avuny file it should say it could not tell, which is fine. You can pick a system in the list.
5. Press "Upload and analyze". The Analysis table lists each column with its type and examples.
6. "Map columns": each field shows the column it matched and a "Match %". Matches under 90 percent need "Confirm this match". Dates that can be read two ways ask for a "Date format". Press "Save mapping".
7. "Check and import": the page checks every row. You see "Ready to import" and "With errors (skipped)". Download the rejected rows if any.
8. Tick "I understand an import cannot be undone" and press "Start import". When it finishes you see "Created" and "Failed" counts.
9. Check the data type's own list for the new records.

To test the failures: put a wrong value in one row (for example text in a number column). It should be listed under rejected rows and not imported. Import the same file again: duplicates are reported, not created twice.

## 3. See what happened

`/organization/{orgId}/data/import/history` lists every job with status and counts. "Details" shows one job and the rejected rows. A job that stopped advancing shows "This job has stalled".

`/organization/{orgId}/data/diagnostics` shows counts of jobs per status and stalled jobs.

## 4. Package import

Needs a migration package ZIP. Build one from your own data on `/organization/{orgId}/data/export`: at the bottom, "Migration package", pick what to include and press "Build and download package". The page lists what went in and what was left out (no export permission, or not available for export yet). Each data type is limited to 2,000 rows for now; above that the build fails with a too-large error.

1. Open `/organization/{orgId}/data/import/package` and choose the ZIP.
2. The page lists the entities in dependency order with rows, omitted rows, missing relations and whether you may import them.
3. "Stage all files" reads each file into an import job. Nothing is written yet.
4. "Check and import all": tick the box that says it writes real data, then press the button. Each file is mapped, checked and imported in order. It stops at the first file that needs you (unsure mapping, a rejected row, nothing valid) and writes nothing for that file. Open that job from the list, fix it on the normal screens, then run the page again for the rest.

## 5. Opening balances

Import accounts with opening balances, then use "Post opening balances" on the job. The whole file posts as one journal entry. You must type the confirmation phrase shown.

## Opening stock for existing items

Data type "Opening stock for existing items" (needs the item import permission, and update on items). One row is one batch of one item at one location:

| Column | Notes |
| --- | --- |
| Item, Location, Batch number | all required. The batch number is required because it is part of the retry key |
| Quantity | above 0, in the unit below |
| Unit | blank means the item's base unit |
| Unit cost | required, per unit above. 0 is allowed, a blank is refused. **Major currency units**: type 5 for 5.00 (also 5.25, 125.75). The import converts to minor units at the boundary using the organization currency precision (2 for EGP, 0 for JPY, 3 for KWD). Posting still multiplies quantity by the stored minor cost (10 x 5.00 posts 500 minor units). A mapping that already has an explicit `toMinorUnits` step on this column is not converted again |
| Manufactured on, Expires on | an expiry-tracked item needs one of them |
| As-of date | required, YYYY-MM-DD |

Each row posts an "opening" stock movement and the journal Dr Inventory / Cr Opening Balance Equity, the same path as opening stock on a new item. A row is rejected when the item already has any stock movement at that location. Each posting is stamped with the import job (its source id comes from the job and the row, and its reference reads "import <job id>"), so running the same job again posts nothing twice.

## Stock reconciliation after an opening stock import

After the job has finished, `GET .../imports/{jobId}/stock-reconciliation` compares each accepted row with what the books posted: the file's value (quantity x cost, the same arithmetic as the posting) against the cost layer value, and the file's quantity against the movement quantity. It only reads. Rules:

- Value: one minor unit of rounding per row is allowed, no more.
- Quantity is compared only for rows in the item's base unit (blank Unit column). A row entered in another unit has its value compared but its quantity is counted under `quantityNotComparedRows`, not as matched.
- A row with no posting shows `NOT_POSTED`; a reversed posting counts as not posted. Failed rows are not part of the report (see the job's failed count).
- Result `MATCH`, `MISMATCH` (up to 100 rows listed, `mismatchCount` is the full count) or `NOTHING_TO_COMPARE`. Not available while the job is running or after it expired.
- The report is not a trial balance or a stock on hand report. Those two package reports are not built.

## Where export files are kept

By default in the database (24 hours, up to 100,000 rows or 50 MB). To use an S3-compatible bucket instead, set the `S3_*` settings, no code change. See `storage.md`.

## 6. Not available yet

- Background runs, big XLSX files and scheduled cleanup: need the Cloudflare queue, bucket and cron. See `free-plan.md`.
- Stock reconciliation screen: it exists now (the Reconciliation panel on the import done step and the history job page). The older `stock-reconciliation` API report has no screen of its own.
- Real QuickBooks Online, Zoho Books and Odoo sample files: the vendor profiles only use column names the vendors' own documentation shows. Odoo is never auto-detected.
- Packages with more than 2,000 rows in a data type (the package is built in one request).
