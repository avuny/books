import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { LeadDto } from "../types.js"
import { CreateLead } from "./create-lead.js"
import { UpdateLead } from "./update-lead.js"

export type LeadDialogProps = {
  orgId: string
  leadId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (lead: LeadDto) => void
}

export function LeadDialog({
  orgId,
  leadId,
  open,
  onOpenChange,
  onSuccess,
}: LeadDialogProps) {
  const { t } = useTranslation("crm")
  const mode = leadId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (lead: LeadDto) => {
    close()
    onSuccess?.(lead)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {leadId ? (
          <UpdateLead
            key={leadId}
            orgId={orgId}
            leadId={leadId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateLead orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
