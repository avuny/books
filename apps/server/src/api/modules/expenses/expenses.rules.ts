/**
 * Pure expenses rules (HR 07, #470). No repository, no clock, no I/O:
 * the service resolves the inputs (org time zone, categories) and this
 * file only does the arithmetic, so it is unit-testable without a
 * repository (leave.rules.ts precedent).
 *
 * Money is INTEGER MINOR UNITS everywhere in this module (contracts:
 * 1–15 digit strings, never floats, never a foreign currency; H2).
 * The DB stores money as bigint in number mode; the mapper converts
 * (number <-> string) exactly — no rounding, no `Number()` on the
 * wire. Every sum here is a BigInt sum of digit strings, so it is
 * exact at any size the contracts allow (15 digits < 2^53).
 */

/** Digit strings -> their exact sum, as a digit string ("100" + "250" -> "350"). */
export function sumAmountsMinor(amounts: readonly string[]): string {
  let total = 0n
  for (const amount of amounts) total += BigInt(amount)
  return total.toString()
}

/**
 * A contracts minor-unit string -> the DB bigint (number mode). The
 * 15-digit contracts cap keeps every value below 2^53, so the
 * conversion is exact; the guard documents the invariant instead of
 * trusting it silently.
 */
export function minorToNumber(value: string): number {
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new RangeError(`Amount is not a safe non-negative integer: ${value}`)
  }
  return n
}

/** An advance's remaining balance: amount minus what is already settled. */
export function advanceBalanceMinor(
  amountMinor: string,
  settledAmountMinor: string
): string {
  return (BigInt(amountMinor) - BigInt(settledAmountMinor)).toString()
}

/** A loan's outstanding balance: principal minus the PAID installments. */
export function loanOutstandingMinor(
  principalMinor: string,
  paidInstallmentAmounts: readonly string[]
): string {
  return (
    BigInt(principalMinor) - BigInt(sumAmountsMinor(paidInstallmentAmounts))
  ).toString()
}

/**
 * R2 — a category's approval threshold is data, never a gate: an
 * amount above the threshold needs extra approval (the extra-approval
 * chain is rules-engine #468 work — D-EXP-6), so this rule only
 * reports the exceedance. A null threshold means no threshold.
 */
export function exceedsApprovalThreshold(
  amountMinor: string,
  thresholdMinor: string | null
): boolean {
  if (thresholdMinor === null) return false
  return BigInt(amountMinor) > BigInt(thresholdMinor)
}

/**
 * "2026-01-31" + 1 month -> "2026-02-28": the day clamps to the last
 * day of the target month, so a schedule starting on the 31st never
 * skips a month. Installments are monthly (the payroll-run cadence);
 * no frequency field exists in v1.
 */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number)
  const target = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1 + months, 1))
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate()
  const clampedDay = Math.min(day ?? 1, lastDay)
  return new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), clampedDay)
  )
    .toISOString()
    .slice(0, 10)
}

/**
 * R3 — the installment schedule for an approved loan: equal
 * installments, half-up rounding on the final minor unit, the last
 * installment taking the remainder. The equal amount is
 * round-half-up(principal / count); the last is principal minus the
 * rest, so the schedule always sums to the principal exactly.
 *
 * Examples: 100 over 3 -> 33, 33, 34. 101 over 3 -> 34, 34, 33.
 * 1000 over 3 -> 333, 333, 334. Due dates step monthly from
 * `firstDueDate` (addMonths, month-end clamped).
 *
 * Throws when the schedule cannot be built: a principal smaller than
 * the installment count would need a zero-amount installment, which
 * the DB check (`amount_minor > 0`) refuses. The service guards this
 * with HR_LOAN_INVALID_INSTALLMENTS before calling.
 */
export function buildInstallmentSchedule(
  principalMinor: string,
  installmentCount: number,
  firstDueDate: string
): Array<{ sequence: number; dueDate: string; amountMinor: string }> {
  const principal = BigInt(principalMinor)
  const count = BigInt(installmentCount)
  if (installmentCount < 1) {
    throw new RangeError(
      `Installment count must be at least 1, got ${installmentCount}`
    )
  }
  if (principal < count) {
    throw new RangeError(
      `Principal ${principalMinor} cannot fund ${installmentCount} installments of at least one minor unit`
    )
  }
  // Half-up rounding of principal / count, in integers:
  // round_half_up(P / N) = floor((2P + N) / 2N).
  const base = (2n * principal + count) / (2n * count)
  const schedule: Array<{
    sequence: number
    dueDate: string
    amountMinor: string
  }> = []
  for (let sequence = 1; sequence <= installmentCount; sequence += 1) {
    const isLast = sequence === installmentCount
    const amount = isLast
      ? principal - base * (count - 1n)
      : base
    schedule.push({
      sequence,
      dueDate: addMonths(firstDueDate, sequence - 1),
      amountMinor: amount.toString(),
    })
  }
  return schedule
}

/**
 * Today in the organization time zone (H3/A6), as YYYY-MM-DD — the
 * posting date for every expenses journal event. An invalid time zone
 * falls back to UTC rather than failing the posting.
 */
export function todayInTimezone(timezone: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone ?? "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const expensesRules = {
  sumAmountsMinor,
  minorToNumber,
  advanceBalanceMinor,
  loanOutstandingMinor,
  exceedsApprovalThreshold,
  addMonths,
  buildInstallmentSchedule,
  todayInTimezone,
}

export type ExpensesRules = typeof expensesRules
