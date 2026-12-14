import { getTaxService } from "./deps.js"
import type { TaxPort } from "./tax-port.js"

/** Adapts the tax module's calculation port and snapshot writer to what the sales documents need. */
export const taxPortAdapter = (documentType: "SALES_ORDER" | "SALES_INVOICE" | "PURCHASE_ORDER" | "VENDOR_BILL"): TaxPort => ({
  async calculate(orgId, request, tx) {
    const r = await getTaxService().calculate(orgId, request, tx)
    if (!r.success) return { ok: false, error: String((r as any).error) }
    const { output, snapshot } = r.data
    return {
      ok: true,
      lines: output.lines.map((l) => ({
        lineId: l.lineId,
        netMinor: l.netMinor,
        taxMinor: l.taxMinor,
        grossMinor: l.grossMinor,
        withheldMinor: l.withheldMinor,
        rateVersionId: snapshot.find((x) => x.lineId === l.lineId)?.rateVersionId ?? null,
      })),
      snapshot: snapshot as unknown as Record<string, unknown>[],
    }
  },
  async writeSnapshot(orgId, documentId, rows, tx) {
    const r = await getTaxService().writeSnapshot(orgId, documentType, documentId, rows as any, tx)
    return r.success ? { ok: true } : { ok: false, error: String((r as any).error) }
  },
})

