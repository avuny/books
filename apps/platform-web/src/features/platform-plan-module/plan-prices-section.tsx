import { useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import {
  PRICE_INTERVALS,
  formatAmountMinor,
  parseAmountMinor,
  priceKey,
  withPrice,
  type PriceInterval,
  type PriceMap,
  type PriceRow,
} from "./plan-prices"

export type PlanPricesCopy = {
  title: string
  help: string
  empty: string
  currency: string
  interval: string
  amount: string
  amountHelp: string
  add: string
  remove: string
  invalidAmount: string
  duplicate: string
  monthly: string
  yearly: string
}

type PlanPricesProps = {
  value: PriceMap
  onChange: (next: PriceMap) => void
  disabled?: boolean
  copy: PlanPricesCopy
}

const EMPTY_ROW: PriceRow = {
  currency: "",
  interval: "monthly",
  amountMinor: 0,
}

/**
 * Prices on the plan draft (#2095): one row per currency and interval, sent with the draft so a
 * price and an entitlement change publish together. The amount is typed in major units and stored
 * in minor ones - the pricing page divides by 100, and this screen has to agree with it.
 *
 * A row is keyed by currency and interval, so changing either re-keys it: the old key disappears
 * and the new one is set, which is exactly what `setPrices` / `removePrices` mean.
 */
export function PlanPrices({
  value,
  onChange,
  disabled,
  copy,
}: PlanPricesProps) {
  const [draftRow, setDraftRow] = useState<PriceRow>(EMPTY_ROW)
  const [amountText, setAmountText] = useState("")
  const [problem, setProblem] = useState<string | null>(null)

  const rows = Object.values(value).sort(
    (a, b) =>
      a.currency.localeCompare(b.currency) ||
      a.interval.localeCompare(b.interval)
  )

  const addRow = () => {
    const currency = draftRow.currency.trim().toUpperCase()
    if (currency.length !== 3) {
      setProblem(copy.currency)
      return
    }
    const amountMinor = parseAmountMinor(amountText)
    if (amountMinor === null) {
      setProblem(copy.invalidAmount)
      return
    }
    const key = priceKey({ currency, interval: draftRow.interval })
    if (key in value) {
      setProblem(copy.duplicate)
      return
    }
    setProblem(null)
    onChange(
      withPrice(value, key, {
        currency,
        interval: draftRow.interval,
        amountMinor,
      })
    )
    setDraftRow({ ...EMPTY_ROW, interval: draftRow.interval })
    setAmountText("")
  }

  const editAmount = (row: PriceRow, text: string) => {
    const amountMinor = parseAmountMinor(text)
    // Keep the typed text in the input while it is still incomplete: an empty or half-typed
    // amount is not a price yet, and rewriting it under the cursor loses the keystroke.
    if (amountMinor === null) return
    onChange(withPrice(value, priceKey(row), { ...row, amountMinor }))
  }

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium text-foreground">{copy.title}</h2>
      <p className="text-xs text-muted-foreground">{copy.help}</p>

      <div className="divide-y divide-border rounded-md border border-border">
        {rows.length === 0 && (
          <p className="px-3 py-2 text-sm text-muted-foreground">
            {copy.empty}
          </p>
        )}
        {rows.map((row) => (
          <div
            key={priceKey(row)}
            className="flex flex-wrap items-end gap-2 px-3 py-2"
          >
            <div className="space-y-1">
              <label className="block text-xs text-muted-foreground">
                {copy.currency}
              </label>
              <Input
                className="w-20 font-mono uppercase"
                maxLength={3}
                value={row.currency}
                disabled={disabled}
                onChange={(e) => {
                  const currency = e.target.value.toUpperCase()
                  if (currency.length !== 3) return
                  const next = withPrice(value, priceKey(row), null)
                  onChange(
                    withPrice(
                      next,
                      priceKey({ currency, interval: row.interval }),
                      { ...row, currency }
                    )
                  )
                }}
                aria-label={`${copy.currency} ${row.currency}`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-muted-foreground">
                {copy.interval}
              </label>
              <NativeSelect
                value={row.interval}
                disabled={disabled}
                onChange={(e) => {
                  const interval = e.target.value as PriceInterval
                  const next = withPrice(value, priceKey(row), null)
                  onChange(
                    withPrice(
                      next,
                      priceKey({ currency: row.currency, interval }),
                      { ...row, interval }
                    )
                  )
                }}
                aria-label={`${copy.interval} ${priceKey(row)}`}
              >
                {PRICE_INTERVALS.map((interval) => (
                  <NativeSelectOption key={interval} value={interval}>
                    {interval === "monthly" ? copy.monthly : copy.yearly}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-muted-foreground">
                {copy.amount}
              </label>
              <Input
                className="w-28"
                inputMode="decimal"
                defaultValue={formatAmountMinor(row.amountMinor)}
                disabled={disabled}
                onChange={(e) => editAmount(row, e.target.value)}
                aria-label={`${copy.amount} ${priceKey(row)}`}
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onChange(withPrice(value, priceKey(row), null))}
            >
              {copy.remove}
            </Button>
          </div>
        ))}

        <div className="flex flex-wrap items-end gap-2 px-3 py-2">
          <div className="space-y-1">
            <label className="block text-xs text-muted-foreground">
              {copy.currency}
            </label>
            <Input
              className="w-20 font-mono uppercase"
              maxLength={3}
              placeholder="EGP"
              value={draftRow.currency}
              disabled={disabled}
              onChange={(e) =>
                setDraftRow({
                  ...draftRow,
                  currency: e.target.value.toUpperCase(),
                })
              }
              aria-label={copy.currency}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs text-muted-foreground">
              {copy.interval}
            </label>
            <NativeSelect
              value={draftRow.interval}
              disabled={disabled}
              onChange={(e) =>
                setDraftRow({
                  ...draftRow,
                  interval: e.target.value as PriceInterval,
                })
              }
              aria-label={copy.interval}
            >
              {PRICE_INTERVALS.map((interval) => (
                <NativeSelectOption key={interval} value={interval}>
                  {interval === "monthly" ? copy.monthly : copy.yearly}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <label className="block text-xs text-muted-foreground">
              {copy.amount}
            </label>
            <Input
              className="w-28"
              inputMode="decimal"
              placeholder="29.00"
              value={amountText}
              disabled={disabled}
              onChange={(e) => setAmountText(e.target.value)}
              aria-label={copy.amount}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={addRow}
          >
            {copy.add}
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{copy.amountHelp}</p>
      {problem && <p className="text-xs text-destructive">{problem}</p>}
    </div>
  )
}
