import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  normalizeLeaveRequest,
  useLeaveBalancesQuery,
  useLeaveDayCountPreview,
  useLeaveRequest,
  useLeaveTypeNames,
  useLeaveTypeOptions,
  useUpdateLeaveRequestMutation,
} from "../leave-api.js"
import { formatLeaveDays } from "../lib/leave-days.js"
import type { LeaveRequestDto } from "../types.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { useEmployeeOptionsSource } from "../../lib/options/use-employee-options-source.js"
import { useEmployeeNames } from "../../employee-module/employee-api.js"
import { LeaveRequestForm } from "./leave-request-form.js"
import {
  getUpdateLeaveRequestDefaults,
  toUpdateLeaveRequestInput,
  type LeaveRequestFormValues,
} from "./leave-request-form-schema.js"
import { useLeaveRequestFormCopy } from "./use-leave-request-form-copy.js"

export type UpdateLeaveRequestProps = {
  orgId: string
  leaveRequestId: string
  onSuccess?: (request: LeaveRequestDto) => void
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function previewParams(values: LeaveRequestFormValues | null) {
  if (!values) return null
  if (!UUID_PATTERN.test(values.leaveTypeId)) return null
  if (!UUID_PATTERN.test(values.employeeId)) return null
  if (
    !DATE_PATTERN.test(values.startDate) ||
    !DATE_PATTERN.test(values.endDate) ||
    values.endDate < values.startDate
  ) {
    return null
  }
  return {
    employeeId: values.employeeId,
    leaveTypeId: values.leaveTypeId,
    startDate: values.startDate,
    endDate: values.endDate,
    startHalfDay: values.startHalfDay === "half",
    endHalfDay: values.endHalfDay === "half",
  }
}

// Composition only: strings + API behavior wired into the pure form.
export function UpdateLeaveRequest({
  orgId,
  leaveRequestId,
  onSuccess,
}: UpdateLeaveRequestProps) {
  const { t, i18n } = useTranslation("leave")
  const { request, isLoading, error } = useLeaveRequest(orgId, leaveRequestId)
  const [serverError, setServerError] = useState<string | null>(null)
  const [draft, setDraft] = useState<LeaveRequestFormValues | null>(null)
  const updateMutation = useUpdateLeaveRequestMutation(orgId)
  const copy = useLeaveRequestFormCopy("update")
  const leaveTypeSource = useLeaveTypeOptions(orgId)
  const leaveTypeCombobox = useAsyncComboboxCopy()
  const employeeSource = useEmployeeOptionsSource(orgId)
  const employeeCombobox = useAsyncComboboxCopy()
  const { getLeaveTypeName } = useLeaveTypeNames(orgId)
  const { getEmployeeName } = useEmployeeNames(orgId)

  const params = useMemo(() => previewParams(draft), [draft])
  const dayCount = useLeaveDayCountPreview(orgId, params)
  const balances = useLeaveBalancesQuery(
    orgId,
    { employeeId: request?.employeeId ?? null },
    { enabled: Boolean(request) }
  )
  const balanceForType = useMemo(
    () =>
      params
        ? (balances.balances.find(
            (b) => b.leaveTypeId === params.leaveTypeId
          ) ?? null)
        : null,
    [balances.balances, params]
  )

  const formatDays = useCallback(
    (halfUnits: number) => formatLeaveDays(halfUnits, i18n.language),
    [i18n.language]
  )

  const dayCountDisplay = useMemo(() => {
    if (!params) return { status: "idle" as const }
    if (dayCount.isLoading)
      return { status: "loading" as const, text: t("form.dayCountLoading") }
    if (dayCount.isError || dayCount.daysHalfUnits === null)
      return { status: "error" as const, text: t("form.dayCountUnavailable") }
    return {
      status: "ready" as const,
      text: t("form.dayCount").replace(
        "{days}",
        formatDays(dayCount.daysHalfUnits)
      ),
    }
  }, [params, dayCount, t, formatDays])

  const balanceDisplay = useMemo(() => {
    if (!params)
      return {
        status: "unknown" as const,
        text: t("form.availableBalanceUnknown"),
      }
    if (balances.isLoading)
      return { status: "loading" as const, text: t("form.dayCountLoading") }
    if (!balanceForType)
      return {
        status: "unknown" as const,
        text: t("form.availableBalanceUnknown"),
      }
    return {
      status: "ready" as const,
      text: t("form.availableBalance").replace(
        "{days}",
        formatDays(balanceForType.balanceHalfUnits)
      ),
    }
  }, [params, balances.isLoading, balanceForType, t, formatDays])

  const insufficientBalance =
    dayCount.daysHalfUnits !== null &&
    balanceForType !== null &&
    dayCount.daysHalfUnits > balanceForType.balanceHalfUnits

  const handleSubmit = async (values: LeaveRequestFormValues) => {
    setServerError(null)
    try {
      const response = await updateMutation.mutateAsync({
        orgId,
        requestId: leaveRequestId,
        data: toUpdateLeaveRequestInput(values),
      })
      onSuccess?.(normalizeLeaveRequest(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t("loading")}
      </p>
    )
  }

  if (error || !request) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {parseApiError(error).message || t("errors.HR_LEAVE_REQUEST_NOT_FOUND")}
      </p>
    )
  }

  return (
    <LeaveRequestForm
      copy={copy}
      defaultValues={getUpdateLeaveRequestDefaults(request)}
      leaveTypeSource={leaveTypeSource}
      leaveTypeCombobox={leaveTypeCombobox}
      leaveTypeInitialOption={
        request
          ? {
              id: request.leaveTypeId,
              name:
                getLeaveTypeName(request.leaveTypeId) ?? request.leaveTypeId,
            }
          : null
      }
      employeeSource={employeeSource}
      employeeCombobox={employeeCombobox}
      employeeInitialOption={
        request
          ? {
              id: request.employeeId,
              name: getEmployeeName(request.employeeId) ?? request.employeeId,
            }
          : null
      }
      onSubmit={handleSubmit}
      isPending={updateMutation.isPending}
      errorMessage={serverError}
      dayCount={dayCountDisplay}
      availableBalance={balanceDisplay}
      insufficientBalance={insufficientBalance}
      onDraftChange={setDraft}
    />
  )
}
