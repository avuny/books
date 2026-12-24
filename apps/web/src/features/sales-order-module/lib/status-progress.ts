/** Steps shown on the progress bar. Each key is a status, so its label comes from the status labels. */
export const SALES_ORDER_PROGRESS_STEPS = [
  "DRAFT",
  "CONFIRMED",
  "CLOSED",
] as const

export type SalesOrderProgress = {
  currentIndex: number
  partial: boolean
  stopped: boolean
}

export function salesOrderProgress(status: string): SalesOrderProgress {
  switch (status) {
    case "CONFIRMED":
      return { currentIndex: 1, partial: false, stopped: false }
    case "CLOSED":
      return { currentIndex: 2, partial: false, stopped: false }
    case "CANCELLED":
      return { currentIndex: 0, partial: false, stopped: true }
    default:
      return { currentIndex: 0, partial: false, stopped: false }
  }
}
