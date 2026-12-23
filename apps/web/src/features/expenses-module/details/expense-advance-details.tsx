import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useCancelExpenseAdvanceMutation,
  useApproverNames,
  useEmployeeNames,
  useExpenseAbilities,
  useExpenseAdvance,
  useSubmitExpenseAdvanceMutation,
} from "../expenses-api.js"
import {
  DecideExpenseDialog,
  GiveExpenseAdvanceDialog,
  RecoverExpenseAdvanceDialog,
  SettleExpenseAdvanceDialog,
  UpdateExpenseAdvanceDialog,
} from "../forms/index.js"
import { formatApproverName } from "../lib/approver-name.js"
import { formatMinorAmount } from "../lib/expense-money.js"
import { allowedExpenseAdvanceActions } from "../lib/expenses-transitions.js"
import { useExpenseLabels } from "../lib/use-expense-labels.js"
import {
  ExpenseAdvanceDetailsView,
  type ExpenseAdvanceDetailsViewCopy,
} from "./expense-advance-details-view.js"

export type ExpenseAdvanceDetailsProps = {
  orgId: string
  expenseAdvanceId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function ExpenseAdvanceDetails({
  orgId,
  expenseAdvanceId,
  onBack,
}: ExpenseAdvanceDetailsProps) {
  const { t, i18n } = useTranslation("expenses")
  // Refetch the detail explicitly after each action dialog succeeds:
  // the mutation wrappers invalidate the detail query, but the page
  // must show the new state (status badge, action buttons) right away.
  const { advance, isLoading, error, refetch } = useExpenseAdvance(
    orgId,
    expenseAdvanceId
  )
  const abilities = useExpenseAbilities(orgId)
  const { getAdvanceStatusLabel } = useExpenseLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)
  const { getApproverName } = useApproverNames(orgId)

  const [isEditOpen, setIsEditOpen] = useState(false)
  const [decide, setDecide] = useState<"APPROVED" | "REJECTED" | null>(null)
  const [isGiveOpen, setIsGiveOpen] = useState(false)
  const [isSettleOpen, setIsSettleOpen] = useState(false)
  const [isRecoverOpen, setIsRecoverOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [isSubmitOpen, setIsSubmitOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const cancelMutation = useCancelExpenseAdvanceMutation(orgId)
  const submitMutation = useSubmitExpenseAdvanceMutation(orgId)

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

  const copy: ExpenseAdvanceDetailsViewCopy = useMemo(
    () => ({
      backLabel: t("details.back"),
      overviewTitle: t("details.overviewTitle"),
      employeeLabel: t("table.employee"),
      amountLabel: t("table.amount"),
      settledLabel: t("advance.details.settled"),
      balanceLabel: t("table.balance"),
      currencyLabel: t("details.currency"),
      purposeLabel: t("form.purpose"),
      statusLabel: t("table.status"),
      decidedByLabel: t("details.decidedBy"),
      decidedAtLabel: t("details.decidedAt"),
      decisionNoteLabel: t("details.decisionNote"),
      givenAtLabel: t("advance.details.givenAt"),
      settledAtLabel: t("advance.details.settledAt"),
      createdLabel: t("details.createdAt"),
      updatedLabel: t("details.updatedAt"),
      unknownEmployee: t("table.unknownEmployee"),
      getAdvanceStatusLabel,
      formatMoney,
      formatApprover,
    }),
    [t, getAdvanceStatusLabel, formatMoney, formatApprover]
  )

  const allowed = advance ? allowedExpenseAdvanceActions(advance.status) : null
  const busy = cancelMutation.isPending || submitMutation.isPending

  const advanceName = advance
    ? (getEmployeeName(advance.employeeId) ?? advance.employeeId)
    : ""

  const handleSubmit = async () => {
    if (!advance) return
    setActionError(null)
    try {
      await submitMutation.mutateAsync({
        orgId,
        expenseAdvanceId: advance.id,
      })
      setIsSubmitOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleCancel = async () => {
    if (!advance) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({
        orgId,
        expenseAdvanceId: advance.id,
        data: {},
      })
      setIsCancelOpen(false)
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const actions = advance ? (
    <div className="flex flex-wrap gap-2">
      {abilities.canUpdateAdvance && allowed?.canEdit ? (
        <Button
          type="button"
          onClick={() => setIsEditOpen(true)}
          disabled={busy}
        >
          {t("actions.edit")}
        </Button>
      ) : null}
      {abilities.canUpdateAdvance && allowed?.canSubmit ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsSubmitOpen(true)}
          disabled={busy}
        >
          {t("actions.submit")}
        </Button>
      ) : null}
      {abilities.canApproveAdvance && allowed?.canApprove ? (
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
      {abilities.canUpdateAdvance && allowed?.canGive ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsGiveOpen(true)}
          disabled={busy}
        >
          {t("actions.give")}
        </Button>
      ) : null}
      {abilities.canUpdateAdvance && allowed?.canSettle ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsSettleOpen(true)}
          disabled={busy}
        >
          {t("actions.settle")}
        </Button>
      ) : null}
      {abilities.canUpdateAdvance && allowed?.canRecover ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsRecoverOpen(true)}
          disabled={busy}
        >
          {t("actions.recover")}
        </Button>
      ) : null}
      {abilities.canUpdateAdvance && allowed?.canCancel ? (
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
      <ExpenseAdvanceDetailsView
        advance={advance}
        isLoading={isLoading}
        errorMessage={error ? (parseApiError(error).message ?? null) : null}
        copy={copy}
        statusLabel={advance ? getAdvanceStatusLabel(advance.status) : ""}
        employeeName={advance ? getEmployeeName(advance.employeeId) : null}
        decidedAt={
          advance?.decidedAt ? formatDateTime(advance.decidedAt) : null
        }
        givenAt={advance?.givenAt ? formatDateTime(advance.givenAt) : null}
        settledAt={
          advance?.settledAt ? formatDateTime(advance.settledAt) : null
        }
        createdAt={advance ? formatDateTime(advance.createdAt) : ""}
        updatedAt={advance ? formatDateTime(advance.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      {advance && isEditOpen ? (
        <UpdateExpenseAdvanceDialog
          orgId={orgId}
          advance={advance}
          open
          onOpenChange={(open) => {
            if (!open) setIsEditOpen(false)
          }}
        />
      ) : null}

      {advance && decide ? (
        <DecideExpenseDialog
          orgId={orgId}
          kind="advance"
          documentId={advance.id}
          decision={decide}
          open
          onOpenChange={(open) => {
            if (!open) setDecide(null)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      {advance && isGiveOpen ? (
        <GiveExpenseAdvanceDialog
          orgId={orgId}
          expenseAdvanceId={advance.id}
          open
          onOpenChange={(open) => {
            if (!open) setIsGiveOpen(false)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      {advance && isSettleOpen ? (
        <SettleExpenseAdvanceDialog
          orgId={orgId}
          advance={advance}
          open
          onOpenChange={(open) => {
            if (!open) setIsSettleOpen(false)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      {advance && isRecoverOpen ? (
        <RecoverExpenseAdvanceDialog
          orgId={orgId}
          expenseAdvanceId={advance.id}
          open
          onOpenChange={(open) => {
            if (!open) setIsRecoverOpen(false)
          }}
          onSuccess={() => void refetch()}
        />
      ) : null}

      <ConfirmDialog
        open={isSubmitOpen}
        onOpenChange={(open) => {
          if (!open) setIsSubmitOpen(false)
        }}
        title={t("advance.submit.title")}
        description={
          actionError ??
          t("advance.submit.description").replace("{name}", advanceName)
        }
        confirmLabel={t("advance.submit.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={submitMutation.isPending}
        onConfirm={handleSubmit}
      />

      <ConfirmDialog
        open={isCancelOpen}
        onOpenChange={(open) => {
          if (!open) setIsCancelOpen(false)
        }}
        title={t("advance.cancel.title")}
        description={
          actionError ??
          t("advance.cancel.description").replace("{name}", advanceName)
        }
        confirmLabel={t("advance.cancel.submitLabel")}
        cancelLabel={t("actions.cancel")}
        isLoading={cancelMutation.isPending}
        onConfirm={handleCancel}
      />
    </>
  )
}
