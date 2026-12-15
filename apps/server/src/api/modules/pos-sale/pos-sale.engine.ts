import type { PosSaleResolvedRequest, PosSaleStatus, PosSaleStep, PosSaleTaxStatus } from "@avuny/contracts"

/**
 * Quick sale step engine. Pure orchestration: the order, delivery, invoice and payment steps are ports, so the
 * resume and compensation rules can be tested without a database.
 *
 * One request runs at most `maxSteps` steps (#1549): a whole sale composes four posting lifecycles, which is
 * more database round trips than one Worker invocation is allowed, so the client drives the steps and each
 * request carries one. The rules below are what makes that safe.
 *
 * Rules (Khaled, 2026-12-01 20:52):
 *  - Idempotent: the same key always resolves to the same sale. A COMPLETED sale is returned as is.
 *  - Resumable: every finished step stores its document id, a retry continues at the first step without one.
 *  - A temporary failure (transient code or thrown error) leaves the sale FAILED and retryable. Nothing is reversed.
 *  - Only a terminal failure compensates. Compensation reverses what was posted with reversal documents; stock and
 *    accounting history is never edited or deleted.
 */

export type StepOutcome = { ok: true; id: string } | { ok: false; code: string }

export interface PosSaleRecord {
  id: string
  status: PosSaleStatus
  requestHash: string
  salesOrderId: string | null
  salesDeliveryId: string | null
  salesInvoiceId: string | null
  customerPaymentId: string | null
  failedStep: PosSaleStep | null
  errorCode: string | null
  /** TAX_RESOLVED when the classification resolved, TAX_NOT_CONFIGURED when the org has no tax configuration. */
  taxStatus: PosSaleTaxStatus
}

export interface PosSaleStore {
  findByKey(orgId: string, key: string): Promise<PosSaleRecord | undefined>
  /** One sale by id, with the request it was priced from, so a later step request can resume it. */
  findById(
    orgId: string,
    id: string
  ): Promise<{ sale: PosSaleRecord; resolvedRequest: PosSaleResolvedRequest | null } | undefined>
  /** Insert a PROCESSING sale. Returns the existing row when another request inserted the same key first. */
  insert(orgId: string, key: string, requestHash: string): Promise<{ sale: PosSaleRecord; created: boolean }>
  /** Take over an existing sale: FAILED, or PROCESSING with an expired lease. False when another runner holds it. */
  claim(orgId: string, id: string): Promise<boolean>
  /** Drop the step lease so the next request of the same client-driven sale can run the next step at once. */
  release(orgId: string, id: string): Promise<void>
  /**
   * The document id this step may create, fixed before the create (#1549 review). A retry gets the same id,
   * so the document's own primary key refuses a second document even when the recording below was lost.
   */
  claimStep(orgId: string, id: string, step: PosSaleStep): Promise<{ documentId: string; claimed: boolean }>
  /** The id a step's document was created with, or undefined when the step never claimed one. */
  stepDocument(orgId: string, id: string, step: PosSaleStep): Promise<string | undefined>
  recordStep(orgId: string, id: string, step: PosSaleStep, documentId: string): Promise<void>
  markFailed(orgId: string, id: string, step: PosSaleStep, errorCode: string): Promise<void>
  markCompleted(orgId: string, id: string): Promise<void>
  markCompensated(orgId: string, id: string, errorCode: string): Promise<void>
}

export interface PosSalePorts {
  /**
   * Each step creates its document with the id it is given, and adopts the document when one already exists
   * with that id (#1549 review). That is what makes a step safe to repeat after an invocation died between
   * the document's commit and the recording of its id.
   */
  createOrder(sale: PosSaleRecord, documentId: string): Promise<StepOutcome>
  createDelivery(sale: PosSaleRecord, documentId: string): Promise<StepOutcome>
  createInvoice(sale: PosSaleRecord, documentId: string): Promise<StepOutcome>
  recordPayment(sale: PosSaleRecord, documentId: string): Promise<StepOutcome>
  /**
   * Reverse every posted document of the sale, newest first. Must itself be safe to repeat.
   * A failed reversal is reported, never swallowed: the sale is only COMPENSATED when this succeeds.
   */
  compensate(sale: PosSaleRecord): Promise<StepOutcome>
}

/** Codes that mean "try again": the same request can succeed unchanged. Everything else is terminal. */
export const TRANSIENT_CODES: ReadonlySet<string> = new Set([
  "SALES_DELIVERY_PROJECTION_CONFLICT",
  "SALES_DELIVERY_NUMBER_TAKEN",
  "SALES_INVOICE_NUMBER_TAKEN",
  "CUSTOMER_PAYMENT_NUMBER_TAKEN",
  "SALES_ORDER_NUMBER_TAKEN",
  "TRANSIENT",
])

export type PosSaleRunResult =
  | { kind: "COMPLETED"; sale: PosSaleRecord }
  /** Steps remain: the client sends the next request and the sale continues at the first step with no document. */
  | { kind: "PROGRESS"; sale: PosSaleRecord }
  | { kind: "RETRYABLE"; sale: PosSaleRecord; step: PosSaleStep; code: string }
  | { kind: "COMPENSATED"; sale: PosSaleRecord; code: string }
  | { kind: "IN_PROGRESS"; sale: PosSaleRecord }
  /** The key was used before with a different request. Nothing is run. */
  | { kind: "CONFLICT"; sale: PosSaleRecord }

const STEP_FIELD = {
  ORDER: "salesOrderId",
  DELIVERY: "salesDeliveryId",
  INVOICE: "salesInvoiceId",
  PAYMENT: "customerPaymentId",
} as const satisfies Record<PosSaleStep, keyof PosSaleRecord>

const STEP_PORT = {
  ORDER: "createOrder",
  DELIVERY: "createDelivery",
  INVOICE: "createInvoice",
  PAYMENT: "recordPayment",
} as const satisfies Record<PosSaleStep, keyof PosSalePorts>

const STEPS: readonly PosSaleStep[] = ["ORDER", "DELIVERY", "INVOICE", "PAYMENT"]

export function createPosSaleEngine(store: PosSaleStore, ports: PosSalePorts) {
  return {
    async run(
      orgId: string,
      key: string,
      requestHash: string,
      maxSteps: number = STEPS.length
    ): Promise<PosSaleRunResult> {
      const { sale: found, created } = await store.insert(orgId, key, requestHash)
      if (found.requestHash !== requestHash) return { kind: "CONFLICT", sale: found }
      if (found.status === "COMPLETED") return { kind: "COMPLETED", sale: found }
      if (found.status === "COMPENSATED") {
        return { kind: "COMPENSATED", sale: found, code: found.errorCode ?? "POS_SALE_COMPENSATED" }
      }
      if (!created && !(await store.claim(orgId, found.id))) return { kind: "IN_PROGRESS", sale: found }

      let sale: PosSaleRecord = { ...found, status: "PROCESSING", failedStep: null }
      let ran = 0
      for (const step of STEPS) {
        if (sale[STEP_FIELD[step]]) continue
        // One request carries one posting lifecycle (#1549). Everything already done is skipped, so a
        // resumed sale continues at the first step with no document instead of starting over.
        if (ran >= maxSteps) {
          await store.release(orgId, sale.id)
          return { kind: "PROGRESS", sale: { ...sale, status: "PROCESSING" } }
        }
        ran += 1
        // The id is fixed before the create, so a step that already posted can be adopted rather than repeated.
        const claim = await store.claimStep(orgId, sale.id, step)
        let outcome: StepOutcome
        try {
          outcome = await ports[STEP_PORT[step]](sale, claim.documentId)
        } catch {
          outcome = { ok: false, code: "TRANSIENT" }
        }
        if (outcome.ok) {
          try {
            await store.recordStep(orgId, sale.id, step, outcome.id)
          } catch {
            // The document is committed and its id is in the step ledger, so this is a lost recording rather
            // than a lost document (#1549 review). Read the id back and record it; the document itself is
            // already correct, so nothing is reversed.
            const recorded = await store.stepDocument(orgId, sale.id, step)
            if (!recorded) throw new Error("POS_SALE_STEP_RECORD_LOST")
            try {
              await store.recordStep(orgId, sale.id, step, recorded)
            } catch {
              await store.release(orgId, sale.id)
              return {
                kind: "RETRYABLE",
                sale: { ...sale, status: "FAILED", failedStep: step, errorCode: "POS_SALE_STEP_RECORD_LOST" },
                step,
                code: "POS_SALE_STEP_RECORD_LOST",
              }
            }
            sale = { ...sale, [STEP_FIELD[step]]: recorded }
            continue
          }
          sale = { ...sale, [STEP_FIELD[step]]: outcome.id }
          continue
        }
        if (TRANSIENT_CODES.has(outcome.code)) {
          await store.markFailed(orgId, sale.id, step, outcome.code)
          return { kind: "RETRYABLE", sale: { ...sale, status: "FAILED", failedStep: step, errorCode: outcome.code }, step, code: outcome.code }
        }
        let compensation: StepOutcome
        try {
          compensation = await ports.compensate(sale)
        } catch {
          compensation = { ok: false, code: "TRANSIENT" }
        }
        if (!compensation.ok) {
          // A posted document could not be reversed, so the sale is not compensated.
          // Leave it FAILED/retryable with the reversal code surfaced.
          await store.markFailed(orgId, sale.id, step, compensation.code)
          return { kind: "RETRYABLE", sale: { ...sale, status: "FAILED", failedStep: step, errorCode: compensation.code }, step, code: compensation.code }
        }
        await store.markCompensated(orgId, sale.id, outcome.code)
        return { kind: "COMPENSATED", sale: { ...sale, status: "COMPENSATED", errorCode: outcome.code }, code: outcome.code }
      }
      await store.markCompleted(orgId, sale.id)
      return { kind: "COMPLETED", sale: { ...sale, status: "COMPLETED" } }
    },
  }
}
