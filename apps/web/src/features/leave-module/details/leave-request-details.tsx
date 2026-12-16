import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  LeaveRequestButton,
  RejectLeaveRequestDialog,
} from "../forms/index.js"
import {
  useCancelLeaveRequestMutation,
  useDecideLeaveRequestMutation,
  useEmployeeNames,
  useLeaveAbilities,
  useLeaveLedgerQuery,
  useLeaveRequest,
  useLeaveTypeNames,
  useSubmitLeaveRequestMutation,
} from "../leave-api.js"
import { formatLeaveDays } from "../lib/leave-days.js"
import { allowedLeaveRequestActions } from "../lib/leave-transitions.js"
import { useLeaveLabels } from "../lib/use-leave-labels.js"
import {
  LeaveRequestDetailsView,
  type LeaveRequestDetailsViewCopy,
} from "./leave-request-details-view.js"

export type LeaveRequestDetailsProps = {
  orgId: string
  leaveRequestId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function LeaveRequestDetails({
  orgId,
  leaveRequestId,
  onBack,
}: LeaveRequestDetailsProps) {
  const { t, i18n } = useTranslation("leave")
  const { request, isLoading, error } = useLeaveRequest(orgId, leaveRequestId)
  const abilities = useLeaveAbilities(orgId)
  const { getStatusLabel, getLedgerKindLabel } = useLeaveLabels()
  const { getLeaveTypeName } = useLeaveTypeNames(orgId)
  const { getEmployeeName } = useEmployeeNames(orgId)

  const ledger = useLeaveLedgerQuery(orgId, {
    page: 1,
    pageSize: 50,
    leaveRequestId,
  })

  const [isRejectOpen, setIsRejectOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [isSubmitOpen, setIsSubmitOpen] = useState(false)
  const [isApproveOpen, setIsApproveOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const decideMutation = useDecideLeaveRequestMutation(orgId)
  const cancelMutation = useCancelLeaveRequestMutation(orgId)
  const submitMutation = useSubmitLeaveRequestMutation(orgId)

  const formatDate = useCallback(
    (iso: string) => {
      try {
        return new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "medium",
        }).format(new Date(iso))
      } catch {
        return iso
      }
    },
    [i18n.language],
  )

  const formatDateTime = useCallback(
    (iso: string) => {
      try {
        return new Intl.DateTimeFormat(i18n.language, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(iso))
      } catch {
        return iso
      }
    },
    [i18n.language],
  )

  const formatDays = useCallback(
    (halfUnits: number) => formatLeaveDays(halfUnits, i18n.language),
    [i18n.language],
  )

  const copy: LeaveRequestDetailsViewCopy = useMemo(
    () => ({
      backLabel: t("details.back"),
      tabs: {
        overview: t("details.tabs.overview"),
        ledger: t("details.tabs.ledger"),
      },
      tabsLabel: t("details.tabs.aria"),
      overviewTitle: t("details.overviewTitle"),
      ledgerTitle: t("details.ledgerTitle"),
      employeeLabel: t("table.employee"),
      typeLabel: t("table.type"),
      datesLabel: t("table.dates"),
      daysLabel: t("table.days"),
      statusLabel: t("table.status"),
      reasonLabel: t("fields.reason.label"),
      decidedByLabel: t("fields.decidedBy.label"),
      decidedAtLabel: t("details.decidedAt"),
      createdLabel: t("details.createdAt"),
      updatedLabel: t("details.updatedAt"),
      noLedger: t("details.noLedger"),
      unknownEmployee: t("table.unknownEmployee"),
      unknownType: t("table.unknownType"),
      getLedgerKindLabel,
    }),
    [t, getLedgerKindLabel],
  )

  const allowed = request ? allowedLeaveRequestActions(request.status) : null
  const busy =
    decideMutation.isPending ||
    cancelMutation.isPending ||
    submitMutation.isPending

  const requestName = request
    ? request.startDate === request.endDate
      ? formatDate(request.startDate)
      : `${formatDate(request.startDate)} – ${formatDate(request.endDate)}`
    : ""

  const handleApprove = async () => {
    if (!request) return
    setActionError(null)
    try {
      // Approve is a decision, not a separate endpoint.
      await decideMutation.mutateAsync({
        orgId,
        requestId: request.id,
        data: { decision: "APPROVED" },
      })
      setIsApproveOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleSubmit = async () => {
    if (!request) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({ orgId, requestId: request.id })
      setIsSubmitOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!request) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({ orgId, requestId: request.id })
      setIsCancelOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const actions = request ? (
    <div className="flex flex-wrap gap-2">
      {abilities.canUpdateRequest && allowed?.canEdit ? (
        <LeaveRequestButton orgId={orgId} leaveRequestId={request.id} />
      ) : null}
      {(abilities.canCreateRequest || abilities.canUpdateRequest) &&
      allowed?.canSubmit ? (
        <Button
          type="button"
          onClick={() => setIsSubmitOpen(true)}
          disabled={busy}
        >
          {t("actions.submit")}
        </Button>
      ) : null}
      {abilities.canApproveRequest && allowed?.canApprove ? (
        <>
          <Button
            type="button"
            onClick={() => setIsApproveOpen(true)}
            disabled={busy}
          >
            {t("actions.approve")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsRejectOpen(true)}
            disabled={busy}
          >
            {t("actions.reject")}
          </Button>
        </>
      ) : null}
      {(abilities.canCreateRequest || abilities.canUpdateRequest) &&
      allowed?.canCancel ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsCancelOpen(true)}
          disabled={busy}
        >
          {t("actions.cancel")}
        </Button>
      ) : null}
    </div>
  ) : undefined

  return (
    <>
      <LeaveRequestDetailsView
        request={request}
        isLoading={isLoading}
        errorMessage={
          error ? (parseApiError(error).message ?? null) : null
        }
        copy={copy}
        statusLabel={request ? getStatusLabel(request.status) : ""}
        employeeName={
          request ? getEmployeeName(request.employeeId) : null
        }
        leaveTypeName={
          request ? getLeaveTypeName(request.leaveTypeId) : null
        }
        dates={
          request
            ? request.startDate === request.endDate
              ? formatDate(request.startDate)
              : `${formatDate(request.startDate)} – ${formatDate(request.endDate)}`
            : ""
        }
        days={request ? formatDays(request.daysHalfUnits) : ""}
        decidedAt={request?.decidedAt ? formatDateTime(request.decidedAt) : null}
        createdAt={request ? formatDateTime(request.createdAt) : ""}
        updatedAt={request ? formatDateTime(request.updatedAt) : ""}
        ledgerEntries={ledger.entries}
        ledgerLoading={ledger.isLoading}
        ledgerError={
          ledger.isError ? (parseApiError(ledger.error).message ?? null) : null
        }
        formatLedgerDate={formatDate}
        formatLedgerDays={formatDays}
        onBack={onBack}
        actions={actions}
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      {request && isRejectOpen ? (
        <RejectLeaveRequestDialog
          orgId={orgId}
          request={request}
          open
          onOpenChange={(open) => {
            if (!open) setIsRejectOpen(false)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={isApproveOpen}
        onOpenChange={(open) => {
          if (!open) setIsApproveOpen(false)
        }}
        title={t("approve.title")}
        description={
          actionError ??
          t("approve.description").replace("{name}", requestName)
        }
        confirmLabel={t("approve.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={decideMutation.isPending}
        onConfirm={handleApprove}
      />

      <ConfirmDialog
        open={isSubmitOpen}
        onOpenChange={(open) => {
          if (!open) setIsSubmitOpen(false)
        }}
        title={t("submit.title")}
        description={
          actionError ??
          t("submit.description").replace("{name}", requestName)
        }
        confirmLabel={t("submit.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={submitMutation.isPending}
        onConfirm={handleSubmit}
      />

      <ConfirmDialog
        open={isCancelOpen}
        onOpenChange={(open) => {
          if (!open) setIsCancelOpen(false)
        }}
        title={t("cancel.title")}
        description={
          actionError ??
          t("cancel.description").replace("{name}", requestName)
        }
        confirmLabel={t("cancel.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={cancelMutation.isPending}
        onConfirm={handleCancel}
      />

    </>
  )
}
