# Click-test checklist for the owner

Nothing in import and export has been click-tested in a browser yet. Only unit, integration and e2e tests have run. This list is how to check it by hand on dev. It takes about 45 minutes. Use a test organization and fake data: imports cannot be undone. Replace `{orgId}` with the organization id. Labels are the English ones in the app. For setup and file formats, see `HOWTO.md`.

How to report a failure: write the step number, what you saw, and a screenshot. A failure looks like a red error box, a spinner that never ends, a blank page, a count that is wrong, or text that is not what the step says.

## A. Export

1. Open `/organization/{orgId}/data/export`. Pick "Units" (or Customers), Format CSV, press "Export and download". See a file download with a header row and one row per record. Failure: no download, or an error box.
2. Repeat with Format XLSX. Open it in Excel or Sheets. See the same rows. Failure: file will not open, or Arabic text is broken.
3. Open `/organization/{orgId}/data/export/history`. See both exports with a status and a "Download" link. Failure: missing rows, or Download gives an error.

## B. CSV import with money in major units

4. Make a CSV for "Items" or "Opening stock for existing items" with a money column of `5`, `5.25` and `125.75`.
5. Open `/organization/{orgId}/data/import`, pick the data type, choose the file. Press "Upload and analyze". See the Analysis table.
6. "Map columns": check each field has a column and a "Match %". Choose the money unit if asked. Press "Save mapping". Failure: the message "This mapping has no money unit".
7. "Check and import": see "Ready to import: 3". Tick "I understand an import cannot be undone", press "Start import". See "Import finished" and "Created: 3".
8. Open the new records. See 5.00, 5.25 and 125.75, not 0.05 or 500. Failure: any value that is 100 times too small or too big.
9. Put text in one money cell and import again. See that row under "With errors (skipped)" and "Download rejected rows (CSV)". Importing the same good file again must say "Already exists or was imported before", not create copies.

## C. Source system auto-detect

10. In step 5 use a file with the QuickBooks Online chart of accounts headers: `Account Number, Account Name, Type, Detail Type`. See "This looks like a QuickBooks Online file. Change?". Failure: it says nothing, or names the wrong system.
11. Use a plain Avuny file. See "Could not tell where this file came from, so it will use generic mapping." This is correct. Odoo is never auto-detected, so a vendor file named for Odoo showing this message is not a failure.

## D. Opening stock

12. New items: import Items with opening quantity, cost and location. Open the item. See the stock and the cost.
13. Existing items: pick "Opening stock for existing items". Use Item, Location, Batch number, Quantity, Unit cost, As-of date. Import. See "Created" and the stock on hand report showing the quantity.
14. Import the same job file again. See no second posting (a warning "already posted" or "Already exists"). Failure: stock doubled.

## E. Reconciliation

15. On the done step of step 13, see the "Reconciliation" panel. For a job of up to 500 rows it should run by itself: "Verifying..." then "Checked at ...", with Passed, Mismatch and Not verified counts. Failure: the panel says "Not verified yet" with no run, or the error "Could not run the reconciliation."
16. Press "Verify now". See a new "Checked at" time and the same counts. Item and Warehouse columns show names, not short ids. Failure: ids like `a1b2c3d4`.
17. Open `/organization/{orgId}/data/import/history`, press "Details" on that job. See the same panel and the stored result. For an expired job it shows the stored result only, with no Verify button. Failure: no panel for an opening stock job.
18. A mismatch must show the red warning "The books do not match this file for some rows" and change nothing. Failure: any posting reversed or deleted.
19. A job over 500 rows should say "Not verified" with a note that it is too large for one check. This is expected, not a failure.

## F. Migration package

20. On `/organization/{orgId}/data/export` scroll to "Migration package". Pick a few data types, press "Build and download package". See "Package downloaded with N data types". Failure: a too-large error with 2,000 rows or fewer per type.
21. Open `/organization/{orgId}/data/import/package`, choose that ZIP. See the entities in dependency order with row counts.
22. Press "Stage all files". Nothing is written yet. Then tick the box that says it writes real data and press "Check and import all". See each file mapped, checked and imported in order. Failure: it writes a file that needs you (an unsure mapping or a rejected row) instead of stopping at it.

## G. No bucket (database storage)

23. Make sure no `S3_*` setting is set (the default). Repeat step 1 and step 22. They must work. Failure: a message about a missing bucket or R2 binding.
24. Wait over 24 hours, or check the "Download" link in the export history. After 24 hours it should say expired. Cleanup that runs by itself needs the Cloudflare cron and is not tested here.

## Not covered by this list

Background queue runs, big XLSX files, real QuickBooks Online, Zoho Books and Odoo files, and S3 storage need Cloudflare resources or real vendor files. See `free-plan.md` and the end of `HOWTO.md`.
