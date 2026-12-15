import { Badge } from "@workspace/ui/components/badge"

import type { JournalEntryStatus } from "../types"

export interface JournalEntryStatusBadgeProps {
  status: JournalEntryStatus
  /** Already-translated label. */
  label: string
}

export function JournalEntryStatusBadge({
  status,
  label,
}: JournalEntryStatusBadgeProps) {
  let variant: "default" | "secondary" | "destructive" | "outline" = "outline"

  if (status === "POSTED") {
    variant = "default"
  } else if (status === "DRAFT") {
    variant = "secondary"
  } else if (status === "REVERSED") {
    variant = "destructive"
  }

  return <Badge variant={variant}>{label}</Badge>
}
