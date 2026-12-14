import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { FinalSettlementLineDto } from "../types.js"
import { FinalSettlementLineDialog } from "./final-settlement-line-dialog.js"

export type FinalSettlementLineButtonProps = {
  orgId: string
  settlementId: string
  /** Given: opens the update dialog for this line. Omitted: opens the create dialog. */
  line?: FinalSettlementLineDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (line: FinalSettlementLineDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
}

export function FinalSettlementLineButton({
  orgId,
  settlementId,
  line,
  display = "text",
  className,
  onSuccess,
  onDone,
}: FinalSettlementLineButtonProps) {
  const { t } = useTranslation("onboarding")
  const [open, setOpen] = useState(Boolean(line))
  const isUpdate = Boolean(line)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) onDone?.()
  }

  return (
    <>
      {isUpdate && display === "icon" ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={className}
          aria-label={label}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant={isUpdate ? "outline" : "default"}
          className={className}
          onClick={() => setOpen(true)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      )}

      <FinalSettlementLineDialog
        orgId={orgId}
        settlementId={settlementId}
        lineId={line?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
