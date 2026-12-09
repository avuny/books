import type { Tx } from "@avuny/db"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createTaxRepository } from "./tax.repository.js"
import { createTaxService, type TaxService } from "./tax.service.js"
import type { TaxDocumentType, TaxRepository } from "./tax.types.js"

let _repo: TaxRepository | undefined
let _service: TaxService | undefined

export function getTaxRepository(): TaxRepository {
  return (_repo ??= createTaxRepository({ db }))
}

export function getTaxService(): TaxService {
  return (_service ??= createTaxService({
    repository: getTaxRepository(),
    transaction: (fn) => db.transaction(fn),
    authorize: (actorId, orgId, action) => permissionChecker.check({ userId: actorId }, action, { resourceId: orgId, orgId }),
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const taxService = new Proxy({} as TaxService, {
  get(_target, prop) {
    return (getTaxService() as any)[prop]
  },
})

/** What a credit document needs from the tax module: write the credited share of the original snapshot (T9). */
export interface TaxReversalPort {
  reverse(
    orgId: string,
    input: {
      originalId: string
      creditId: string
      taxDate: string
      originalNetMinor: bigint
      creditNetMinor: bigint
      creditTaxMinor: bigint
    },
    tx: Tx
  ): Promise<{ ok: true; written: number; withheldMinor: bigint } | { ok: false; error: string }>
}

export const taxReversalAdapter = (originalType: TaxDocumentType, creditType: TaxDocumentType): TaxReversalPort => ({
  async reverse(orgId, input, tx) {
    const r = await getTaxService().reverseSnapshot(orgId, { ...input, originalType, creditType }, tx)
    return r.success ? { ok: true, written: r.data.written, withheldMinor: r.data.withheldMinor } : { ok: false, error: String((r as any).error) }
  },
})

/** Per line credit port for documents priced line by line (supplier credit notes). */
export interface TaxLineReversalPort {
  preview(
    orgId: string,
    shares: readonly { key: string; originalId: string; lineId: string; originalNetMinor: bigint; creditNetMinor: bigint; priorCreditNetMinor?: bigint; priorCreditedTaxMinor?: bigint }[],
    tx?: Tx
  ): Promise<
    | {
        ok: true
        lines: Map<string, { recoverableMinor: bigint; nonRecoverableMinor: bigint; withheldMinor: bigint }>
        rows: readonly Record<string, unknown>[]
      }
    | { ok: false; error: string }
  >
  write(orgId: string, input: { creditId: string; taxDate: string; rows: readonly Record<string, unknown>[] }, tx: Tx): Promise<{ ok: true; written: number } | { ok: false; error: string }>
}

export const taxLineReversalAdapter = (originalType: TaxDocumentType, creditType: TaxDocumentType): TaxLineReversalPort => ({
  async preview(orgId, shares, tx) {
    const r = await getTaxService().previewLineReversal(orgId, { originalType, shares }, tx)
    return r.success ? { ok: true, lines: r.data.lines, rows: r.data.rows } : { ok: false, error: String((r as any).error) }
  },
  async write(orgId, input, tx) {
    const r = await getTaxService().writeReversalRows(orgId, { creditType, ...input, rows: input.rows as any }, tx)
    return r.success ? { ok: true, written: r.data.written } : { ok: false, error: String((r as any).error) }
  },
})
