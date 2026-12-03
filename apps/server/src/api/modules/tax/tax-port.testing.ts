type FakeCode = { behavior: "ADDED" | "INCLUDED" | "WITHHELD"; bps: number; rateVersionId?: string; recoverable?: boolean }

/** A tax port over a small table of codes. Records every snapshot write. Test fixtures only, never statutory data. */
export class FakeTax {
  codes = new Map<string, FakeCode>()
  calls: any[] = []
  written: { documentId: string; rows: readonly Record<string, unknown>[] }[] = []
  failWith: string | null = null

  async calculate(_orgId: string, request: { taxDate: string; direction?: string; lines: readonly { lineId: string; amountMinor: bigint; taxCodeId: string }[] }) {
    this.calls.push(request)
    if (this.failWith) return { ok: false as const, error: this.failWith }
    const lines = []
    const snapshot: Record<string, unknown>[] = []
    for (const l of request.lines) {
      const c = this.codes.get(l.taxCodeId)
      if (!c) return { ok: false as const, error: "TAX_CODE_NOT_FOUND" }
      const bps = BigInt(c.bps)
      const a = l.amountMinor
      let net = a, tax = 0n, gross = a, withheld = 0n
      if (c.behavior === "ADDED") { tax = (a * bps) / 10000n; gross = a + tax }
      if (c.behavior === "INCLUDED") { net = (a * 10000n) / (10000n + bps); tax = a - net }
      if (c.behavior === "WITHHELD") withheld = (a * bps) / 10000n
      const rateVersionId = c.rateVersionId ?? `rate-${request.taxDate}`
      lines.push({ lineId: l.lineId, netMinor: net, taxMinor: tax, grossMinor: gross, withheldMinor: withheld, rateVersionId })
      snapshot.push({ lineId: l.lineId, position: 0, taxCodeId: l.taxCodeId, rateVersionId, rateBps: c.bps, behavior: c.behavior, baseMinor: a, taxMinor: c.behavior === "WITHHELD" ? withheld : tax, recoverable: c.recoverable ?? true, taxDate: request.taxDate })
    }
    return { ok: true as const, lines, snapshot }
  }

  async writeSnapshot(_orgId: string, documentId: string, rows: readonly Record<string, unknown>[]) {
    if (this.written.some((w) => w.documentId === documentId)) return { ok: false as const, error: "TAX_LINE_SNAPSHOT_EXISTS" }
    this.written.push({ documentId, rows })
    return { ok: true as const }
  }
}
