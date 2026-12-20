import type { PosSaleResolvedRequest, PosSaleStatus, PosSaleStep, PosSaleTaxStatus } from "@avuny/contracts"
import { posSaleDocumentId } from "./pos-sale.document-id.js"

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
 *  - CANCELLED is terminal (#1613 review): a sale a cashier cancelled has had its documents reversed, so no request
 *    may post another step on it, and no later write may overwrite the status.
 */

export type StepOutcome =
  | { ok: true; id: string }
  /** `detail` is the refusing service's own message, e.g. which permission was missing (#1855). */
  | { ok: false; code: string; detail?: string }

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
  /**
   * Take over an existing sale that is still in flight: FAILED, or PROCESSING, and only while its lease is free.
   * Returns the lease token it wrote, or null when another runner holds the lease or the status is not in flight
   * (COMPLETED, COMPENSATED, CANCELLED): a finished sale is never re-claimed, whatever its lease clock says.
   *
   * The token names this runner for every later write (#1672), so a runner whose lease expired cannot clear or write
   * over a lease another request has taken since.
   */
  claim(orgId: string, id: string): Promise<string | null>
  /**
   * Take the step lease without touching the row's status, for a caller that reverses the sale's documents instead
   * of posting another step (#1613 review). Null when the sale is finished or another request holds the lease, so
   * a cancel cannot reverse underneath a step that is posting. The token it returns is the cancel's claim (#1672).
   */
  claimLease(orgId: string, id: string): Promise<string | null>
  /**
   * Drop the step lease so the next request of the same client-driven sale can run the next step at once.
   * A no-op once another request holds the lease (#1672): only the runner that took it may clear it.
   */
  release(orgId: string, id: string, token: string): Promise<void>
  /**
   * Remember a step's document on the row. Returns false when the row is no longer in flight, which means a cancel
   * took the sale while this step was posting (#1624 review), or when this runner no longer holds the lease (#1672):
   * the caller must stop rather than write further.
   */
  recordStep(orgId: string, id: string, step: PosSaleStep, documentId: string, token: string): Promise<boolean>
  /** False when the row is no longer in flight or the lease moved on, so the caller knows a cancel owns it now. */
  markFailed(orgId: string, id: string, step: PosSaleStep, errorCode: string, token: string): Promise<boolean>
  /** False when the row is no longer in flight or the lease moved on, so the caller knows a cancel owns it now. */
  markCompleted(orgId: string, id: string, token: string): Promise<boolean>
  /** False when the row is no longer in flight or the lease moved on, so the caller knows a cancel owns it now. */
  markCompensated(orgId: string, id: string, errorCode: string, token: string): Promise<boolean>
  /**
   * Record that a cashier abandoned the sale and its documents were reversed (#1613). Written by the
   * cancel route only, and only after the reversal succeeded. False when the row was no longer cancellable, which
   * means another writer finished it while the reversal ran: the status it wrote is kept, never overwritten. False
   * too when this caller no longer holds the lease (#1672).
   */
  markCancelled(orgId: string, id: string, token: string): Promise<boolean>
}

/**
 * What a step port is told about this attempt (#1689).
 *
 * `probe` says whether a document with the step's derived id could already exist, so the port knows whether the
 * read it does before creating is worth making. It is false only when nothing can be there: this request inserted
 * the sale row and is attempting its first step, so no earlier attempt can have written that document.
 */
export type StepPortOptions = { probe?: boolean }

export interface PosSalePorts {
  /**
   * Each step creates its document with the id it is given, and adopts the document when one already exists
   * with that id (#1549 review). That is what makes a step safe to repeat after an invocation died between
   * the document's commit and the recording of its id.
   */
  createOrder(sale: PosSaleRecord, documentId: string, opts?: StepPortOptions): Promise<StepOutcome>
  createDelivery(sale: PosSaleRecord, documentId: string, opts?: StepPortOptions): Promise<StepOutcome>
  createInvoice(sale: PosSaleRecord, documentId: string, opts?: StepPortOptions): Promise<StepOutcome>
  recordPayment(sale: PosSaleRecord, documentId: string, opts?: StepPortOptions): Promise<StepOutcome>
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
  /** `detail`, when present, is the refusing service's message from the attempt that failed (#1855). */
  | { kind: "COMPENSATED"; sale: PosSaleRecord; code: string; detail?: string }
  | { kind: "IN_PROGRESS"; sale: PosSaleRecord }
  /** A cashier cancelled this sale and its documents are reversed. Nothing is run, ever. */
  | { kind: "CANCELLED"; sale: PosSaleRecord }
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
      // A cancelled sale is over: its documents are reversed, so running a step would post documents for a sale
      // whose earlier ones were taken back, and completing it would overwrite the cancellation (#1613 review).
      if (found.status === "CANCELLED") return { kind: "CANCELLED", sale: found }
      // The lease is taken for a freshly inserted row too (#1672). A created row used to carry no lease, so a cancel
      // could take it and start reversing while this request was posting its first step, and this runner then wrote
      // as if it still owned the row. Every write below names the token taken here.
      const token = await store.claim(orgId, found.id)
      if (!token) return { kind: "IN_PROGRESS", sale: found }

      let sale: PosSaleRecord = { ...found, status: "PROCESSING", failedStep: null }
      let ran = 0
      for (const step of STEPS) {
        if (sale[STEP_FIELD[step]]) continue
        // One request carries one posting lifecycle (#1549). Everything already done is skipped, so a
        // resumed sale continues at the first step with no document instead of starting over.
        if (ran >= maxSteps) {
          await store.release(orgId, sale.id, token)
          return { kind: "PROGRESS", sale: { ...sale, status: "PROCESSING" } }
        }
        ran += 1
        // The probe exists for a resume (#1689): a document with this id may be there from an attempt whose
        // recording was lost. On a sale this request just inserted there is nothing to adopt, and on every step
        // after the first attempted one there cannot be either - a step only runs once the step before it has
        // recorded its document. So the read is skipped exactly where it can only come back empty.
        const probe = !created && ran === 1
        // The document id is derived from the sale and the step, so every attempt at this step asks for the same
        // id with nothing stored in between (#1549 review). A retry after a lost recording therefore adopts the
        // document that exists, and the document's primary key is what refuses a second one.
        const documentId = posSaleDocumentId(sale.id, step)
        let outcome: StepOutcome
        try {
          outcome = await ports[STEP_PORT[step]](sale, documentId, { probe })
        } catch {
          outcome = { ok: false, code: "TRANSIENT" }
        }
        if (outcome.ok) {
          let wrote: boolean
          try {
            wrote = await store.recordStep(orgId, sale.id, step, outcome.id, token)
          } catch {
            // The document is committed; only the write that remembers it failed. Record the id we already
            // know, and if even that fails, leave the sale retryable: the next attempt derives the same id,
            // adopts the document and records it. Nothing is reversed for a document that is already correct.
            const recorded = posSaleDocumentId(sale.id, step)
            try {
              wrote = await store.recordStep(orgId, sale.id, step, recorded, token)
            } catch {
              await store.release(orgId, sale.id, token)
              return {
                kind: "RETRYABLE",
                sale: { ...sale, status: "FAILED", failedStep: step, errorCode: "POS_SALE_STEP_RECORD_LOST" },
                step,
                code: "POS_SALE_STEP_RECORD_LOST",
              }
            }
            // A refused write means a cancel took the sale while this step was posting (#1624 review): the
            // document exists, but the sale is over and nothing else may be written or reversed for it.
            if (!wrote) return { kind: "CANCELLED", sale: { ...sale, status: "CANCELLED" } }
            sale = { ...sale, [STEP_FIELD[step]]: recorded }
            continue
          }
          if (!wrote) return { kind: "CANCELLED", sale: { ...sale, status: "CANCELLED" } }
          sale = { ...sale, [STEP_FIELD[step]]: outcome.id }
          continue
        }
        if (TRANSIENT_CODES.has(outcome.code)) {
          if (!(await store.markFailed(orgId, sale.id, step, outcome.code, token))) {
            return { kind: "CANCELLED", sale: { ...sale, status: "CANCELLED" } }
          }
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
          if (!(await store.markFailed(orgId, sale.id, step, compensation.code, token))) {
            return { kind: "CANCELLED", sale: { ...sale, status: "CANCELLED" } }
          }
          return { kind: "RETRYABLE", sale: { ...sale, status: "FAILED", failedStep: step, errorCode: compensation.code }, step, code: compensation.code }
        }
        if (!(await store.markCompensated(orgId, sale.id, outcome.code, token))) {
          return { kind: "CANCELLED", sale: { ...sale, status: "CANCELLED" } }
        }
        return {
          kind: "COMPENSATED",
          sale: { ...sale, status: "COMPENSATED", errorCode: outcome.code },
          code: outcome.code,
          ...(outcome.detail ? { detail: outcome.detail } : {}),
        }
      }
      if (!(await store.markCompleted(orgId, sale.id, token))) {
        // Every step posted, and the sale was cancelled while the last one ran: the row keeps CANCELLED, and the
        // cashier sees the cancellation rather than a completion that the row does not record.
        return { kind: "CANCELLED", sale: { ...sale, status: "CANCELLED" } }
      }
      return { kind: "COMPLETED", sale: { ...sale, status: "COMPLETED" } }
    },
  }
}
