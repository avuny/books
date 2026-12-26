/** Steps shown on the progress bar. Each key is a status, so its label comes from the status labels. */
export const TRANSFER_PROGRESS_STEPS = [
  "DRAFT",
  "IN_TRANSIT",
  "RECEIVED",
] as const

export type TransferProgress = {
  currentIndex: number
  partial: boolean
  stopped: boolean
}

export function transferProgress(status: string): TransferProgress {
  switch (status) {
    case "IN_TRANSIT":
      return { currentIndex: 1, partial: false, stopped: false }
    case "PARTIALLY_RECEIVED":
      return { currentIndex: 2, partial: true, stopped: false }
    case "RECEIVED":
      return { currentIndex: 2, partial: false, stopped: false }
    case "CANCELLED":
      return { currentIndex: 0, partial: false, stopped: true }
    default:
      return { currentIndex: 0, partial: false, stopped: false }
  }
}
