import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { ATTENDANCE_MAX_PAGE_SIZE } from "@avuny/contracts/attendance"
import {
  ConfirmDialog,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
  type DataTablePaginationCopy,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { allowedAttendanceResourceActions } from "../lib/attendance-transitions.js"
import {
  getHolidayCalendarDisplayName,
  getHolidayDisplayName,
  getOvertimeRuleDisplayName,
} from "../lib/attendance-preview.js"
import {
  monthEnd,
  monthStart,
} from "../lib/attendance-dates.js"
import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
import {
  HolidayButton,
  HolidayCalendarButton,
  HolidayCalendarDialog,
  HolidayDialog,
  OvertimeRuleButton,
  OvertimeRuleDialog,
} from "../forms/index.js"
import {
  useBranchNames,
  useDeleteHolidayCalendarMutation,
  useDeleteHolidayMutation,
  useDeleteOvertimeRuleMutation,
  useHolidayAbilities,
  useHolidayCalendarAbilities,
  useHolidayCalendarListQuery,
  useHolidayCalendarNames,
  useHolidayListQuery,
  useOvertimeRuleAbilities,
  useOvertimeRuleListQuery,
} from "../attendance-api.js"
import { HolidayCalendarView } from "../components/index.js"
import {
  ATTENDANCE_DAY_TYPES,
  ATTENDANCE_STATUSES,
} from "../types.js"
import type {
  AttendanceStatusScope,
  HolidayCalendarDto,
  HolidayDto,
  OvertimeRuleDto,
  OvertimeRuleScope,
  TimesheetMonth,
} from "../types.js"
import {
  createHolidayCalendarColumns,
  type HolidayCalendarColumnsCopy,
} from "./holiday-calendar-columns.js"
import { HolidayCalendarMobileCard } from "./holiday-calendar-mobile-card.js"
import {
  createHolidayColumns,
  type HolidayColumnsCopy,
} from "./holiday-columns.js"
import { HolidayMobileCard } from "./holiday-mobile-card.js"
import {
  createOvertimeRuleColumns,
  type OvertimeRuleColumnsCopy,
} from "./overtime-rule-columns.js"
import { OvertimeRuleMobileCard } from "./overtime-rule-mobile-card.js"

const CALENDAR_SCOPES: readonly AttendanceStatusScope[] = [
  "all",
  ...ATTENDANCE_STATUSES,
]
const RULE_SCOPES: readonly OvertimeRuleScope[] = [
  "all",
  ...ATTENDANCE_DAY_TYPES,
]

export type HolidayListProps = {
  orgId: string
  /** The route decides how to navigate to the holiday page. */
  onViewHoliday: (holidayId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// The month calendar sits on top of the holidays tab; calendars and
// overtime rules live here as tabs (no routes of their own), gated by
// their list permissions.
export function HolidayList({ orgId, onViewHoliday }: HolidayListProps) {
  const { t, i18n } = useTranslation("attendance")

  /* state */
  const [tab, setTab] = useState<"holidays" | "calendars" | "rules">(
    "holidays",
  )
  const [calendarScope, setCalendarScope] =
    useState<AttendanceStatusScope>("all")
  const [ruleScope, setRuleScope] = useState<OvertimeRuleScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [calendarPagination, setCalendarPagination] =
    useState<PaginationState>({ pageIndex: 0, pageSize: 20 })
  const [rulePagination, setRulePagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [calendarMonth, setCalendarMonth] = useState<TimesheetMonth>(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  })
  const [holidayToEdit, setHolidayToEdit] = useState<HolidayDto | null>(null)
  const [holidayToDelete, setHolidayToDelete] = useState<HolidayDto | null>(
    null,
  )
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [calendarToEdit, setCalendarToEdit] =
    useState<HolidayCalendarDto | null>(null)
  const [calendarToDelete, setCalendarToDelete] =
    useState<HolidayCalendarDto | null>(null)
  const [calendarDeleteError, setCalendarDeleteError] = useState<
    string | null
  >(null)
  const [ruleToEdit, setRuleToEdit] = useState<OvertimeRuleDto | null>(null)
  const [ruleToDelete, setRuleToDelete] = useState<OvertimeRuleDto | null>(
    null,
  )
  const [ruleDeleteError, setRuleDeleteError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )
  const resetCalendarPage = useCallback(
    () => setCalendarPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )
  const resetRulePage = useCallback(
    () => setRulePagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { holidays, total, isLoading, isError, error, refetch } = useHolidayListQuery(
    orgId,
    {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      search,
    },
  )
  const calendarHolidaysQuery = useHolidayListQuery(orgId, {
    page: 1,
    pageSize: ATTENDANCE_MAX_PAGE_SIZE,
    search: "",
    dateFrom: monthStart(calendarMonth.year, calendarMonth.month),
    dateTo: monthEnd(calendarMonth.year, calendarMonth.month),
  })
  const calendarsQuery = useHolidayCalendarListQuery(orgId, {
    page: calendarPagination.pageIndex + 1,
    pageSize: calendarPagination.pageSize,
    scope: calendarScope,
    search,
  })
  const rulesQuery = useOvertimeRuleListQuery(orgId, {
    page: rulePagination.pageIndex + 1,
    pageSize: rulePagination.pageSize,
    scope: ruleScope,
    search,
  })
  const abilities = useHolidayAbilities(orgId)
  const calendarAbilities = useHolidayCalendarAbilities(orgId)
  const ruleAbilities = useOvertimeRuleAbilities(orgId)
  const { getStatusLabel, getDayTypeLabel, getWeekdayLabel } =
    useAttendanceLabels()
  const { getHolidayCalendarName } = useHolidayCalendarNames(orgId)
  const { getBranchName } = useBranchNames(orgId)
  const deleteMutation = useDeleteHolidayMutation(orgId)
  const deleteCalendarMutation = useDeleteHolidayCalendarMutation(orgId)
  const deleteRuleMutation = useDeleteOvertimeRuleMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && holidays.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, holidays.length, pagination.pageIndex])
  useEffect(() => {
    if (
      !calendarsQuery.isLoading &&
      calendarsQuery.calendars.length === 0 &&
      calendarPagination.pageIndex > 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCalendarPagination((c) => ({
        ...c,
        pageIndex: c.pageIndex - 1,
      }))
    }
  }, [
    calendarsQuery.isLoading,
    calendarsQuery.calendars.length,
    calendarPagination.pageIndex,
  ])
  useEffect(() => {
    if (
      !rulesQuery.isLoading &&
      rulesQuery.rules.length === 0 &&
      rulePagination.pageIndex > 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRulePagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [rulesQuery.isLoading, rulesQuery.rules.length, rulePagination.pageIndex])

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

  /* row actions: view → edit → delete (destructive, separated) */
  const getHolidayActions = useCallback(
    (holiday: HolidayDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewHoliday(holiday.id),
        },
      ]
      if (abilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setHolidayToEdit(holiday),
        })
      }
      if (abilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setHolidayToDelete(holiday),
        })
      }
      return actions
    },
    [t, onViewHoliday, abilities.canUpdate, abilities.canDelete],
  )

  const getCalendarActions = useCallback(
    (calendar: HolidayCalendarDto): RowAction[] => {
      const actions: RowAction[] = []
      const allowed = allowedAttendanceResourceActions(calendar.status)
      if (calendarAbilities.canUpdate && allowed.canEdit) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setCalendarToEdit(calendar),
        })
      }
      if (calendarAbilities.canDelete && allowed.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setCalendarToDelete(calendar),
        })
      }
      return actions
    },
    [t, calendarAbilities.canUpdate, calendarAbilities.canDelete],
  )

  const getRuleActions = useCallback(
    (rule: OvertimeRuleDto): RowAction[] => {
      const actions: RowAction[] = []
      if (ruleAbilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setRuleToEdit(rule),
        })
      }
      if (ruleAbilities.canDelete) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          variant: "destructive",
          separatorBefore: true,
          onSelect: () => setRuleToDelete(rule),
        })
      }
      return actions
    },
    [t, ruleAbilities.canUpdate, ruleAbilities.canDelete],
  )

  /* columns + tables */
  const holidayColumnsCopy: HolidayColumnsCopy = useMemo(
    () => ({
      name: t("holiday.table.name"),
      calendar: t("holiday.table.calendar"),
      date: t("holiday.table.date"),
      paid: t("holiday.table.paid"),
      created: t("holiday.table.created"),
      actions: t("holiday.table.actions"),
      actionsFor: (name) => t("holiday.table.actionsFor", { name }),
      getCalendarName: getHolidayCalendarName,
      unknownCalendar: t("holiday.table.unknownCalendar"),
      paidYes: t("labels.yes"),
      paidNo: t("labels.no"),
      formatDate,
    }),
    [t, getHolidayCalendarName, formatDate],
  )

  const holidayColumns = useMemo(
    () =>
      createHolidayColumns({ copy: holidayColumnsCopy, getActions: getHolidayActions }),
    [holidayColumnsCopy, getHolidayActions],
  )

  const holidayTable = useDataTable<HolidayDto>({
    data: holidays,
    columns: holidayColumns,
    getRowId: (holiday) => holiday.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const holidayPaginationProps = getTablePaginationProps(holidayTable)

  const calendarColumnsCopy: HolidayCalendarColumnsCopy = useMemo(
    () => ({
      name: t("holidayCalendar.table.name"),
      code: t("holidayCalendar.table.code"),
      branch: t("holidayCalendar.table.branch"),
      status: t("holidayCalendar.table.status"),
      created: t("holidayCalendar.table.created"),
      actions: t("holidayCalendar.table.actions"),
      actionsFor: (name) => t("holidayCalendar.table.actionsFor", { name }),
      getStatusLabel,
      getBranchName,
      unknownBranch: t("holidayCalendar.table.unknownBranch"),
      wholeOrganization: t("holidayCalendar.table.wholeOrganization"),
      formatDate,
    }),
    [t, getStatusLabel, getBranchName, formatDate],
  )

  const calendarColumns = useMemo(
    () =>
      createHolidayCalendarColumns({
        copy: calendarColumnsCopy,
        getActions: getCalendarActions,
      }),
    [calendarColumnsCopy, getCalendarActions],
  )

  const calendarTable = useDataTable<HolidayCalendarDto>({
    data: calendarsQuery.calendars,
    columns: calendarColumns,
    getRowId: (calendar) => calendar.id,
    manual: true,
    rowCount: calendarsQuery.total,
    pagination: calendarPagination,
    onPaginationChange: setCalendarPagination,
  })
  const calendarPaginationProps = getTablePaginationProps(calendarTable)

  const ruleColumnsCopy: OvertimeRuleColumnsCopy = useMemo(
    () => ({
      dayType: t("overtimeRule.table.dayType"),
      multiplier: t("overtimeRule.table.multiplier"),
      dailyCapMinutes: t("overtimeRule.table.dailyCapMinutes"),
      monthlyCapMinutes: t("overtimeRule.table.monthlyCapMinutes"),
      effectiveFrom: t("overtimeRule.table.effectiveFrom"),
      effectiveTo: t("overtimeRule.table.effectiveTo"),
      created: t("overtimeRule.table.created"),
      actions: t("overtimeRule.table.actions"),
      actionsFor: (name) => t("overtimeRule.table.actionsFor", { name }),
      getDayTypeLabel,
      formatDate,
    }),
    [t, getDayTypeLabel, formatDate],
  )

  const ruleColumns = useMemo(
    () =>
      createOvertimeRuleColumns({
        copy: ruleColumnsCopy,
        getActions: getRuleActions,
      }),
    [ruleColumnsCopy, getRuleActions],
  )

  const ruleTable = useDataTable<OvertimeRuleDto>({
    data: rulesQuery.rules,
    columns: ruleColumns,
    getRowId: (rule) => rule.id,
    manual: true,
    rowCount: rulesQuery.total,
    pagination: rulePagination,
    onPaginationChange: setRulePagination,
  })
  const rulePaginationProps = getTablePaginationProps(ruleTable)

  const paginationCopy = useMemo<DataTablePaginationCopy>(
    () => ({
      navLabel: t("pagination.nav"),
      previous: t("pagination.previous"),
      next: t("pagination.next"),
      rowsPerPage: t("pagination.rowsPerPage"),
      summary: ({ from, to, total: count }) =>
        t("pagination.summary", { from, to, total: count }),
      pageOf: (page, pageCount) => t("pagination.pageOf", { page, pageCount }),
      pageLabel: (page) => t("pagination.goTo", { page }),
    }),
    [t],
  )

  /* delete */
  const closeDeleteDialog = () => {
    setHolidayToDelete(null)
    setDeleteError(null)
  }
  const handleDeleteHoliday = async () => {
    if (!holidayToDelete) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        holidayId: holidayToDelete.id,
      })
      closeDeleteDialog()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }
  const closeCalendarDeleteDialog = () => {
    setCalendarToDelete(null)
    setCalendarDeleteError(null)
  }
  const handleDeleteCalendar = async () => {
    if (!calendarToDelete) return
    setCalendarDeleteError(null)
    try {
      await deleteCalendarMutation.mutateAsync({
        orgId,
        calendarId: calendarToDelete.id,
      })
      closeCalendarDeleteDialog()
    } catch (e) {
      setCalendarDeleteError(parseApiError(e).message || null)
    }
  }
  const closeRuleDeleteDialog = () => {
    setRuleToDelete(null)
    setRuleDeleteError(null)
  }
  const handleDeleteRule = async () => {
    if (!ruleToDelete) return
    setRuleDeleteError(null)
    try {
      await deleteRuleMutation.mutateAsync({
        orgId,
        ruleId: ruleToDelete.id,
      })
      closeRuleDeleteDialog()
    } catch (e) {
      setRuleDeleteError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("holiday.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("holiday.list.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("holiday.list.resourceTabs.aria")}
        value={tab}
        onValueChange={(value) => {
          if (
            value === "holidays" ||
            value === "calendars" ||
            value === "rules"
          )
            setTab(value)
        }}
        tabs={[
          { value: "holidays", label: t("holiday.list.resourceTabs.holidays") },
          ...(calendarAbilities.canList
            ? [
                {
                  value: "calendars" as const,
                  label: t("holiday.list.resourceTabs.calendars"),
                },
              ]
            : []),
          ...(ruleAbilities.canList
            ? [
                {
                  value: "rules" as const,
                  label: t("holiday.list.resourceTabs.overtimeRules"),
                },
              ]
            : []),
        ]}
      />

      {tab === "calendars" ? (
        <>
          <DataTableViewTabs
            ariaLabel={t("holidayCalendar.list.tabs.aria")}
            value={calendarScope}
            onValueChange={(value) => {
              const next = CALENDAR_SCOPES.find((item) => item === value)
              if (!next) return
              setCalendarScope(next)
              resetCalendarPage()
            }}
            tabs={CALENDAR_SCOPES.map((item) => ({
              value: item,
              label:
                item === "all"
                  ? t("holidayCalendar.list.tabs.all")
                  : t(`holidayCalendar.list.tabs.${item}`),
            }))}
          />

          <DataTableToolbar
            search={
              <DataTableSearch
                value={search}
                onChange={(next) => {
                  setSearch(next)
                  resetCalendarPage()
                }}
                placeholder={t("holidayCalendar.list.search.placeholder")}
                clearLabel={t("holidayCalendar.list.search.clear")}
              />
            }
            actions={
              calendarAbilities.canCreate ? (
                <HolidayCalendarButton orgId={orgId} />
              ) : null
            }
          />

          <DataTable
            table={calendarTable}
            isLoading={calendarsQuery.isLoading}
            error={calendarsQuery.isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={calendarsQuery.error}
                onRetry={() => calendarsQuery.refetch()}
                testId="holiday-calendar-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={calendarsQuery.error}
                onRetry={() => calendarsQuery.refetch()}
                testId="holiday-calendar-list-stale-error"
                variant="banner"
              />
            }
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("holidayCalendar.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("holidayCalendar.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <HolidayCalendarMobileCard
                calendar={row.original}
                copy={{
                  codeLabel: t("holidayCalendar.table.code"),
                  branchLabel: t("holidayCalendar.table.branch"),
                  createdLabel: t("holidayCalendar.table.created"),
                  getStatusLabel,
                  getBranchName,
                  unknownBranch: t("holidayCalendar.table.unknownBranch"),
                  wholeOrganization: t(
                    "holidayCalendar.table.wholeOrganization",
                  ),
                  formatDate,
                }}
                actions={getCalendarActions(row.original)}
                actionsTriggerLabel={t("holidayCalendar.table.actionsFor", {
                  name: getHolidayCalendarDisplayName(row.original),
                })}
              />
            )}
            footer={
              <DataTablePagination
                {...calendarPaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {calendarToEdit ? (
            <HolidayCalendarDialog
              orgId={orgId}
              calendarId={calendarToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setCalendarToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={calendarToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeCalendarDeleteDialog()
            }}
            title={t("holidayCalendar.delete.title")}
            description={
              calendarDeleteError ??
              t("holidayCalendar.delete.description", {
                name: calendarToDelete
                  ? getHolidayCalendarDisplayName(calendarToDelete)
                  : "",
              })
            }
            confirmLabel={t("actions.delete")}
            cancelLabel={t("actions.cancel")}
            isLoading={deleteCalendarMutation.isPending}
            onConfirm={handleDeleteCalendar}
          />
        </>
      ) : tab === "rules" ? (
        <>
          <DataTableViewTabs
            ariaLabel={t("overtimeRule.list.tabs.aria")}
            value={ruleScope}
            onValueChange={(value) => {
              const next = RULE_SCOPES.find((item) => item === value)
              if (!next) return
              setRuleScope(next)
              resetRulePage()
            }}
            tabs={RULE_SCOPES.map((item) => ({
              value: item,
              label:
                item === "all"
                  ? t("overtimeRule.list.tabs.all")
                  : t(`overtimeRule.list.tabs.${item}`),
            }))}
          />

          <DataTableToolbar
            search={
              <DataTableSearch
                value={search}
                onChange={(next) => {
                  setSearch(next)
                  resetRulePage()
                }}
                placeholder={t("overtimeRule.list.search.placeholder")}
                clearLabel={t("overtimeRule.list.search.clear")}
              />
            }
            actions={
              ruleAbilities.canCreate ? (
                <OvertimeRuleButton orgId={orgId} />
              ) : null
            }
          />

          <DataTable
            table={ruleTable}
            isLoading={rulesQuery.isLoading}
            error={rulesQuery.isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={rulesQuery.error}
                onRetry={() => rulesQuery.refetch()}
                testId="overtime-rule-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={rulesQuery.error}
                onRetry={() => rulesQuery.refetch()}
                testId="overtime-rule-list-stale-error"
                variant="banner"
              />
            }
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("overtimeRule.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("overtimeRule.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <OvertimeRuleMobileCard
                rule={row.original}
                copy={{
                  dailyCapLabel: t("overtimeRule.table.dailyCapMinutes"),
                  monthlyCapLabel: t("overtimeRule.table.monthlyCapMinutes"),
                  effectiveFromLabel: t("overtimeRule.table.effectiveFrom"),
                  effectiveToLabel: t("overtimeRule.table.effectiveTo"),
                  createdLabel: t("overtimeRule.table.created"),
                  getDayTypeLabel,
                  formatDate,
                }}
                actions={getRuleActions(row.original)}
                actionsTriggerLabel={t("overtimeRule.table.actionsFor", {
                  name: getOvertimeRuleDisplayName(row.original),
                })}
              />
            )}
            footer={
              <DataTablePagination
                {...rulePaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {ruleToEdit ? (
            <OvertimeRuleDialog
              orgId={orgId}
              ruleId={ruleToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setRuleToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={ruleToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeRuleDeleteDialog()
            }}
            title={t("overtimeRule.delete.title")}
            description={
              ruleDeleteError ?? t("overtimeRule.delete.description")
            }
            confirmLabel={t("actions.delete")}
            cancelLabel={t("actions.cancel")}
            isLoading={deleteRuleMutation.isPending}
            onConfirm={handleDeleteRule}
          />
        </>
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
            <HolidayCalendarView
              month={calendarMonth}
              holidays={calendarHolidaysQuery.holidays}
              isLoading={calendarHolidaysQuery.isLoading}
              onMonthChange={setCalendarMonth}
              copy={{
                monthLabel: t("timesheet.monthLabel"),
                previousMonth: t("timesheet.previousMonth"),
                nextMonth: t("timesheet.nextMonth"),
                empty: t("holiday.list.noHolidaysInMonth"),
                loading: t("holiday.list.calendarLoading"),
                getWeekdayLabel,
              }}
            />
            {calendarHolidaysQuery.isError ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {parseApiError(calendarHolidaysQuery.error).message}
              </p>
            ) : null}
          </div>

          <DataTableToolbar
            search={
              <DataTableSearch
                value={search}
                onChange={(next) => {
                  setSearch(next)
                  resetPage()
                }}
                placeholder={t("holiday.list.search.placeholder")}
                clearLabel={t("holiday.list.search.clear")}
              />
            }
            actions={
              abilities.canCreate ? <HolidayButton orgId={orgId} /> : null
            }
          />

          <DataTable
            table={holidayTable}
            isLoading={isLoading}
            error={isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="holiday-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="holiday-list-stale-error"
                variant="banner"
              />
            }
            onRowClick={(holiday) => onViewHoliday(holiday.id)}
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("holiday.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("holiday.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <HolidayMobileCard
                holiday={row.original}
                copy={{
                  calendarLabel: t("holiday.table.calendar"),
                  dateLabel: t("holiday.table.date"),
                  paidLabel: t("holiday.table.paid"),
                  createdLabel: t("holiday.table.created"),
                  getCalendarName: getHolidayCalendarName,
                  unknownCalendar: t("holiday.table.unknownCalendar"),
                  paidYes: t("labels.yes"),
                  paidNo: t("labels.no"),
                  formatDate,
                }}
                actions={getHolidayActions(row.original)}
                actionsTriggerLabel={t("holiday.table.actionsFor", {
                  name: getHolidayDisplayName(row.original),
                })}
                onClick={() => onViewHoliday(row.original.id)}
              />
            )}
            footer={
              <DataTablePagination
                {...holidayPaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {holidayToEdit ? (
            <HolidayDialog
              orgId={orgId}
              holidayId={holidayToEdit.id}
              open
              onOpenChange={(open) => {
                if (!open) setHolidayToEdit(null)
              }}
            />
          ) : null}

          <ConfirmDialog
            open={holidayToDelete !== null}
            onOpenChange={(open) => {
              if (!open) closeDeleteDialog()
            }}
            title={t("holiday.delete.title")}
            description={
              deleteError ??
              t("holiday.delete.description", {
                name: holidayToDelete
                  ? getHolidayDisplayName(holidayToDelete)
                  : "",
              })
            }
            confirmLabel={t("actions.delete")}
            cancelLabel={t("actions.cancel")}
            isLoading={deleteMutation.isPending}
            onConfirm={handleDeleteHoliday}
          />
        </>
      )}
    </div>
  )
}
