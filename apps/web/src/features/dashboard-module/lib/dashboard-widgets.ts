import { z } from "@avuny/zod"

const minor = z.string().regex(/^-?\d+$/)
const count = z.number().int().nonnegative()

/** Chart values are exact strings. Numbers are made only for bar height, never for display. */
export const ChartDataSchema = z.object({
  currency: z.string().length(3),
  truncated: z.boolean().optional(),
  series: z.array(
    z.object({
      key: z.enum(["income", "expenses", "sales", "purchases"]),
      basis: z.enum(["ledger", "documents"]),
      points: z.array(z.object({ month: z.string(), value: minor })),
      otherCurrencyCount: count,
    })
  ),
})
export type ChartData = z.infer<typeof ChartDataSchema>

export const AGING_BUCKETS = [
  "CURRENT",
  "DAYS_1_30",
  "DAYS_31_60",
  "DAYS_61_90",
  "OVER_90",
] as const
export const AgingDataSchema = z.object({
  currency: z.string().length(3),
  asOf: z.string(),
  buckets: z.object({
    CURRENT: minor,
    DAYS_1_30: minor,
    DAYS_31_60: minor,
    DAYS_61_90: minor,
    OVER_90: minor,
  }),
  total: minor,
  overdue: minor,
  partyCount: count,
  otherCurrencies: z.array(z.string()),
  otherCurrencyRows: count,
})
export type AgingData = z.infer<typeof AgingDataSchema>

export const CashDataSchema = z.object({
  currency: z.string().length(3),
  asOf: z.string(),
  total: minor,
  accounts: z.array(
    z.object({
      key: z.string(),
      accountId: z.string(),
      code: z.string(),
      name: z.string(),
      balance: minor,
    })
  ),
})
export type CashData = z.infer<typeof CashDataSchema>

export const StockDataSchema = z.object({
  belowReorder: count,
  zeroOrNegative: count,
  lowest: z.array(
    z.object({
      itemId: z.string(),
      name: z.string(),
      sku: z.string().nullable().optional(),
      onHand: z.string(),
      reorderPoint: z.string().nullable().optional(),
    })
  ),
})
export type StockData = z.infer<typeof StockDataSchema>

export const AttentionDataSchema = z.object({
  rows: z.array(
    z.object({
      key: z.string(),
      count,
      amount: minor.optional(),
      currency: z.string().optional(),
    })
  ),
})
export type AttentionData = z.infer<typeof AttentionDataSchema>

export const ActivityDataSchema = z.object({
  rows: z.array(
    z.object({
      type: z.string(),
      id: z.string(),
      number: z.string(),
      date: z.string(),
      amount: minor.nullable(),
      currency: z.string().nullable(),
      counterparty: z.string().nullable(),
      postedAt: z.string(),
    })
  ),
})
export type ActivityData = z.infer<typeof ActivityDataSchema>

export const parseWith = <T>(schema: z.ZodType<T>, data: unknown): T | null => {
  const r = schema.safeParse(data)
  return r.success ? r.data : null
}

/** Share of `part` in `whole` in whole percent, exact BigInt math, for bar widths only. */
export function sharePercent(part: string, whole: string): number {
  const w = BigInt(whole)
  const p = BigInt(part)
  if (w <= 0n || p <= 0n) return 0
  const v = Number((p * 10000n) / w) / 100
  return Math.min(100, v)
}
