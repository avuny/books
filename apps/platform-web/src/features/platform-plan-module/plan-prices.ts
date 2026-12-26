import type { PlatformPlanPriceInput } from "@avuny/contracts/platform-admin"

/**
 * Prices on a plan draft (#2095). The API takes a list keyed by currency and interval, so the
 * editor works on a map and sends the difference the way the entitlement matrix does: rows that
 * changed are set, rows that disappeared are removed by key.
 *
 * Amounts are minor units, two decimals, which is what `setDraftPrices` stores and what the
 * pricing page divides by 100. A currency with no minor unit is not modelled here; when one is
 * needed the contract grows a minor-unit field rather than this file guessing.
 */
export type PriceRow = PlatformPlanPriceInput
export type PriceMap = Record<string, PriceRow>

export const PRICE_INTERVALS = ["monthly", "yearly"] as const
export type PriceInterval = (typeof PRICE_INTERVALS)[number]

export const priceKey = (price: {
  currency: string
  interval: string
}): string => `${price.currency.toUpperCase()}:${price.interval}`

/** Turns the API list into a lookup the editor can compare against. */
export function toPriceMap(
  prices: readonly PriceRow[] | null | undefined
): PriceMap {
  return Object.fromEntries(
    (prices ?? []).map((p) => [
      priceKey(p),
      { ...p, currency: p.currency.toUpperCase() },
    ])
  )
}

export type PriceChange = {
  setPrices: PriceRow[]
  removePrices: { currency: string; interval: PriceInterval }[]
}

/** What to send to turn `saved` into `edited`: changed or new rows set, dropped rows removed. */
export function diffPrices(saved: PriceMap, edited: PriceMap): PriceChange {
  const setPrices = Object.entries(edited)
    .filter(([key, row]) => {
      const before = saved[key]
      return (
        !before ||
        before.amountMinor !== row.amountMinor ||
        before.currency !== row.currency ||
        before.interval !== row.interval
      )
    })
    .map(([, row]) => row)
  const removePrices = Object.keys(saved)
    .filter((key) => !(key in edited))
    .map((key) => {
      const row = saved[key]!
      return { currency: row.currency, interval: row.interval }
    })
  return { setPrices, removePrices }
}

export const hasPriceChanges = (change: PriceChange): boolean =>
  change.setPrices.length > 0 || change.removePrices.length > 0

/** Adds or replaces a row. An empty currency or amount drops the row, the way an empty entry does. */
export function withPrice(
  map: PriceMap,
  key: string,
  row: PriceRow | null
): PriceMap {
  const next = { ...map }
  if (row === null) delete next[key]
  else next[key] = { ...row, currency: row.currency.toUpperCase() }
  return next
}

/**
 * `"29.00"` -> 2900. Returns null for anything that is not a non-negative amount with at most two
 * decimals, so a typo cannot silently become a price. Trailing zeros are optional: `"29"` is 2900.
 *
 * A comma is only read as a thousands separator and only in the grouped shape (`1,299.99`). A bare
 * `29,00` is rejected rather than guessed: read as a decimal comma it is 29.00, read as thousands it
 * is 2900.00, and a wrong guess here is a wrong price.
 */
export function parseAmountMinor(input: string): number | null {
  const trimmed = input.trim()
  const grouped = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(trimmed)
  const plain = /^\d+(\.\d{1,2})?$/.test(trimmed)
  if (!grouped && !plain) return null
  const normalised = trimmed.replace(/,/g, "")
  const [whole, fraction = ""] = normalised.split(".")
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"))
  return Number.isSafeInteger(minor) ? minor : null
}

/** 2900 -> `"29.00"`, for the input's value. */
export function formatAmountMinor(amountMinor: number): string {
  return (amountMinor / 100).toFixed(2)
}
