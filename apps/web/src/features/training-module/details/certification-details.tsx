
import { useState } from "react"
import { ShieldOff, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { AttachmentsPanel } from "@/features/attachment-module/components/attachments-panel.js"

import { CertificationValidityBadge } from "../components/index.js"
import {
  canDeleteCertification,
  canEditCertification,
  canRevokeCertification,
} from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import {
  useCertification,
  useDeleteCertificationMutation,
  useTrainingAbilities,
} from "../training-api.js"
import {
  CertificationButton,
  RevokeCertificationDialog,
  TrainingConfirmDialog,
} from "../forms/index.js"

export type CertificationDetailsProps = {
  orgId: string
  certificationId: string
  /** The route decides how to navigate back to the certifications list. */
  onBack: () => void
}

// Certification detail (`/hr/certifications/$certificationId`): the
// certificate snapshot, its derived validity, and the documents
// panel (attachment target hr_certification, D-TRN-7 — the panel
// hides itself without read ability or when attachments are
// unavailable). The edit button is persistently rendered, so it
// never passes defaultOpen (reader B section 9.1).
export function CertificationDetails({
  orgId,
  certificationId,
  onBack,
}: CertificationDetailsProps) {
  const { t } = useTranslation("training")
  const [showDelete, setShowDelete] = useState(false)
  const [showRevoke, setShowRevoke] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { certification, isLoading, isError } = useCertification(
    orgId,
    certificationId,
  )
  const abilities = useTrainingAbilities(orgId)
  const { getValidityLabel, pickName, formatDate, formatDateTime } =
    useTrainingLabels()
  const deleteMutation = useDeleteCertificationMutation(orgId)

  if (isLoading) return null
  if (isError || !certification) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("certification.details.notFound")}
      </p>
    )
  }

  const certificationName =
    pickName(certification.nameEn, certification.nameAr) ??
    certification.courseCode ??
    t("table.unknownCourse")

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        certificationId: certification.id,
      })
      onBack()
    } catch (e) {
      // Rendered inside the confirm dialog, never behind the modal.
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("certification.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">
          {certificationName}
        </h1>
        <p className="text-sm text-muted-foreground">
          {certification.employeeName ?? t("table.unknownEmployee")}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.employeeTitle")}
          </dt>
          <dd className="text-foreground">
            {certification.employeeName ?? t("table.unknownEmployee")}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.courseTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {certification.courseCode ?? "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.nameTitle")}</dt>
          <dd className="text-foreground">{certificationName}</dd>
        </div>
        {certification.certificateNumber ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("details.numberTitle")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {certification.certificateNumber}
            </dd>
          </div>
        ) : null}
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.issuedTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {formatDate(certification.issuedOn)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.expiresTitle")}
          </dt>
          <dd className="text-foreground tabular-nums">
            {certification.expiresOn
              ? formatDate(certification.expiresOn)
              : "—"}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("details.validityTitle")}
          </dt>
          <dd>
            <CertificationValidityBadge
              validity={certification.validity}
              label={getValidityLabel(certification.validity)}
            />
          </dd>
        </div>
        {certification.revokedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("details.revokedTitle")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(certification.revokedAt)}
            </dd>
          </div>
        ) : null}
        {certification.revokedReason ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("details.notesTitle")}
            </dt>
            <dd className="text-foreground">
              {certification.revokedReason}
            </dd>
          </div>
        ) : null}
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.createdAt")}</dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(certification.createdAt)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">{t("details.updatedAt")}</dt>
          <dd className="text-foreground tabular-nums">
            {formatDateTime(certification.updatedAt)}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {abilities.canUpdateCertification &&
        canEditCertification(certification.validity) ? (
          <CertificationButton orgId={orgId} certification={certification} />
        ) : null}
        {abilities.canUpdateCertification &&
        canRevokeCertification(certification.validity) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRevoke(true)}
          >
            <ShieldOff className="size-4" aria-hidden />
            {t("actions.revoke")}
          </Button>
        ) : null}
        {abilities.canDeleteCertification &&
        canDeleteCertification(certification.validity) ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {t("actions.delete")}
          </Button>
        ) : null}
      </div>

      <section aria-label={t("certification.details.documentsTitle")}>
        <AttachmentsPanel
          orgId={orgId}
          targetType="hr_certification"
          targetId={certification.id}
        />
      </section>

      <RevokeCertificationDialog
        orgId={orgId}
        certificationId={certification.id}
        certificationName={certificationName}
        open={showRevoke}
        onOpenChange={setShowRevoke}
      />

      <TrainingConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("certification.delete.title")}
        description={t("certification.delete.description").replace(
          "{name}",
          certificationName,
        )}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isPending={deleteMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  )
}
