/**
 * Pure formatting helpers for the batches tab. No i18n and no API knowledge: the
 * caller passes the labels, so these stay testable without a translation provider.
 */
import type { ShelfLifeUnit } from "@avuny/contracts"

import type { BatchListItem } from "./types"

/**
 * Parses a calendar date (YYYY-MM-DD) as local midnight.
 *
 * `new Date("2026-03-01")` is UTC midnight, which renders as the previous day west
 * of UTC; a batch expiry is a calendar date, so it must not shift with the viewer's
 * timezone.
 */
export function parseBatchDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  return Number.isNaN(date.getTime()) ? null : date
}

/** A stored calendar date as the viewer's locale renders it, or the fallback when absent. */
export function formatBatchDate(
  value: string | null,
  language: string,
  fallback: string
): string {
  if (!value) return fallback
  const date = parseBatchDate(value)
  if (!date) return fallback
  return new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(date)
}

/** "24 Months", or the fallback when the batch carries no shelf life. */
export function formatShelfLife(
  batch: Pick<BatchListItem, "shelfLifeValue" | "shelfLifeUnit">,
  unitLabels: Record<ShelfLifeUnit, string>,
  fallback: string
): string {
  if (batch.shelfLifeValue == null || batch.shelfLifeUnit == null)
    return fallback
  return `${batch.shelfLifeValue} ${unitLabels[batch.shelfLifeUnit]}`
}
