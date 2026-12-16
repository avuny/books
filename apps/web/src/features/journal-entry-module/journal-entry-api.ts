/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here,
 * so if a hook name or response shape differs, this is the one place to fix.
 *
 * Read-only by design (#1151): journals keep posting while the accounting
 * module is off, and this screen only reads them back. No mutation hooks live
 * here, and the server gate keeps every mutating journal route refused while
 * the module is off.
 */
import { useMemo } from "react"
import { keepPreviousData } from "@tanstack/react-query"

import { useGetJournalEntry, useListJournalEntries } from "@/api"

import type {
  JournalEntryDto,
  JournalEntryListItemDto,
  JournalEntryScope,
} from "./types"

const NO_ENTRIES: JournalEntryListItemDto[] = []

/* ------------------------------ normalizers ------------------------------ */

type GeneratedLine = {
  id: string
  lineNo: number
  accountId: string
  accountCode: string
  accountName: string
  description?: string | null
  debit: string
  credit: string
}

type GeneratedListItem = {
  id: string
  orgId: string
  entryNumber: string
  date: string
  description?: string | null
  status: string
  currency: string
  sourceType?: string | null
  sourceId?: string | null
  sourceRef?: string | null
  reversalOfId?: string | null
  reversedById?: string | null
  totalDebit: string
  totalCredit: string
  createdBy?: string | null
  postedAt?: string | null
  postedBy?: string | null
  createdAt: string
  updatedAt: string
}

export function normalizeJournalEntryListItem(
  data: GeneratedListItem
): JournalEntryListItemDto {
  return {
    id: data.id,
    orgId: data.orgId,
    entryNumber: data.entryNumber,
    date: data.date,
    description: data.description ?? null,
    status: data.status as JournalEntryListItemDto["status"],
    currency: data.currency,
    sourceType: data.sourceType ?? null,
    sourceId: data.sourceId ?? null,
    sourceRef: data.sourceRef ?? null,
    reversalOfId: data.reversalOfId ?? null,
    reversedById: data.reversedById ?? null,
    totalDebit: data.totalDebit,
    totalCredit: data.totalCredit,
    createdBy: data.createdBy ?? null,
    postedAt: data.postedAt ?? null,
    postedBy: data.postedBy ?? null,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  }
}

export function normalizeJournalEntry(
  data: GeneratedListItem & { lines?: GeneratedLine[] }
): JournalEntryDto {
  return {
    ...normalizeJournalEntryListItem(data),
    lines: (data.lines ?? []).map((line) => ({
      id: line.id,
      lineNo: line.lineNo,
      accountId: line.accountId,
      accountCode: line.accountCode,
      accountName: line.accountName,
      description: line.description ?? null,
      debit: line.debit,
      credit: line.credit,
    })),
  }
}

/* --------------------------------- queries -------------------------------- */

export type JournalEntryListParams = {
  page: number
  pageSize: number
  scope: JournalEntryScope
  search: string
}

export function useJournalEntryList(
  orgId: string,
  { page, pageSize, scope, search }: JournalEntryListParams
) {
  const query = useListJournalEntries(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: search || undefined,
    },
    {
      query: {
        placeholderData: keepPreviousData,
      },
    }
  )

  const entries = useMemo(
    () =>
      query.data?.data?.items
        ? query.data.data.items.map(normalizeJournalEntryListItem)
        : NO_ENTRIES,
    [query.data]
  )

  return {
    entries,
    total: query.data?.data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useJournalEntry(orgId: string, entryId: string) {
  const query = useGetJournalEntry(orgId, entryId, {
    query: { enabled: entryId.length > 0 },
  })
  const data = query.data?.data
  const entry = useMemo<JournalEntryDto | null>(
    () => (data ? normalizeJournalEntry(data) : null),
    [data]
  )
  return {
    entry,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
