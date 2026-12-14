import { DashboardErrorCode, type AccountMappingKey } from "@avuny/contracts"
import { fail, ok } from "@avuny/utils"
import { changeBp, type Period } from "./dashboard.range.js"
import type { WidgetContext, WidgetHandler } from "./dashboard.service.js"

/** What the money widgets need from the accounting module. They reuse its reports, never recompute. */
export interface DashboardAccounting {
  profitAndLoss(
    orgId: string,
    period: Period
  ): Promise<{
    netRevenue: string
    totalCostOfGoodsSold: string
    totalOperatingExpenses: string
    netProfit: string
  } | null>
  /** Debit minus credit per account at the end of `asOf`. Accounts without a balance are absent. */
  balancesAsOf(orgId: string, asOf: string): Promise<Map<string, bigint> | null>
  /** The account mapped to each key. Keys without a mapping are absent. */
  mappings(
    orgId: string,
    keys: readonly AccountMappingKey[]
  ): Promise<
    Map<string, { accountId: string; code: string; name: string }>
  >
}

const notAvailable = () =>
  fail({
    error: DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND,
    msg: "Dashboard widget not found",
  })

/** current, previous (null when compare is off) and the change in basis points (null for a zero base). */
const compared = (current: bigint, previous: bigint | null) => ({
  value: current.toString(),
  previous: previous === null ? null : previous.toString(),
  changeBp: previous === null ? null : changeBp(current, previous),
})

type Pl = NonNullable<Awaited<ReturnType<DashboardAccounting["profitAndLoss"]>>>

const big = (s: string) => BigInt(s)
const expensesOf = (p: Pl) =>
  big(p.totalCostOfGoodsSold) + big(p.totalOperatingExpenses)

export function createMoneyHandlers(accounting: DashboardAccounting) {
  const pair = async (ctx: WidgetContext) => {
    const [cur, prev] = await Promise.all([
      accounting.profitAndLoss(ctx.orgId, ctx.period),
      ctx.previous
        ? accounting.profitAndLoss(ctx.orgId, ctx.previous)
        : Promise.resolve(null),
    ])
    return { cur, prev }
  }
  const head = (ctx: WidgetContext) => ({
    currency: ctx.currency,
    from: ctx.period.from,
    to: ctx.period.to,
  })

  const income: WidgetHandler = async (ctx) => {
    const { cur, prev } = await pair(ctx)
    if (!cur) return notAvailable()
    return ok({
      data: {
        ...head(ctx),
        ...compared(big(cur.netRevenue), prev ? big(prev.netRevenue) : null),
      },
    })
  }

  const expenses: WidgetHandler = async (ctx) => {
    const { cur, prev } = await pair(ctx)
    if (!cur) return notAvailable()
    return ok({
      data: {
        ...head(ctx),
        ...compared(expensesOf(cur), prev ? expensesOf(prev) : null),
      },
    })
  }

  const netProfit: WidgetHandler = async (ctx) => {
    const { cur, prev } = await pair(ctx)
    if (!cur) return notAvailable()
    const margin = (p: Pl) =>
      big(p.netRevenue) === 0n
        ? null
        : ((big(p.netProfit) * 10000n) / big(p.netRevenue)).toString()
    return ok({
      data: {
        ...head(ctx),
        ...compared(big(cur.netProfit), prev ? big(prev.netProfit) : null),
        /** Net profit over income in basis points. Null when income is 0. */
        marginBp: margin(cur),
        previousMarginBp: prev ? margin(prev) : null,
      },
    })
  }

  /** Balance of the mapped accounts at a date. Null when any key has no mapping or no ledger data. */
  const mappedBalance = async (
    ctx: WidgetContext,
    keys: readonly AccountMappingKey[]
  ) => {
    const maps = await accounting.mappings(ctx.orgId, keys)
    if (keys.some((k) => !maps.has(k))) return null
    const at = async (asOf: string) => {
      const balances = await accounting.balancesAsOf(ctx.orgId, asOf)
      if (!balances) return null
      return keys.map((k) => {
        const account = maps.get(k)!
        return { key: k, ...account, balance: balances.get(account.accountId) ?? 0n }
      })
    }
    const [cur, prev] = await Promise.all([
      at(ctx.period.to),
      ctx.previous ? at(ctx.previous.to) : Promise.resolve(null),
    ])
    return cur ? { cur, prev } : null
  }
  const total = (rows: { balance: bigint }[]) =>
    rows.reduce((a, r) => a + r.balance, 0n)

  const asOfHead = (ctx: WidgetContext) => ({
    currency: ctx.currency,
    asOf: ctx.period.to,
  })

  const cashOnHand: WidgetHandler = async (ctx) => {
    const r = await mappedBalance(ctx, ["CASH", "BANK"])
    if (!r) return notAvailable()
    return ok({
      data: {
        ...asOfHead(ctx),
        ...compared(total(r.cur), r.prev ? total(r.prev) : null),
      },
    })
  }

  const cashBreakdown: WidgetHandler = async (ctx) => {
    const r = await mappedBalance(ctx, ["CASH", "BANK"])
    if (!r) return notAvailable()
    return ok({
      data: {
        ...asOfHead(ctx),
        total: total(r.cur).toString(),
        accounts: r.cur.map((a) => ({
          key: a.key,
          accountId: a.accountId,
          code: a.code,
          name: a.name,
          balance: a.balance.toString(),
        })),
      },
    })
  }

  const stockValue: WidgetHandler = async (ctx) => {
    const r = await mappedBalance(ctx, ["INVENTORY_ASSET"])
    if (!r) return notAvailable()
    return ok({
      data: {
        ...asOfHead(ctx),
        ...compared(total(r.cur), r.prev ? total(r.prev) : null),
      },
    })
  }

  return {
    income,
    expenses,
    net_profit: netProfit,
    cash_on_hand: cashOnHand,
    cash_breakdown: cashBreakdown,
    stock_value: stockValue,
  } satisfies Record<string, WidgetHandler>
}
