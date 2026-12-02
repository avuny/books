import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"

import type { BranchDto } from "../types.js"
import { BranchDialog } from "./branch-dialog.js"

export type BranchButtonProps = {
  orgId: string
  /** Given: opens the update dialog. Omitted: opens the create dialog. */
  branchId?: string
  display?: "icon" | "text"
  className?: string
  onSuccess?: (branch: BranchDto) => void
}

export function BranchButton({
  orgId,
  branchId,
  display = "text",
  className,
  onSuccess,
}: BranchButtonProps) {
  const { t } = useTranslation("org-structure")
  const [open, setOpen] = useState(false)
  const isUpdate = Boolean(branchId)

  const label = isUpdate ? t("actions.edit") : t("actions.create")
  const Icon = isUpdate ? Pencil : Plus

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

      <BranchDialog
        orgId={orgId}
        branchId={branchId}
        open={open}
        onOpenChange={setOpen}
        onSuccess={onSuccess}
      />
    </>
  )
}
