import type { QuickReceiptRunStatus, QuickReceiptRunStep } from "@avuny/contracts"

/**
 * Receive-and-pay run engine. Pure orchestration over ports, so the resume and compensation rules are
 * testable without a database or a route.
 *
 * Rules (docs/proposals/receive-and-pay-recovery.md, copying the POS quick sale that already proved them):
 *  - Idempotent: the same key always resolves to the same run. A COMPLETED run is returned as it is.
 *  - Resumable: `step` is the last step that finished, so a retry continues at the step after it.
 *  - Transient versus terminal: a transient code leaves the run FAILED and retryable and reverses nothing.
 *    Only a terminal failure compensates.
 *  - Compensation never edits history: posted documents are reversed with reversal documents, drafts deleted.
 *  - The same key with a different request is a conflict, never a silent resume.
 *
 * One step per call, because each step is its own HTTP request: the whole flow in one request passes the
 * Worker subrequest limit, which is why the browser drives it in the first place.
 */

export type StepOutcome = { ok: true; id: string } | { ok: false; code: string }

export interface QuickReceiptRunRecord {
  id: string
  status: QuickReceiptRunStatus
  requestHash: string
  purchaseOrderId: string
  /** The last step that finished, null before the first one. */
  step: QuickReceiptRunStep | null
  failedStep: QuickReceiptRunStep | null
  errorCode: string | null
  purchaseReceiptId: string | null
  vendorBillId: string | null
  vendorPaymentId: string | null
  /** False when the run only receives and bills, leaving the payment for the ordinary payment screen. */
  paysNow: boolean
}

export interface QuickReceiptRunStore {
  findByKey(orgId: string, key: string): Promise<QuickReceiptRunRecord | undefined>
  get(orgId: string, id: string): Promise<QuickReceiptRunRecord | undefined>
  /** Insert a PROCESSING run. Returns the existing row when another request inserted the same key first. */
  insert(
    orgId: string,
    key: string,
    requestHash: string,
    purchaseOrderId: string,
    paysNow: boolean
  ): Promise<{ run: QuickReceiptRunRecord; created: boolean }>
  /**
   * Take over a run: FAILED, or PROCESSING with an expired lease. False when another runner holds it.
   * The lease lasts one step: every write below releases it, so the browser's next advance can claim
   * the same run. A lease that outlived the step would make the client's second call look like another
   * tab's run.
   */
  claim(orgId: string, id: string): Promise<boolean>
  recordStep(
    orgId: string,
    id: string,
    step: QuickReceiptRunStep,
    documentId: string
  ): Promise<void>
  markFailed(
    orgId: string,
    id: string,
    step: QuickReceiptRunStep,
    errorCode: string
  ): Promise<void>
  markCompleted(orgId: string, id: string): Promise<void>
  markCompensated(orgId: string, id: string, errorCode: string): Promise<void>
}

export interface QuickReceiptRunPorts {
  createReceipt(run: QuickReceiptRunRecord): Promise<StepOutcome>
  postReceipt(run: QuickReceiptRunRecord): Promise<StepOutcome>
  createBill(run: QuickReceiptRunRecord): Promise<StepOutcome>
  postBill(run: QuickReceiptRunRecord): Promise<StepOutcome>
  createPayment(run: QuickReceiptRunRecord): Promise<StepOutcome>
  postPayment(run: QuickReceiptRunRecord): Promise<StepOutcome>
  /** Reverse every posted document of the run, newest first. Must itself be safe to repeat. */
  compensate(run: QuickReceiptRunRecord): Promise<StepOutcome>
}

/** Codes that mean "try again": the same request can succeed unchanged. Everything else is terminal. */
export const QUICK_RECEIPT_TRANSIENT_CODES: ReadonlySet<string> = new Set([
  "PURCHASE_RECEIPT_NUMBER_TAKEN",
  "VENDOR_BILL_NUMBER_TAKEN",
  "VENDOR_PAYMENT_NUMBER_TAKEN",
  "PROJECTION_CONFLICT",
  "TRANSIENT",
])

const STEPS: readonly QuickReceiptRunStep[] = [
  "RECEIPT",
  "RECEIPT_POST",
  "BILL",
  "BILL_POST",
  "PAYMENT",
  "PAYMENT_POST",
]

const STEP_PORT = {
  RECEIPT: "createReceipt",
  RECEIPT_POST: "postReceipt",
  BILL: "createBill",
  BILL_POST: "postBill",
  PAYMENT: "createPayment",
  PAYMENT_POST: "postPayment",
} as const satisfies Record<QuickReceiptRunStep, keyof QuickReceiptRunPorts>

const POST_STEPS: ReadonlySet<QuickReceiptRunStep> = new Set([
  "RECEIPT_POST",
  "BILL_POST",
  "PAYMENT_POST",
])

/** Which record field holds the document a step belongs to. A POST step shares its create step's. */
const STEP_FIELD = {
  RECEIPT: "purchaseReceiptId",
  RECEIPT_POST: "purchaseReceiptId",
  BILL: "vendorBillId",
  BILL_POST: "vendorBillId",
  PAYMENT: "vendorPaymentId",
  PAYMENT_POST: "vendorPaymentId",
} as const satisfies Record<QuickReceiptRunStep, keyof QuickReceiptRunRecord>

const TERMINAL: ReadonlySet<QuickReceiptRunStatus> = new Set(["COMPLETED", "COMPENSATED"])

export type StartResult =
  | { kind: "STARTED"; run: QuickReceiptRunRecord }
  | { kind: "EXISTING"; run: QuickReceiptRunRecord }
  /** The key was used before with a different request. Nothing is run. */
  | { kind: "KEY_REUSED"; run: QuickReceiptRunRecord }

export type AdvanceResult =
  | { kind: "STEP_DONE"; run: QuickReceiptRunRecord; step: QuickReceiptRunStep }
  | { kind: "COMPLETED"; run: QuickReceiptRunRecord }
  | { kind: "RETRYABLE"; run: QuickReceiptRunRecord; step: QuickReceiptRunStep; code: string }
  | { kind: "COMPENSATED"; run: QuickReceiptRunRecord; code: string }
  /** The failure could not be compensated. The run stays FAILED so the undo can be retried. */
  | { kind: "COMPENSATION_FAILED"; run: QuickReceiptRunRecord; code: string }
  | { kind: "IN_PROGRESS"; run: QuickReceiptRunRecord }
  | { kind: "TERMINAL"; run: QuickReceiptRunRecord }
  | { kind: "NOT_FOUND" }

export type UndoResult =
  | { kind: "COMPENSATED"; run: QuickReceiptRunRecord; code: string }
  | { kind: "NOTHING_TO_UNDO"; run: QuickReceiptRunRecord }
  | { kind: "NOT_COMPENSABLE"; run: QuickReceiptRunRecord }
  | { kind: "IN_PROGRESS"; run: QuickReceiptRunRecord }
  | { kind: "COMPENSATION_FAILED"; run: QuickReceiptRunRecord; code: string }
  | { kind: "NOT_FOUND" }

/** The step after the last finished one, or null when the run has nothing left to do. */
const nextStep = (run: QuickReceiptRunRecord): QuickReceiptRunStep | null => {
  if (run.step === null) return STEPS[0]!
  const at = STEPS.indexOf(run.step)
  return STEPS[at + 1] ?? null
}

export function createQuickReceiptRunEngine(
  store: QuickReceiptRunStore,
  ports: QuickReceiptRunPorts
) {
  return {
    async start(
      orgId: string,
      key: string,
      requestHash: string,
      purchaseOrderId: string,
      paysNow: boolean
    ): Promise<StartResult> {
      const { run, created } = await store.insert(
        orgId,
        key,
        requestHash,
        purchaseOrderId,
        paysNow
      )
      if (run.requestHash !== requestHash) return { kind: "KEY_REUSED", run }
      return { kind: created ? "STARTED" : "EXISTING", run }
    },

    async advance(orgId: string, id: string): Promise<AdvanceResult> {
      const found = await store.get(orgId, id)
      if (!found) return { kind: "NOT_FOUND" }
      if (TERMINAL.has(found.status)) return { kind: "TERMINAL", run: found }
      if (!(await store.claim(orgId, id))) return { kind: "IN_PROGRESS", run: found }

      let run: QuickReceiptRunRecord = {
        ...found,
        status: "PROCESSING",
        failedStep: null,
        errorCode: null,
      }
      const step = nextStep(run)
      // Nothing left: the run paid what it had to and the last step already finished.
      if (step === null) {
        await store.markCompleted(orgId, id)
        return { kind: "COMPLETED", run: { ...run, status: "COMPLETED" } }
      }
      // A run that does not pay now is finished once the bill is posted.
      if (!run.paysNow && (step === "PAYMENT" || step === "PAYMENT_POST")) {
        await store.markCompleted(orgId, id)
        return { kind: "COMPLETED", run: { ...run, status: "COMPLETED" } }
      }

      let outcome: StepOutcome
      try {
        outcome = await ports[STEP_PORT[step]](run)
      } catch {
        outcome = { ok: false, code: "TRANSIENT" }
      }

      if (outcome.ok) {
        // A POST step posts the document its create step made, so the run keeps the create step's
        // id: the ports return the same document, and a store must never be handed two ids for one
        // document.
        const documentId = POST_STEPS.has(step)
          ? (run[STEP_FIELD[step]] ?? outcome.id)
          : outcome.id
        await store.recordStep(orgId, id, step, documentId)
        run = { ...run, step, ...documentField(step, documentId) }
        if (nextStep(run) === null || (!run.paysNow && step === "BILL_POST")) {
          await store.markCompleted(orgId, id)
          return { kind: "COMPLETED", run: { ...run, status: "COMPLETED" } }
        }
        return { kind: "STEP_DONE", run, step }
      }

      if (QUICK_RECEIPT_TRANSIENT_CODES.has(outcome.code)) {
        await store.markFailed(orgId, id, step, outcome.code)
        return {
          kind: "RETRYABLE",
          run: { ...run, status: "FAILED", failedStep: step, errorCode: outcome.code },
          step,
          code: outcome.code,
        }
      }

      const reversed = await compensateSafely(ports, run)
      if (!reversed.ok) {
        await store.markFailed(orgId, id, step, reversed.code)
        return {
          kind: "COMPENSATION_FAILED",
          run: { ...run, status: "FAILED", failedStep: step, errorCode: reversed.code },
          code: reversed.code,
        }
      }
      await store.markCompensated(orgId, id, outcome.code)
      return {
        kind: "COMPENSATED",
        run: { ...run, status: "COMPENSATED", failedStep: step, errorCode: outcome.code },
        code: outcome.code,
      }
    },

    /** Compensates a run the user asked to undo, or a FAILED one whose compensation has to be retried. */
    async undo(orgId: string, id: string): Promise<UndoResult> {
      const found = await store.get(orgId, id)
      if (!found) return { kind: "NOT_FOUND" }
      if (found.status === "COMPENSATED") {
        return { kind: "NOTHING_TO_UNDO", run: found }
      }
      if (found.status === "PROCESSING") return { kind: "IN_PROGRESS", run: found }
      if (found.step === null && found.status === "FAILED") {
        // Nothing was created, so there is nothing to reverse.
        await store.markCompensated(orgId, id, found.errorCode ?? "QUICK_RECEIPT_STEP_FAILED")
        return {
          kind: "NOTHING_TO_UNDO",
          run: { ...found, status: "COMPENSATED" },
        }
      }
      if (!(await store.claim(orgId, id))) return { kind: "IN_PROGRESS", run: found }

      const reversed = await compensateSafely(ports, found)
      if (!reversed.ok) {
        await store.markFailed(orgId, id, found.step ?? STEPS[0]!, reversed.code)
        return {
          kind: "COMPENSATION_FAILED",
          run: { ...found, status: "FAILED", errorCode: reversed.code },
          code: reversed.code,
        }
      }
      const code = found.errorCode ?? "QUICK_RECEIPT_COMPENSATED"
      await store.markCompensated(orgId, id, code)
      return { kind: "COMPENSATED", run: { ...found, status: "COMPENSATED", errorCode: code }, code }
    },
  }
}

const documentField = (
  step: QuickReceiptRunStep,
  id: string
): Partial<QuickReceiptRunRecord> => ({ [STEP_FIELD[step]]: id })

const compensateSafely = async (
  ports: QuickReceiptRunPorts,
  run: QuickReceiptRunRecord
): Promise<StepOutcome> => {
  try {
    return await ports.compensate(run)
  } catch {
    return { ok: false, code: "TRANSIENT" }
  }
}
