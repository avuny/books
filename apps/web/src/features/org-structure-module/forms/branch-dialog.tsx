import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { BranchDto } from "../types.js"
import { CreateBranch } from "./create-branch.js"
import { UpdateBranch } from "./update-branch.js"

export type BranchDialogProps = {
  orgId: string
  branchId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (branch: BranchDto) => void
}

export function BranchDialog({
  orgId,
  branchId,
  open,
  onOpenChange,
  onSuccess,
}: BranchDialogProps) {
  const { t } = useTranslation("org-structure")
  const mode = branchId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (branch: BranchDto) => {
    close()
    onSuccess?.(branch)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`branch.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`branch.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {branchId ? (
          <UpdateBranch
            key={branchId}
            orgId={orgId}
            branchId={branchId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateBranch orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
