import type { BatchStatus, ShelfLifeUnit } from "@avuny/contracts"

/** The status filter the batches tab offers: every stored status plus "all". */
export type BatchListStatus = BatchStatus | "all"

/** One batch row, normalized out of the generated client's shape. */
export type BatchListItem = {
  id: string
  itemId: string
  batchNumber: string
  /** Calendar dates as YYYY-MM-DD, or null when the label did not carry one. */
  manufacturedOn: string | null
  expiresOn: string | null
  shelfLifeValue: number | null
  shelfLifeUnit: ShelfLifeUnit | null
  status: BatchStatus
  notes: string | null
}

/** What the create dialog submits; the item comes from the tab it was opened from. */
export type CreateBatchInput = {
  itemId: string
  number: string
  manufacturedOn: string | null
  expiresOn: string | null
  notes: string | null
  shelfLifeValue: number | null
  shelfLifeUnit: ShelfLifeUnit | null
}
