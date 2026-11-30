import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { OpportunityDto } from "../types.js"
import { CreateOpportunity } from "./create-opportunity.js"
import { UpdateOpportunity } from "./update-opportunity.js"

export type OpportunityDialogProps = {
  orgId: string
  opportunityId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (opportunity: OpportunityDto) => void
}

export function OpportunityDialog({
  orgId,
  opportunityId,
  open,
  onOpenChange,
  onSuccess,
}: OpportunityDialogProps) {
  const { t } = useTranslation("opportunity")
  const mode = opportunityId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (opportunity: OpportunityDto) => {
    close()
    onSuccess?.(opportunity)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {opportunityId ? (
          <UpdateOpportunity
            key={opportunityId}
            orgId={orgId}
            opportunityId={opportunityId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateOpportunity orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
