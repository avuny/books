import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import type { CertificationDto } from "../types.js"
import { CreateCertification } from "./create-certification.js"
import { UpdateCertification } from "./update-certification.js"

export type CertificationDialogProps = {
  orgId: string
  certificationId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (certification: CertificationDto) => void
}

export function CertificationDialog({
  orgId,
  certificationId,
  open,
  onOpenChange,
  onSuccess,
}: CertificationDialogProps) {
  const { t } = useTranslation("training")
  const mode = certificationId ? "update" : "create"
  const close = () => onOpenChange(false)

  const handleSuccess = (certification: CertificationDto) => {
    close()
    onSuccess?.(certification)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`certification.${mode}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`certification.${mode}.description`)}
          </DialogDescription>
        </DialogHeader>

        {certificationId ? (
          <UpdateCertification
            key={certificationId}
            orgId={orgId}
            certificationId={certificationId}
            onSuccess={handleSuccess}
          />
        ) : (
          <CreateCertification orgId={orgId} onSuccess={handleSuccess} />
        )}
      </DialogContent>
    </Dialog>
  )
}
