import type { PurchaseOrderStatus } from "../types"

/** Steps shown on the progress bar. Each key is a status, so its label comes from the status labels. */
export const PURCHASE_ORDER_PROGRESS_STEPS = [
  "DRAFT",
  "CONFIRMED",
  "IN_TRANSIT",
  "RECEIVED",
  "CLOSED",
] as const

export type PurchaseOrderProgress = {
  currentIndex: number
  partial: boolean
  stopped: boolean
}

export function purchaseOrderProgress(
  status: PurchaseOrderStatus
): PurchaseOrderProgress {
  switch (status) {
    case "DRAFT":
      return { currentIndex: 0, partial: false, stopped: false }
    case "CONFIRMED":
      return { currentIndex: 1, partial: false, stopped: false }
    case "PARTIALLY_SHIPPED":
      return { currentIndex: 2, partial: true, stopped: false }
    case "IN_TRANSIT":
      return { currentIndex: 2, partial: false, stopped: false }
    case "PARTIALLY_RECEIVED":
      return { currentIndex: 3, partial: true, stopped: false }
    case "RECEIVED":
      return { currentIndex: 3, partial: false, stopped: false }
    case "CLOSED":
      return { currentIndex: 4, partial: false, stopped: false }
    case "CANCELLED":
      return { currentIndex: 0, partial: false, stopped: true }
  }
}
