import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { ChecklistInstanceDto } from "../types.js"
import { ChecklistInstanceDialog } from "./checklist-instance-dialog.js"

export type ChecklistInstanceButtonProps = {
  orgId: string
  /** Given: opens the update dialog for this checklist. Omitted: opens the create dialog. */
  instance?: ChecklistInstanceDto | null
  display?: "icon" | "text"
  className?: string
  onSuccess?: (instance: ChecklistInstanceDto) => void
  /** Called when the dialog closes (edit flows in the list use this to clear state). */
  onDone?: () => void
  /**
   * Open the dialog on mount. The list edit flow mounts this button
   * only after the user clicks Edit on a row, so it passes
   * defaultOpen; a persistently rendered button (the details page)
   * leaves it closed until the user clicks Edit. Without this the
   * update dialog opened on every details page load and hid the
   * page behind the modal (Web e2e 3/6, hr-onboarding.e2e.ts:828).
   */
  defaultOpen?: boolean
}

export function ChecklistInstanceButton({
  orgId,
  instance,
  display = "text",
  className,
  onSuccess,
  onDone,
  defaultOpen = false,
}: ChecklistInstanceButtonProps) {
  const { t } = useTranslation("onboarding")
  const [open, setOpen] = useState(defaultOpen)
  const isUpdate = Boolean(instance)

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

      <ChecklistInstanceDialog
        orgId={orgId}
        checklistInstanceId={instance?.id}
        open={open}
        onOpenChange={handleOpenChange}
        onSuccess={onSuccess}
      />
    </>
  )
}
