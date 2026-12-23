import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { AttachmentsPanel } from "@/features/attachment-module/components/attachments-panel.js"
import {
  useCancelExpenseClaimMutation,
  useEmployeeNames,
  useExpenseAbilities,
  useExpenseCategoryNames,
  useExpenseClaim,
  useSubmitExpenseClaimMutation,
} from "../expenses-api.js"
import {
  DecideExpenseDialog,
  ReimburseExpenseClaimDialog,
  UpdateExpenseClaimDialog,
} from "../forms/index.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { allowedExpenseClaimActions } from "../lib/expenses-transitions.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import {
  ExpenseClaimDetailsView,
  type ExpenseClaimDetailsViewCopy,
} from "./expense-claim-details-view.js"

export type ExpenseClaimDetailsProps = {
  orgId: string
  expenseClaimId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function ExpenseClaimDetails({
  orgId,
  expenseClaimId,
  onBack,
}: ExpenseClaimDetailsProps) {
  const { t, i18n } = useTranslation("expenses")
  // Refetch the detail explicitly after each action dialog succeeds:
  // the mutation wrappers invalidate the detail query, but the page
  // must show the new state (status badge, action buttons) right away.
  const { claim, isLoading, error, refetch } = useExpenseClaim(
    orgId,
    expenseClaimId
  )
  const abilities = useExpenseAbilities(orgId)
  const { getClaimStatusLabel } = useExpenseLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getExpenseCategoryName } = useExpenseCategoryNames(orgId)

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [decide, setDecide] = useState<"APPROVED" | "REJECTED" | null>(null)
  const [isReimburseOpen, setIsReimburseOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [isSubmitOpen, setIsSubmitOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const cancelMutation = useCancelExpenseClaimMutation(orgId)
  const submitMutation = useSubmitExpenseClaimMutation(orgId)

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
    [i18n.language]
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
    [i18n.language]
  )

  const formatMoney = useCallback(
    (amountMinor: string, currency: string) =>
      formatMinorAmount(amountMinor, currency),
    []
  )

  const copy: ExpenseClaimDetailsViewCopy = useMemo(
    () => ({
      backLabel: t("details.back"),
      tabs: {
        overview: t("details.tabs.overview"),
        lines: t("details.tabs.lines"),
        receipts: t("details.tabs.receipts"),
      },
      tabsLabel: t("details.tabs.aria"),
      overviewTitle: t("details.overviewTitle"),
      linesTitle: t("details.linesTitle"),
      receiptsTitle: t("details.receiptsTitle"),
      employeeLabel: t("table.employee"),
      currencyLabel: t("details.currency"),
      totalLabel: t("table.total"),
      statusLabel: t("table.status"),
      noteLabel: t("details.note"),
      decidedByLabel: t("details.decidedBy"),
      approverNameNotShown: t("details.approverNameNotShown"),
      decidedAtLabel: t("details.decidedAt"),
      decisionNoteLabel: t("details.decisionNote"),
      reimbursedAtLabel: t("details.reimbursedAt"),
      reimbursementMethodLabel: t("details.reimbursementMethod"),
      createdLabel: t("details.createdAt"),
      updatedLabel: t("details.updatedAt"),
      noLines: t("details.noLines"),
      unknownEmployee: t("table.unknownEmployee"),
      unknownCategory: t("details.unknownCategory"),
      getClaimStatusLabel,
      getCategoryName: getExpenseCategoryName,
      formatDate,
      formatMoney,
    }),
    [t, getClaimStatusLabel, getExpenseCategoryName, formatDate, formatMoney]
  )

  const allowed = claim ? allowedExpenseClaimActions(claim.status) : null
  const busy = cancelMutation.isPending || submitMutation.isPending

  const claimName = claim
    ? (getEmployeeName(claim.employeeId) ?? claim.employeeId)
    : ""

  const handleSubmit = async () => {
    if (!claim) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({ orgId, expenseClaimId: claim.id })
      setIsSubmitOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!claim) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        expenseClaimId: claim.id,
        data: {},
      })
      setIsCancelOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const actions = claim ? (
    <div className="flex flex-wrap gap-2">
      {abilities.canUpdateClaim && allowed?.canEdit ? (
        <Button
          type="button"
          onClick={() => setIsEditOpen(true)}
          disabled={busy}
        >
          {t("actions.edit")}
        </Button>
      ) : null}
      {(abilities.canCreateClaim || abilities.canUpdateClaim) &&
      allowed?.canSubmit ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsSubmitOpen(true)}
          disabled={busy}
        >
          {t("actions.submit")}
        </Button>
      ) : null}
      {abilities.canApproveClaim && allowed?.canApprove ? (
        <>
          <Button
            type="button"
            onClick={() => setDecide("APPROVED")}
            disabled={busy}
          >
            {t("actions.approve")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setDecide("REJECTED")}
            disabled={busy}
          >
            {t("actions.reject")}
          </Button>
        </>
      ) : null}
      {abilities.canReimburseClaim && allowed?.canReimburse ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsReimburseOpen(true)}
          disabled={busy}
        >
          {t("actions.reimburse")}
        </Button>
      ) : null}
      {(abilities.canCreateClaim || abilities.canUpdateClaim) &&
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
      <ExpenseClaimDetailsView
        claim={claim}
        isLoading={isLoading}
        errorMessage={error ? (parseApiError(error).message ?? null) : null}
        copy={copy}
        statusLabel={claim ? getClaimStatusLabel(claim.status) : ""}
        employeeName={claim ? getEmployeeName(claim.employeeId) : null}
        decidedAt={claim?.decidedAt ? formatDateTime(claim.decidedAt) : null}
        reimbursedAt={
          claim?.reimbursedAt ? formatDateTime(claim.reimbursedAt) : null
        }
        createdAt={claim ? formatDateTime(claim.createdAt) : ""}
        updatedAt={claim ? formatDateTime(claim.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
        receipts={
          claim ? (
            <AttachmentsPanel
              orgId={orgId}
              targetType="hr_expense_claim"
              targetId={claim.id}
            />
          ) : undefined
        }
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      {claim && isEditOpen ? (
        <UpdateExpenseClaimDialog
          orgId={orgId}
          claim={claim}
          open
          onOpenChange={(open) => {
            if (!open) setIsEditOpen(false)
          }}
        />
      ) : null}

      {claim && decide ? (
        <DecideExpenseDialog
          orgId={orgId}
          kind="claim"
          documentId={claim.id}
          decision={decide}
          open
          onOpenChange={(open) => {
            if (!open) setDecide(null)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      {claim && isReimburseOpen ? (
        <ReimburseExpenseClaimDialog
          orgId={orgId}
          expenseClaimId={claim.id}
          open
          onOpenChange={(open) => {
            if (!open) setIsReimburseOpen(false)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      <ConfirmDialog
        open={isSubmitOpen}
        onOpenChange={(open) => {
          if (!open) setIsSubmitOpen(false)
        }}
        title={t("submit.title")}
        description={
          actionError ?? t("submit.description").replace("{name}", claimName)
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
          actionError ?? t("cancel.description").replace("{name}", claimName)
        }
        confirmLabel={t("cancel.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={cancelMutation.isPending}
        onConfirm={handleCancel}
      />
    </>
  )
}
