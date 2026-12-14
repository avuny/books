import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { AssemblyCostTypeDto } from "../types"
import { CreateAssemblyCostType } from "./create-assembly-cost-type"
import { UpdateAssemblyCostType } from "./update-assembly-cost-type"

type AssemblyCostTypeDialogProps = {
  orgId: string
  /** With a costTypeId the dialog edits that cost type; without one it creates one. */
  costTypeId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Receives the saved cost type, then the dialog closes. */
  onSuccess?: (costType: AssemblyCostTypeDto) => void
}

/**
 * Controlled modal around the create / update forms. The list uses it directly
 * for the row menu's "Edit" item, because a menu item cannot own a dialog.
 */
export function AssemblyCostTypeDialog({
  orgId,
  costTypeId,
  open,
  onOpenChange,
  onSuccess,
}: AssemblyCostTypeDialogProps) {
  const { t } = useTranslation("assembly-cost-type")
  const mode = costTypeId ? "update" : "create"
  const handleSuccess = (costType: AssemblyCostTypeDto) => {
    onSuccess?.(costType)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {costTypeId ? (
          <UpdateAssemblyCostType
            key={costTypeId}
            orgId={orgId}
            costTypeId={costTypeId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateAssemblyCostType orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
