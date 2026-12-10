import { useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { FinalSettlementStatusBadge } from "../components/index.js"
import {
  canApproveFinalSettlement,
  canDeleteFinalSettlement,
  canEditFinalSettlementLine,
  canPostFinalSettlement,
  canReviewFinalSettlement,
} from "../lib/onboarding-transitions.js"
import { useOnboardingLabels } from "../lib/use-onboarding-labels.js"
import {
  useDeleteFinalSettlementLineMutation,
  useDeleteFinalSettlementMutation,
  useEmployeeNames,
  useFinalSettlement,
  useFinalSettlementLineListQuery,
  useOnboardingAbilities,
} from "../onboarding-api.js"
import type { FinalSettlementLineDto } from "../types.js"
import {
  ApproveFinalSettlementDialog,
  FinalSettlementLineButton,
  PostFinalSettlementDialog,
  ReviewFinalSettlementDialog,
} from "../forms/index.js"

export type FinalSettlementDetailsProps = {
  orgId: string
  settlementId: string
  /** The route decides how to navigate back to the settlements list. */
  onBack: () => void
}

/**
 * Settlement worksheet (`/hr/settlements/$settlementId`, SPEC §7):
 * the settlement header, the totals, and the proposed lines with their
 * sources. Lines are proposals (D-ONB-1); a leave line proposes the
 * unused balance in days and its money value is reviewer-entered, never
 * auto-valued (D-ONB-3). Amounts are masked without
 * `read_sensitive:hr-final-settlement` (H7).
 */
export function FinalSettlementDetails({
  orgId,
  settlementId,
  onBack,
}: FinalSettlementDetailsProps) {
  const { t } = useTranslation("onboarding")
  const [lineToEdit, setLineToEdit] = useState<FinalSettlementLineDto | null>(
    null,
  )
  const [lineToDelete, setLineToDelete] =
    useState<FinalSettlementLineDto | null>(null)
  const [showReview, setShowReview] = useState(false)
  const [showApprove, setShowApprove] = useState(false)
  const [showPost, setShowPost] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const { settlement, isLoading, isError } = useFinalSettlement(
    orgId,
    settlementId,
  )
  // Lines are present on the detail DTO; the line list is the same rows
  // paginated, used here so line edits refresh without a full reload.
  const { lines, total: lineTotal } = useFinalSettlementLineListQuery(
    orgId,
    settlementId,
  )
  const abilities = useOnboardingAbilities(orgId)
  const {
    getFinalSettlementStatusLabel,
    getFinalSettlementLineKindLabel,
    getFinalSettlementLineSourceTypeLabel,
    formatDateTime,
    formatMinorUnits,
  } = useOnboardingLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const deleteMutation = useDeleteFinalSettlementMutation(orgId)
  const deleteLineMutation = useDeleteFinalSettlementLineMutation(orgId)

  if (isLoading) return null
  if (isError || !settlement) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("finalSettlement.details.notFound")}
      </p>
    )
  }

  const amountsMasked =
    !abilities.canReadSensitiveSettlement && settlement.netMinor === null
  const canEditLines =
    abilities.canUpdateSettlement && canEditFinalSettlementLine(settlement.status)

  const handleDelete = async () => {
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, settlementId: settlement.id })
      onBack()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDeleteLine = async () => {
    if (!lineToDelete) return
    setActionError(null)
    try {
      await deleteLineMutation.mutateAsync({
        orgId,
        settlementId: settlement.id,
        lineId: lineToDelete.id,
      })
      setLineToDelete(null)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          {t("finalSettlement.details.back")}
        </Button>
        <h1 className="text-xl font-semibold text-foreground">
          {getEmployeeName(settlement.employeeId) ?? t("table.unknownEmployee")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {formatDateTime(settlement.createdAt)}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">
            {t("finalSettlement.details.statusTitle")}
          </dt>
          <dd>
            <FinalSettlementStatusBadge
              status={settlement.status}
              label={getFinalSettlementStatusLabel(settlement.status)}
            />
          </dd>
        </div>
        {settlement.reviewedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.reviewedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(settlement.reviewedAt)}
            </dd>
          </div>
        ) : null}
        {settlement.approvedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.approvedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(settlement.approvedAt)}
            </dd>
          </div>
        ) : null}
        {settlement.postedAt ? (
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.postedAt")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatDateTime(settlement.postedAt)}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="rounded-md border p-3">
        <h2 className="text-sm font-medium text-foreground">
          {t("finalSettlement.details.totalsTitle")}
        </h2>
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.earningsTitle")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatMinorUnits(settlement.totalEarningsMinor)}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.recoveriesTitle")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatMinorUnits(settlement.totalRecoveriesMinor)}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.netTitle")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatMinorUnits(settlement.netMinor)}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">
              {t("finalSettlement.details.unrecoveredTitle")}
            </dt>
            <dd className="text-foreground tabular-nums">
              {formatMinorUnits(settlement.unrecoveredMinor)}
            </dd>
          </div>
        </dl>
        {amountsMasked ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {t("finalSettlement.details.amountsMasked")}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {abilities.canReviewSettlement &&
        canReviewFinalSettlement(settlement.status) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowReview(true)}
          >
            {t("actions.review")}
          </Button>
        ) : null}
        {abilities.canApproveSettlement &&
        canApproveFinalSettlement(settlement.status) ? (
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setShowApprove(true)}
          >
            {t("actions.approve")}
          </Button>
        ) : null}
        {abilities.canPostSettlement &&
        canPostFinalSettlement(settlement.status) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowPost(true)}
          >
            {t("actions.post")}
          </Button>
        ) : null}
        {abilities.canDeleteSettlement &&
        canDeleteFinalSettlement(settlement.status) ? (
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

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {t("finalSettlement.details.linesTitle")}
          </h2>
          <span className="text-sm text-muted-foreground tabular-nums">
            {lineTotal}
          </span>
          {canEditLines ? (
            <span className="ms-auto">
              <FinalSettlementLineButton
                orgId={orgId}
                settlementId={settlement.id}
              />
            </span>
          ) : null}
        </div>
        {lines.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">
              {t("finalSettlementLine.empty.title")}
            </p>
            <p>{t("finalSettlementLine.empty.description")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {lines.map((line) => (
              <li
                key={line.id}
                className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              >
                <span className="font-medium text-foreground">
                  {line.label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {getFinalSettlementLineKindLabel(line.kind)}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {formatMinorUnits(line.amountMinor)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t("finalSettlementLine.details.sourceTitle")}:{" "}
                  {getFinalSettlementLineSourceTypeLabel(line.sourceType)}
                  {line.sourceId ? ` · ${line.sourceId}` : ""}
                </span>
                {line.balanceHalfUnits !== null ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {t("fields.balanceHalfUnits.label")}:{" "}
                    {line.balanceHalfUnits}
                  </span>
                ) : null}
                {line.note ? (
                  <span className="w-full text-xs text-muted-foreground">
                    {line.note}
                  </span>
                ) : null}
                {canEditLines ? (
                  <span className="ms-auto flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setLineToEdit(line)}
                    >
                      <Pencil className="size-4" aria-hidden />
                      {t("actions.edit")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setLineToDelete(line)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                      {t("actions.delete")}
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {lineToEdit ? (
        <FinalSettlementLineButton
          orgId={orgId}
          settlementId={settlement.id}
          line={lineToEdit}
          onDone={() => setLineToEdit(null)}
        />
      ) : null}

      <ReviewFinalSettlementDialog
        orgId={orgId}
        settlementId={settlement.id}
        open={showReview}
        onOpenChange={setShowReview}
        onSuccess={() => setShowReview(false)}
      />
      <ApproveFinalSettlementDialog
        orgId={orgId}
        settlementId={settlement.id}
        open={showApprove}
        onOpenChange={setShowApprove}
        onSuccess={() => setShowApprove(false)}
      />
      <PostFinalSettlementDialog
        orgId={orgId}
        settlementId={settlement.id}
        open={showPost}
        onOpenChange={setShowPost}
        onSuccess={() => setShowPost(false)}
      />
      <ConfirmDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (!open) {
            setShowDelete(false)
            setActionError(null)
          }
        }}
        title={t("finalSettlement.delete.title")}
        description={t("finalSettlement.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />
      <ConfirmDialog
        open={lineToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setLineToDelete(null)
            setActionError(null)
          }
        }}
        title={t("finalSettlementLine.delete.title")}
        description={t("finalSettlementLine.delete.description")}
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDeleteLine}
        isLoading={deleteLineMutation.isPending}
      />
    </div>
  )
}
