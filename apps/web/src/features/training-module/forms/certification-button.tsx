
import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { CertificationDto, CertificationListItemDto } from "../types.js"
import { CertificationDialog } from "./certification-dialog.js"

export type CertificationButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this certification. Omitted: opens the create dialog. */
  certification?: CertificationDto | CertificationListItemDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (certification: CertificationDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  /**
   * Open on mount. List edit flows mount this button only after Edit
   * is clicked and pass defaultOpen + onDone; a persistently rendered
   * button (details page) must never pass it, or the update dialog
   * opens on every page load (reader B section 9.1).
   */
  defaultOpen?: boolean
}

export function CertificationButton({
  orgId,
  certification,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen,
}: CertificationButtonProps) {
  const { t } = useTranslation("training")
  const [open, setOpen] = useState(defaultOpen ?? false)
  const isUpdate = Boolean(certification)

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

      <CertificationDialog
        orgId={orgId}
        certificationId={certification?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
