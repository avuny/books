import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { AsyncCombobox } from "@workspace/ui/blocks/form"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  AdjustLeaveBalanceForm,
  type AdjustLeaveBalanceFormCopy,
} from "../forms/index.js"
import {
  getAdjustLeaveBalanceDefaults,
  toAdjustLeaveLedgerInput,
  type AdjustLeaveBalanceFormValues,
} from "../forms/adjust-leave-balance-form-schema.js"
import { leaveValidationCopy } from "../forms/leave-form-validation.js"
import {
  useAdjustLeaveLedgerMutation,
  useLeaveAbilities,
  useLeaveBalancesQuery,
  useLeaveLedgerQuery,
  useLeaveTypeNames,
} from "../leave-api.js"
import { formatLeaveDays } from "../lib/leave-days.js"
import { useLeaveLabels } from "../lib/use-leave-labels.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import { LeaveAccrualRun } from "./leave-accrual-run.js"
import {
  LeaveBalanceView,
  type LeaveBalanceViewCopy,
} from "./leave-balance-view.js"

export type LeaveBalanceStatementProps = {
  orgId: string
  /**
   * Employee the statement is for. There is no "mine" in v1: the API
   * has no endpoint that resolves the caller to their employee id, so
   * the statement always needs a concrete employee (picked here).
   */
  employeeId?: string
}

// Composition only: strings + API behavior wired into the pure view.
export function LeaveBalanceStatement({
  orgId,
  employeeId,
}: LeaveBalanceStatementProps) {
  const { t, i18n } = useTranslation("leave")
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    employeeId ?? "",
  )
  const employeeSource = useEmployeeOptionsSource(orgId)
  const employeeCombobox = useAsyncComboboxCopy()
  const [adjustTypeId, setAdjustTypeId] = useState<string | null>(null)
  const [adjustError, setAdjustError] = useState<string | null>(null)

  const abilities = useLeaveAbilities(orgId)
  const { getLedgerKindLabel } = useLeaveLabels()
  const { getLeaveTypeName } = useLeaveTypeNames(orgId)
  const adjustMutation = useAdjustLeaveLedgerMutation(orgId)

  const balances = useLeaveBalancesQuery(orgId, {
    employeeId: selectedEmployeeId || null,
  })
  const ledger = useLeaveLedgerQuery(orgId, {
    page: 1,
    pageSize: 50,
    employeeId: selectedEmployeeId || undefined,
  })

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

  const formatDays = useCallback(
    (halfUnits: number) => formatLeaveDays(halfUnits, i18n.language),
    [i18n.language],
  )

  const copy: LeaveBalanceViewCopy = useMemo(
    () => ({
      title: t("balance.title"),
      description: t("balance.description"),
      columns: {
        type: t("balance.columns.type"),
        accrued: t("balance.columns.accrued"),
        used: t("balance.columns.used"),
        balance: t("balance.columns.balance"),
      },
      ledgerTitle: t("balance.ledgerTitle"),
      emptyTitle: selectedEmployeeId
        ? t("balance.empty.title")
        : t("balance.selectEmployee.title"),
      emptyDescription: selectedEmployeeId
        ? t("balance.empty.description")
        : t("balance.selectEmployee.description"),
      ledgerEmpty: t("balance.ledgerEmpty"),
      unknownType: t("table.unknownType"),
      adjustLabel: t("actions.adjust"),
      getLedgerKindLabel,
    }),
    [t, getLedgerKindLabel, selectedEmployeeId],
  )

  const adjustCopy: AdjustLeaveBalanceFormCopy = useMemo(
    () => ({
      validation: leaveValidationCopy(t),
      title: t("adjust.title"),
      description: t("adjust.description"),
      halfUnits: {
        label: t("fields.quantityHalfUnits.label"),
        placeholder: t("fields.quantityHalfUnits.placeholder"),
        required: true,
      },
      halfUnitsHint: t("adjust.halfUnitsHint"),
      reason: {
        label: t("adjust.reasonLabel"),
        required: true,
      },
      effectiveDate: {
        label: t("fields.effectiveDate.label"),
        required: true,
      },
      submitLabel: t("adjust.submitLabel"),
      submittingLabel: t("adjust.submittingLabel"),
    }),
    [t],
  )

  const handleAdjustSubmit = async (
    values: AdjustLeaveBalanceFormValues,
  ) => {
    if (!adjustTypeId) return
    setAdjustError(null)
    try {
      await adjustMutation.mutateAsync({
        orgId,
        data: toAdjustLeaveLedgerInput(
          selectedEmployeeId,
          adjustTypeId,
          values,
        ),
      })
      setAdjustTypeId(null)
    } catch (e) {
      setAdjustError(parseApiError(e).message || null)
    }
  }

  // Adjust needs a concrete employee: the picker value, never "mine".
  const canAdjust =
    abilities.canAdjustLedger && selectedEmployeeId !== ""

  return (
    <div className="flex flex-col gap-4">
      {abilities.canAdjustLedger ? <LeaveAccrualRun orgId={orgId} /> : null}
      <LeaveBalanceView
        copy={copy}
        balances={balances.balances}
        isLoading={balances.isLoading}
        errorMessage={
          balances.isError
            ? (parseApiError(balances.error).message ?? null)
            : null
        }
        formatDays={formatDays}
        getLeaveTypeName={getLeaveTypeName}
        ledgerEntries={ledger.entries}
        ledgerLoading={ledger.isLoading}
        ledgerError={
          ledger.isError ? (parseApiError(ledger.error).message ?? null) : null
        }
        formatLedgerDate={formatDate}
        headerActions={
          <Field className="w-[260px] max-w-full">
            <FieldLabel htmlFor="leave-balance-employee">
              {t("balance.employeeLabel")}
            </FieldLabel>
            <AsyncCombobox
              id="leave-balance-employee"
              value={selectedEmployeeId || null}
              onValueChange={(id) => setSelectedEmployeeId(id ?? "")}
              source={employeeSource}
              copy={employeeCombobox}
              placeholder={t("balance.employeePlaceholder")}
            />
          </Field>
        }
        onAdjust={canAdjust ? setAdjustTypeId : undefined}
      />

      {adjustTypeId ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setAdjustTypeId(null)
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="sr-only">
              <DialogTitle>{adjustCopy.title}</DialogTitle>
              <DialogDescription>{adjustCopy.description}</DialogDescription>
            </DialogHeader>
            <AdjustLeaveBalanceForm
              copy={adjustCopy}
              defaultValues={getAdjustLeaveBalanceDefaults()}
              onSubmit={handleAdjustSubmit}
              isPending={adjustMutation.isPending}
              errorMessage={adjustError}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
