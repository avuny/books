/**
 * The only file in this module that knows the shape of the generated API client
 * (@/api). Everything else consumes the normalized rows returned here.
 */
import { keepPreviousData } from "@tanstack/react-query"

import { useCreateBatch, useListBatches } from "@/api"

import { useResourceAbilities } from "../lib/permissions/use-resource-abilities"
import type { BatchListItem, BatchListStatus, CreateBatchInput } from "./types"

const NO_BATCHES: BatchListItem[] = []

export type BatchListParams = {
  /** 1-based. */
  page: number
  pageSize: number
  status: BatchListStatus
  search: string
}

type BatchDtoLike = {
  id: string
  itemId: string
  batchNumber: string
  manufacturedOn?: string | null
  expiresOn?: string | null
  shelfLifeValue?: number | null
  shelfLifeUnit?: string | null
  status: string
  notes?: string | null
}

/** The DTO is the row: only the optional fields need defaulting. */
export function normalizeBatch(batch: BatchDtoLike): BatchListItem {
  return {
    id: batch.id,
    itemId: batch.itemId,
    batchNumber: batch.batchNumber,
    manufacturedOn: batch.manufacturedOn ?? null,
    expiresOn: batch.expiresOn ?? null,
    shelfLifeValue: batch.shelfLifeValue ?? null,
    shelfLifeUnit: (batch.shelfLifeUnit ??
      null) as BatchListItem["shelfLifeUnit"],
    status: batch.status as BatchListItem["status"],
    notes: batch.notes ?? null,
  }
}

/**
 * One item's batches. The list route requires the item (#1614): there is no
 * cross-item batch endpoint, which is why this lives on the item page rather
 * than on a top-level screen.
 */
export function useBatchList(
  orgId: string,
  itemId: string,
  { page, pageSize, status, search }: BatchListParams
) {
  const query = useListBatches(
    orgId,
    {
      itemId,
      page,
      pageSize,
      status: status === "all" ? undefined : status,
      search: search || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const data = query.data?.data

  return {
    batches: data?.items ? data.items.map(normalizeBatch) : NO_BATCHES,
    total: data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useBatchAbilities(orgId: string) {
  return useResourceAbilities(orgId, "batch")
}

/**
 * Find-or-create: the route answers 201 with the existing batch when the same
 * number is already recorded, and 409 when that number is stored with different
 * details, so a double submit cannot produce two rows for one lot.
 */
export function useCreateBatchMutation(orgId: string, itemId: string) {
  const mutation = useCreateBatch()

  return {
    isPending: mutation.isPending,
    mutateAsync: async (input: CreateBatchInput) =>
      mutation.mutateAsync({
        orgId,
        data: {
          itemId: input.itemId || itemId,
          number: input.number,
          manufacturedOn: input.manufacturedOn,
          expiresOn: input.expiresOn,
          notes: input.notes,
          shelfLifeValue: input.shelfLifeValue,
          shelfLifeUnit: input.shelfLifeUnit,
        },
      }),
  }
}
