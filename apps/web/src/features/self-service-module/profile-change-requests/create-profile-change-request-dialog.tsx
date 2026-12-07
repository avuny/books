import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { CreateProfileChangeRequest } from "./create-profile-change-request.js"

export type CreateProfileChangeRequestDialogProps = {
  orgId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Controlled modal around the create-profile-change-request form
 * (invitation-dialog precedent). The e2e AC4 and layout tests open
 * the form as a dialog and axe-scan it; the form renders inline
 * nowhere.
 */
export function CreateProfileChangeRequestDialog({
  orgId,
  open,
  onOpenChange,
}: CreateProfileChangeRequestDialogProps) {
  const { t } = useTranslation("self-service")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("changeRequests.createTitle")}</DialogTitle>
          <DialogDescription>
            {t("changeRequests.createDescription")}
          </DialogDescription>
        </DialogHeader>

        <CreateProfileChangeRequest
          orgId={orgId}
          onSuccess={() => onOpenChange(false)}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
