import { and, inArray, eq } from "drizzle-orm"
import { exportJobs, importJobs } from "@avuny/db"
import { db } from "../../db.js"
import { dataExchangeService } from "./deps.js"
import type { AdvanceMessage, StalledJob } from "./queue-driver.js"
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
    await handleQueueBatch(batch.messages, { advance, queue: env.DATA_EXCHANGE_ADVANCE, dlq: env.DATA_EXCHANGE_ADVANCE_DLQ, log })
  },

  async scheduled(controller: { cron: string; scheduledTime?: number }, env: DataExchangeWorkerEnv): Promise<void> {
    const now = controller.scheduledTime ? new Date(controller.scheduledTime) : new Date()
    const queue = env.DATA_EXCHANGE_ADVANCE
    await handleScheduled(controller.cron, now, {
      messagesLeftToday: async () => (queue ? SWEEP_ENQUEUE_CAP : 0),
      listRunningJobs,
      enqueue: async (msg) => {
        if (queue) await queue.send(msg)
      },
      runImportRetention: (at) => dataExchangeService.runRetention(at),
      runExportRetention: (at) => dataExchangeService.runExportRetention(at),
      log,
    })
  },
}
