import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import { useTaxCalculate, useTaxCodes } from "./tax-api"
import { useTaxLabels } from "./labels"
import type { TaxCalculation } from "./types"

type Line = { lineId: string; amountMinor: string; taxCodeId: string }

const DIRECTIONS = ["SALES", "PURCHASES"] as const
let nextId = 1

export function TaxCalculateTab({ orgId }: { orgId: string }) {
  const { t } = useTranslation("tax")
  const labels = useTaxLabels()
  const { codes } = useTaxCodes(orgId)
  const calculate = useTaxCalculate()
  const [direction, setDirection] = useState<string>("SALES")
  const [taxDate, setTaxDate] = useState("")
  const [lines, setLines] = useState<Line[]>([
    { lineId: "L1", amountMinor: "", taxCodeId: "" },
  ])
  const [result, setResult] = useState<TaxCalculation | null>(null)
  const [error, setError] = useState<string | null>(null)

  const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"

  const run = async () => {
    setError(null)
    setResult(null)
    const prepared = lines.filter(
      (l) => l.amountMinor.trim() !== "" && l.taxCodeId
    )
    if (prepared.length === 0 || !taxDate)
      return setError(t("calculate.invalid"))
    if (prepared.some((l) => !/^-?\d+$/.test(l.amountMinor.trim()))) {
      return setError(t("calculate.invalidAmount"))
    }
    try {
      const res = await calculate.mutateAsync({
        orgId,
        data: {
          direction: direction as (typeof DIRECTIONS)[number],
          taxDate,
          lines: prepared.map((l) => ({
            lineId: l.lineId,
            amountMinor: l.amountMinor.trim(),
            taxCodeId: l.taxCodeId,
          })),
        },
      })
      setResult(res.data)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const updateLine = (i: number, patch: Partial<Line>) =>
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  return (
    <div className="flex flex-col gap-4" data-testid="tax-calculate-tab">
      <h2 className="text-lg font-semibold text-foreground">
        {t("calculate.title")}
      </h2>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex flex-col gap-2 rounded-md border p-3">
        <div className="flex flex-wrap items-end gap-2">
          <select
            className={selectCls}
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            aria-label={t("rules.direction")}
          >
            {DIRECTIONS.map((d) => (
              <option key={d} value={d}>
                {labels.directions[d]}
              </option>
            ))}
          </select>
          <Input
            className="w-40"
            type="date"
            value={taxDate}
            onChange={(e) => setTaxDate(e.target.value)}
            aria-label={t("rules.effectiveFrom")}
          />
        </div>
        {lines.map((line, i) => (
          <div key={line.lineId} className="flex flex-wrap items-end gap-2">
            <Input
              className="w-44"
              value={line.amountMinor}
              inputMode="numeric"
              onChange={(e) => updateLine(i, { amountMinor: e.target.value })}
              placeholder={t("calculate.amount")}
              aria-label={t("calculate.amount")}
            />
            <select
              className={selectCls}
              value={line.taxCodeId}
              onChange={(e) => updateLine(i, { taxCodeId: e.target.value })}
              aria-label={t("calculate.taxCode")}
            >
              <option value="">-</option>
              {codes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            {lines.length > 1 ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setLines(lines.filter((_, j) => j !== i))}
              >
                {t("common.delete")}
              </Button>
            ) : null}
          </div>
        ))}
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setLines([
                ...lines,
                { lineId: `L${++nextId}`, amountMinor: "", taxCodeId: "" },
              ])
            }
          >
            {t("calculate.addLine")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={run}
            disabled={calculate.isPending}
            data-testid="tax-calculate-run"
          >
            {t("calculate.run")}
          </Button>
        </div>
      </div>

      {result ? (
        <div
          className="flex flex-col gap-2 rounded-md border p-3"
          data-testid="tax-calculate-result"
        >
          <h3 className="text-sm font-medium">{t("calculate.result")}</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <dt className="text-muted-foreground">{t("calculate.subtotal")}</dt>
            <dd className="font-mono">{result.totals.netMinor}</dd>
            <dt className="text-muted-foreground">{t("calculate.taxTotal")}</dt>
            <dd className="font-mono">{result.totals.taxMinor}</dd>
            <dt className="text-muted-foreground">{t("calculate.withheld")}</dt>
            <dd className="font-mono">{result.totals.withheldMinor}</dd>
            <dt className="text-muted-foreground">{t("calculate.total")}</dt>
            <dd className="font-mono">{result.totals.grossMinor}</dd>
          </dl>
          {result.byCode.length > 0 ? (
            <ul className="text-sm">
              {result.byCode.map((b) => (
                <li key={b.taxCodeId} className="flex gap-3">
                  <span className="font-mono">
                    {codes.find((c) => c.id === b.taxCodeId)?.code ??
                      b.taxCodeId.slice(0, 8)}
                  </span>
                  <span className="text-muted-foreground">
                    {labels.behaviors[b.behavior]}
                  </span>
                  <span className="font-mono">{b.taxMinor}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
