import { and, inArray, eq } from "drizzle-orm"
import { exportJobs, importJobs } from "@avuny/db"
import { db } from "../../db.js"
import { createPostgresAttachmentStore } from "../attachment/attachment-store.js"
import { runAttachmentRetention } from "../attachment/attachment-retention.js"
import { dataExchangeService } from "./deps.js"
import type { AdvanceMessage, StalledJob } from "./queue-driver.js"
import { createQueueUsage, countingSender, messagesLeftToday } from "./queue-usage.js"
import { SWEEP_ENQUEUE_CAP, handleQueueBatch, handleScheduled, toAdvanceOutcome, type QueueMessageLike, type QueueSender } from "./queue-worker.js"

/** Bindings this code uses. Both are optional: without them the Worker still serves requests and runs retention. */
export interface DataExchangeWorkerEnv {
  DATA_EXCHANGE_ADVANCE?: QueueSender
  DATA_EXCHANGE_ADVANCE_DLQ?: QueueSender
}

const log = (event: string, data: Record<string, unknown>) => console.log(JSON.stringify({ event, ...data }))

/** Runs one advance as the job's creator, with that user's permissions (never elevated). */
async function advance(msg: AdvanceMessage) {
  const result =
    msg.kind === "import"
      ? await dataExchangeService.advanceImport(msg.actorId, msg.orgId, msg.jobId)
      : await dataExchangeService.advanceExport(msg.actorId, msg.orgId, msg.jobId)
  return toAdvanceOutcome(msg.kind, result as never)
}

/** Running jobs and the time of their last advance. Imports record it; exports use their last update. */
async function listRunningJobs(): Promise<StalledJob[]> {
  const imports = await db
    .select({ orgId: importJobs.orgId, jobId: importJobs.id, actorId: importJobs.createdBy, at: importJobs.lastAdvanceAt })
    .from(importJobs)
    .where(eq(importJobs.status, "PROCESSING"))
  const exports_ = await db
    .select({ orgId: exportJobs.orgId, jobId: exportJobs.id, actorId: exportJobs.createdBy, at: exportJobs.updatedAt })
    .from(exportJobs)
    .where(and(inArray(exportJobs.status, ["QUEUED", "GENERATING"])))
  return [
    ...imports.map((r) => ({ kind: "import" as const, orgId: r.orgId, jobId: r.jobId, actorId: r.actorId, lastAdvanceAt: r.at })),
    ...exports_.map((r) => ({ kind: "export" as const, orgId: r.orgId, jobId: r.jobId, actorId: r.actorId, lastAdvanceAt: r.at })),
  ]
}

/** The `queue` and `scheduled` exports of the Worker. */
export const dataExchangeWorker = {
  async queue(batch: { messages: readonly QueueMessageLike[] }, env: DataExchangeWorkerEnv): Promise<void> {
    if (!env.DATA_EXCHANGE_ADVANCE) {
      // No producer binding: nothing can be handed on, so let the messages be redelivered.
      for (const m of batch.messages) m.retry({ delaySeconds: 60 })
      return
    }
    const usage = createQueueUsage(db)
    await handleQueueBatch(batch.messages, {
      advance,
      queue: countingSender(env.DATA_EXCHANGE_ADVANCE, usage, log),
      dlq: env.DATA_EXCHANGE_ADVANCE_DLQ ? countingSender(env.DATA_EXCHANGE_ADVANCE_DLQ, usage, log) : undefined,
      log,
    })
  },

  async scheduled(controller: { cron: string; scheduledTime?: number }, env: DataExchangeWorkerEnv): Promise<void> {
    const now = controller.scheduledTime ? new Date(controller.scheduledTime) : new Date()
    const queue = env.DATA_EXCHANGE_ADVANCE
    const usage = createQueueUsage(db)
    let sent = 0
    try {
      await handleScheduled(controller.cron, now, {
        // The day's budget from the counter, and never more than SWEEP_ENQUEUE_CAP per run: that keeps one
        // sweep inside the free plan's 50 subrequests (one queue send each, counted with one write at the end).
        messagesLeftToday: async () => {
          if (!queue) return 0
          try {
            return Math.min(SWEEP_ENQUEUE_CAP, await messagesLeftToday(usage, now))
          } catch (error) {
            log("data-exchange.queue.count-read-failed", { error: error instanceof Error ? error.message : "unknown" })
            return 0
          }
        },
        listRunningJobs,
        enqueue: async (msg) => {
          if (!queue) return
          await queue.send(msg)
          sent += 1
        },
        runImportRetention: (at) => dataExchangeService.runRetention(at),
        runExportRetention: (at) => dataExchangeService.runExportRetention(at),
        runAttachmentRetention: (at) => runAttachmentRetention({ db, store: createPostgresAttachmentStore(db) }, at),
        log,
      })
    } finally {
      try {
        await usage.add(sent, now)
      } catch (error) {
        log("data-exchange.queue.count-failed", { error: error instanceof Error ? error.message : "unknown" })
      }
    }
  },
}
