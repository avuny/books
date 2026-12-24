import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCancelExpenseLoanMutation,
  useApproverNames,
  useEmployeeNames,
  useExpenseAbilities,
  useExpenseLoan,
  useSubmitExpenseLoanMutation,
} from "../expenses-api.js"
import {
  DecideExpenseDialog,
  DisburseExpenseLoanDialog,
  UpdateExpenseLoanDialog,
} from "../forms/index.js"
import { formatApproverName } from "../lib/approver-name.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { allowedExpenseLoanActions } from "../lib/expenses-transitions.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import {
  ExpenseLoanDetailsView,
  type ExpenseLoanDetailsViewCopy,
} from "./expense-loan-details-view.js"

export type ExpenseLoanDetailsProps = {
  orgId: string
  expenseLoanId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function ExpenseLoanDetails({
  orgId,
  expenseLoanId,
  onBack,
}: ExpenseLoanDetailsProps) {
  const { t, i18n } = useTranslation("expenses")
  // Refetch the detail explicitly after each action dialog succeeds:
  // the mutation wrappers invalidate the detail query, but the page
  // must show the new state (status badge, schedule tab) right away.
  const { loan, isLoading, error, refetch } = useExpenseLoan(
    orgId,
    expenseLoanId
  )
  const abilities = useExpenseAbilities(orgId)
  const { getLoanStatusLabel, getInstallmentStatusLabel } = useExpenseLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getApproverName } = useApproverNames(orgId)

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [decide, setDecide] = useState<"APPROVED" | "REJECTED" | null>(null)
  const [isDisburseOpen, setIsDisburseOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [isSubmitOpen, setIsSubmitOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const cancelMutation = useCancelExpenseLoanMutation(orgId)
  const submitMutation = useSubmitExpenseLoanMutation(orgId)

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

  // A decision shows the approver's permitted display name, a localized
  // fallback when that name is not resolvable, and the empty placeholder
  // before a decision. The raw user id never reaches the detail view (#1632).
  const formatApprover = useCallback(
    (decidedBy: string | null) =>
      formatApproverName(
        decidedBy,
        getApproverName,
        t("table.approverNameNotShown")
      ),
    [getApproverName, t]
  )

  const copy: ExpenseLoanDetailsViewCopy = useMemo(
    () => ({
      backLabel: t("details.back"),
      tabs: {
        overview: t("details.tabs.overview"),
        schedule: t("details.tabs.schedule"),
      },
      tabsLabel: t("details.tabs.aria"),
      overviewTitle: t("details.overviewTitle"),
      scheduleTitle: t("details.scheduleTitle"),
      employeeLabel: t("table.employee"),
      principalLabel: t("table.principal"),
      outstandingLabel: t("table.outstanding"),
      currencyLabel: t("details.currency"),
      purposeLabel: t("form.purpose"),
      installmentsLabel: t("table.installments"),
      firstDueDateLabel: t("loan.form.firstDueDate"),
      statusLabel: t("table.status"),
      decidedByLabel: t("details.decidedBy"),
      decidedAtLabel: t("details.decidedAt"),
      decisionNoteLabel: t("details.decisionNote"),
      disbursedAtLabel: t("loan.details.disbursedAt"),
      createdLabel: t("details.createdAt"),
      updatedLabel: t("details.updatedAt"),
      installmentPaidAtLabel: t("loan.details.installmentPaidAt"),
      noSchedule: t("details.noSchedule"),
      unknownEmployee: t("table.unknownEmployee"),
      getLoanStatusLabel,
      getInstallmentStatusLabel,
      formatDate,
      formatMoney,
      formatApprover,
    }),
    [
      t,
      getLoanStatusLabel,
      getInstallmentStatusLabel,
      formatDate,
      formatMoney,
      formatApprover,
    ]
  )

  const allowed = loan ? allowedExpenseLoanActions(loan.status) : null
  const busy = cancelMutation.isPending || submitMutation.isPending

  const loanName = loan
    ? (getEmployeeName(loan.employeeId) ?? loan.employeeId)
    : ""

  const handleSubmit = async () => {
    if (!loan) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({ orgId, expenseLoanId: loan.id })
      setIsSubmitOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!loan) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        expenseLoanId: loan.id,
        data: {},
      })
      setIsCancelOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const actions = loan ? (
    <div className="flex flex-wrap gap-2">
      {abilities.canUpdateLoan && allowed?.canEdit ? (
        <Button
          type="button"
          onClick={() => setIsEditOpen(true)}
          disabled={busy}
        >
          {t("actions.edit")}
        </Button>
      ) : null}
      {abilities.canUpdateLoan && allowed?.canSubmit ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsSubmitOpen(true)}
          disabled={busy}
        >
          {t("actions.submit")}
        </Button>
      ) : null}
      {abilities.canApproveLoan && allowed?.canApprove ? (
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
      {abilities.canUpdateLoan && allowed?.canDisburse ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsDisburseOpen(true)}
          disabled={busy}
        >
          {t("actions.disburse")}
        </Button>
      ) : null}
      {abilities.canUpdateLoan && allowed?.canCancel ? (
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
      <ExpenseLoanDetailsView
        loan={loan}
        isLoading={isLoading}
        errorMessage={error ? (parseApiError(error).message ?? null) : null}
        copy={copy}
        statusLabel={loan ? getLoanStatusLabel(loan.status) : ""}
        employeeName={loan ? getEmployeeName(loan.employeeId) : null}
        decidedAt={loan?.decidedAt ? formatDateTime(loan.decidedAt) : null}
        disbursedAt={
          loan?.disbursedAt ? formatDateTime(loan.disbursedAt) : null
        }
        createdAt={loan ? formatDateTime(loan.createdAt) : ""}
        updatedAt={loan ? formatDateTime(loan.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      {loan && isEditOpen ? (
        <UpdateExpenseLoanDialog
          orgId={orgId}
          loan={loan}
          open
          onOpenChange={(open) => {
            if (!open) setIsEditOpen(false)
          }}
        />
      ) : null}

      {loan && decide ? (
        <DecideExpenseDialog
          orgId={orgId}
          kind="loan"
          documentId={loan.id}
          decision={decide}
          open
          onOpenChange={(open) => {
            if (!open) setDecide(null)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      {loan && isDisburseOpen ? (
        <DisburseExpenseLoanDialog
          orgId={orgId}
          expenseLoanId={loan.id}
          open
          onOpenChange={(open) => {
            if (!open) setIsDisburseOpen(false)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      <ConfirmDialog
        open={isSubmitOpen}
        onOpenChange={(open) => {
          if (!open) setIsSubmitOpen(false)
        }}
        title={t("loan.submit.title")}
        description={
          actionError ??
          t("loan.submit.description").replace("{name}", loanName)
        }
        confirmLabel={t("loan.submit.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={submitMutation.isPending}
        onConfirm={handleSubmit}
      />

      <ConfirmDialog
        open={isCancelOpen}
        onOpenChange={(open) => {
          if (!open) setIsCancelOpen(false)
        }}
        title={t("loan.cancel.title")}
        description={
          actionError ??
          t("loan.cancel.description").replace("{name}", loanName)
        }
        confirmLabel={t("loan.cancel.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={cancelMutation.isPending}
        onConfirm={handleCancel}
      />
    </>
  )
}
