import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { CreateSelfServiceLeaveRequest } from "./create-self-service-leave-request.js"

export type CreateSelfServiceLeaveRequestDialogProps = {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Controlled modal around the create-leave-request form
 * (invitation-dialog precedent). The e2e leave-create test opens the
 * form as a dialog; the form renders inline nowhere. The leave-type
 * combobox popup renders in a Base UI portal on document.body, so
 * its options are page-scoped, not dialog-scoped (see the e2e test).
 */
export function CreateSelfServiceLeaveRequestDialog({
  orgId,
  open,
  onOpenChange,
}: CreateSelfServiceLeaveRequestDialogProps) {
  const { t } = useTranslation("self-service")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("leaveForm.title")}</DialogTitle>
          <DialogDescription>{t("leaveForm.description")}</DialogDescription>
        </DialogHeader>

        <CreateSelfServiceLeaveRequest
          orgId={orgId}
          onSuccess={() => onOpenChange(false)}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
