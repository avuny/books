# Running import and export on the Cloudflare Workers Free plan

Status: design plus code (Bot-004, 2026-12-01). The owner chose not to pay for Workers Paid. The two queues were created by the owner; the queue consumer and cron handlers are now in the Worker (section 7). R2 is NOT used: Cloudflare asks for a credit card to enable it, and the owner declined during development. Nothing here has run on Cloudflare yet. No Cloudflare resource was created by us and no token was used.

## 1. Limits this design works within

Read from Cloudflare's docs on 2026-12-01:

| Limit (Workers Free) | Value | Source |
| --- | --- | --- |
| CPU time per HTTP request and per cron trigger | 10 ms | https://developers.cloudflare.com/workers/platform/limits/ |
| Subrequests per invocation | 50 (fetch, R2, KV, D1; queue sends are not in this list, see section 5) | same |
| Cron triggers per account | 5 | same |
| Queues operations per day | 10,000, about 3 per message (write, read, delete) | https://developers.cloudflare.com/queues/platform/pricing/ |
| Queue message retention | 24 hours, fixed | https://developers.cloudflare.com/queues/platform/limits/ |
| R2 free tier | 10 GB-month, 1M Class A, 10M Class B per month | https://developers.cloudflare.com/r2/pricing/ |

Not confirmed: whether R2 asks for a card on file for the free tier. The owner checks that when he creates the bucket.

## 2. Design

The database job row is the source of truth. The queue is only a nudge.

1. The client loop (driver 1 in architecture.md) stays the main way a job advances while a page is open. It costs no queue operations.
2. For jobs nobody is driving, an `AdvanceMessage` goes on the queue and each delivery runs one small `advance`. A step that has more to do acknowledges and enqueues the next message (3 queue operations per step).
3. A cron sweep (every 15 minutes) lists running jobs and re-enqueues any job with no advance for 2 minutes. This is also the recovery for a lost message: after 24 hours a queued message is gone, so a job whose last advance is older than that is simply enqueued again from its row (`LOST_MESSAGE_AFTER_SECONDS` is 23 hours, a margin before retention).
4. The daily budget is capped. The sweep asks how many messages are left today (`messagesLeftToday`) and enqueues the longest-waiting jobs first. The rest wait for the next sweep. Thirty percent of the 10,000 operations stay in reserve for retries, so about 2,333 messages a day are usable.
5. The daily cleanup (retention) is a second cron trigger, so two of the five triggers are used.
6. Each invocation counts its subrequests (`SubrequestBudget`, stops at 40 of 50) and hands the rest to the next step instead of failing.

If the queue turns out to be a problem, the same `advance` functions can run from the cron sweep alone: one small step per job per tick. That is slower (one step every 15 minutes) and is the fallback, not the plan.

## 3. Measured CPU of the pure batch work

Script: `apps/server/scripts/bench-data-exchange.ts` (`npx tsx scripts/bench-data-exchange.ts`).

These are **Node timings on a build machine, not Workers timings**. They exclude the database driver, authentication, JSON handling and cold start. Median and worst of 15 runs after one warm-up run, from the run on 2026-12-01:

| Work | Median ms | Worst ms |
| --- | --- | --- |
| validate 25 rows (3 columns) | 0.14 | 0.55 |
| validate 200 rows (3 columns) | 3.43 | 12.49 |
| CSV 500 rows x 10 columns | 1.39 | 3.65 |
| CSV 2000 rows x 10 columns | 2.43 | 7.45 |
| NDJSON 2000 rows x 10 columns | 1.91 | 2.23 |
| XLSX 500 rows x 10 columns | 2.63 | 4.46 |
| XLSX 2000 rows x 10 columns | 9.34 | 11.23 |

What this says, and what it does not:

- Today's batch sizes are too big for 10 ms. Validating 200 rows already peaks above 10 ms in the worst run, and one XLSX of 2,000 rows is at the limit by itself, before any database work.
- XLSX is the risk. The builder writes the whole workbook in one step, so its CPU grows with rows. CSV and NDJSON are cheap and can be written in chunks.
- The per-row cost of the database writes (25 rows per advance today) is **not measured**. It needs a deployed Worker and its CPU time in observability.

Starting values until measured on a Worker, from `rowsForCpuBudget` (pure work may use 20 percent of the 10 ms, the rest is headroom for what the script cannot see):

| Step | Today | Free-plan start | Basis |
| --- | --- | --- | --- |
| Validate chunk | 200 rows | 30 rows | worst-run 0.06 ms per row |
| Write rows per advance | 25 | 10 | unmeasured, kept small because each row runs several queries |
| Export CSV and NDJSON page | 500 | 500 | 1.4 ms median |
| XLSX export | up to 2,000 rows in one step | 400 rows per file | 2 ms budget at about 0.005 ms per row |

These are starting points, not capacity claims. Do not tell users a row count until a deployed Worker confirms it.

## 4. What changes in code later (needs the owner's resources)

Nothing below is built yet because it needs the queue, bucket and cron to exist:

- Worker `queue` and `scheduled` exports and the wrangler bindings, through a normal PR.
- Using the free-plan batch sizes above (the constants in `data-exchange.service.ts` and `export-jobs.service.ts` are unchanged in this PR).
- Large XLSX: refuse above the measured row count with a message that suggests CSV.
- Switching exports to R2 (the store and its tests already exist).

## 5. Open points

- Whether a database query over a TCP connection counts as a subrequest is not stated in the limits page, which lists fetch, R2, KV and D1. Measure it on the first deploy and adjust `SubrequestBudget`.
- Whether `queue.send()` counts toward the 50 subrequests is not stated. The Worker adapter should spend one from `SubrequestBudget` for each send to be safe (not built yet).
- The Free plan caps requests per day at 100,000. Client polling of an open page counts toward that.

## 6. What the owner must do (free route)

- Create a private R2 bucket `avuny-books-data-exchange`. Tell us if Cloudflare asks for a card.
- Create queue `data-exchange-advance` and dead-letter queue `data-exchange-advance-dlq`.
- Make sure the deploy token can edit Queues. Cron triggers come with the deploy.
- If R2 needs a card and he declines, the database-only route (no R2) is used and exports stay in the database chunks they use today.

## 7. What is wired now (queue and cron, no R2)

- `src/index.ts` exports `fetch`, `queue` and `scheduled`. `wrangler.jsonc` binds the producers `DATA_EXCHANGE_ADVANCE` (queue `data-exchange-advance`) and `DATA_EXCHANGE_ADVANCE_DLQ` (queue `data-exchange-advance-dlq`), a consumer with `max_batch_size` 1, `max_retries` 5 and the dead letter queue, and two cron triggers: `*/15 * * * *` (sweep) and `17 3 * * *` (retention).
- Consumer (`queue-worker.ts`, `worker-wiring.ts`): one `advanceImport` or `advanceExport` per message, run as the job's creator. More work: the next message is sent. Transient failure: retry with backoff. Permanent failure, exhausted attempts or a malformed body: sent to the dead letter queue, then acknowledged. A failed hand-over retries the message.
- Sweep: restarts running jobs with no advance for 2 minutes, oldest first, at most 24 per sweep (keeps one sweep inside the 50 subrequests) and never more than the day's budget. The budget comes from a per-day counter in the table `data_exchange_queue_usage` (one row per UTC day, because Cloudflare resets the Queues limit at 00:00 UTC): usable messages (10,000 operations x 70%, 3 operations per message = 2,333) minus the messages sent today. Every send by the consumer (next step, dead letter) and by the sweep is counted. Not counted: retries and redeliveries Cloudflare makes itself, which the 30% reserve covers. Counting is best effort: if the counter write fails the message is still sent and the failure is logged; if the counter cannot be read the sweep restarts nothing that run. The consumer's own chain of steps is not stopped by the budget (a stopped job would be worse than a late one); once the real limit is hit, Cloudflare refuses the send, the message is retried and the sweep picks the job up later from its database row.
- Retention: import rows and export chunks, as before.
- Nothing sends a message on its own when a job is created: the page loop still drives jobs while open, and the sweep picks up the rest. This keeps queue use low.
- Files stay in the database (`export_files` chunks). Limits that imposes: an export is refused above 100,000 rows or 50 MB, chunks are 250 KB, a finished export is kept 24 hours; an import file follows the upload limit and staged rows live in the database until retention. `ExportFileStore` and `createR2FileStore` exist, so R2 is a later switch (bucket `avuny-books-data-exchange`, binding commented out in `wrangler.jsonc` until the bucket exists, since a binding to a missing bucket breaks the deploy).
- Not run on Cloudflare. A deploy needs the deploy token to have Queues Edit. The first real run is what will tell us the CPU and subrequest costs (section 5).

- S3-compatible storage is built and switched on by settings only (`storage.md`). It keeps the free-plan limits: one subrequest per operation, no read-back at the end, at most 40 chunks per file.
