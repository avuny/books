import type { Tx } from "@avuny/db"

/** What a document module needs from the tax module: price lines and write the immutable snapshot. */
export interface TaxPort {
  calculate(
    orgId: string,
    request: { taxDate: string; direction: "SALES" | "PURCHASES"; lines: readonly { lineId: string; amountMinor: bigint; taxCodeId: string }[] },
    tx?: Tx
  ): Promise<
    | {
        ok: true
        lines: { lineId: string; netMinor: bigint; taxMinor: bigint; grossMinor: bigint; withheldMinor: bigint; rateVersionId: string | null }[]
        /** Snapshot rows as the tax module writes them. Purchasing reads `recoverable` and `behavior` to split the posting. */
        snapshot: readonly Record<string, unknown>[]
      }
    | { ok: false; error: string }
  >
  writeSnapshot(orgId: string, documentId: string, rows: readonly Record<string, unknown>[], tx: Tx): Promise<{ ok: true } | { ok: false; error: string }>
}
