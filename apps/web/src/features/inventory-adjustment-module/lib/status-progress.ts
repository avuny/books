/** Steps shown on the progress bar. Each key is a status, so its label comes from the status labels. */
export const ADJUSTMENT_PROGRESS_STEPS = ["DRAFT", "CONFIRMED"] as const

export type AdjustmentProgress = {
  currentIndex: number
  partial: boolean
  stopped: boolean
}

export function adjustmentProgress(status: string): AdjustmentProgress {
  switch (status) {
    case "CONFIRMED":
      return { currentIndex: 1, partial: false, stopped: false }
    case "CANCELLED":
      return { currentIndex: 0, partial: false, stopped: true }
    default:
      return { currentIndex: 0, partial: false, stopped: false }
  }
}
