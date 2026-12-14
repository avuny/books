import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { ChevronLeft, ChevronRight, Eye, LogOut, NotebookPen, Scale } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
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
import { AsyncCombobox } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  allowedAttendanceCorrectionActions,
  allowedAttendanceRecordActions,
} from "../lib/attendance-transitions.js"
import {
  getCorrectionDisplayName,
  getRecordDisplayName,
} from "../lib/attendance-preview.js"
import {
  isoToTimeOfDay,
  monthKey,
  shiftMonth,
  todayIsoDate,
} from "../lib/attendance-dates.js"
import { useAttendanceLabels } from "../lib/use-attendance-labels.js"
import {
  ClockInButton,
  ClockOutButton,
  ClockOutDialog,
  CorrectionDialog,
  DecideCorrectionDialog,
} from "../forms/index.js"
import {
  useAttendanceAbilities,
  useAttendanceCorrectionListQuery,
  useAttendanceEmployeeNames,
  useAttendanceEmployeeOptionsSource,
  useAttendanceRecordListQuery,
  useTimesheetQuery,
} from "../attendance-api.js"
import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy.js"
import { TimesheetGrid } from "../components/index.js"
import {
  ATTENDANCE_CORRECTION_STATUSES,
  ATTENDANCE_RECORD_STATUSES,
} from "../types.js"
import type {
  AttendanceCorrectionDto,
  AttendanceCorrectionScope,
  AttendanceRecordDto,
  AttendanceRecordScope,
  TimesheetMonth,
} from "../types.js"
import {
  createAttendanceColumns,
  type AttendanceColumnsCopy,
} from "./attendance-columns.js"
import { AttendanceMobileCard } from "./attendance-mobile-card.js"
import {
  createCorrectionColumns,
  type CorrectionColumnsCopy,
} from "./correction-columns.js"
import { CorrectionMobileCard } from "./correction-mobile-card.js"

const RECORD_SCOPES: readonly AttendanceRecordScope[] = [
  "all",
  ...ATTENDANCE_RECORD_STATUSES,
]
const CORRECTION_SCOPES: readonly AttendanceCorrectionScope[] = [
  "all",
  ...ATTENDANCE_CORRECTION_STATUSES,
]

export type AttendanceListProps = {
  orgId: string
  /** The route decides how to navigate to the record page. */
  onViewRecord: (recordId: string) => void
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// The Today board sits on top; records, the monthly timesheet and
// corrections live here as tabs (no routes of their own).
export function AttendanceList({ orgId, onViewRecord }: AttendanceListProps) {
  const { t } = useTranslation("attendance")

  /* state */
  const [tab, setTab] = useState<"records" | "timesheet" | "corrections">(
    "records",
  )
  const [scope, setScope] = useState<AttendanceRecordScope>("all")
  const [correctionScope, setCorrectionScope] =
    useState<AttendanceCorrectionScope>("all")
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [correctionPagination, setCorrectionPagination] =
    useState<PaginationState>({ pageIndex: 0, pageSize: 20 })
  const [timesheetMonth, setTimesheetMonth] = useState<TimesheetMonth>(
    () => {
      const now = new Date()
      return { year: now.getFullYear(), month: now.getMonth() + 1 }
    },
  )
  const [todayEmployeeId, setTodayEmployeeId] = useState<string | null>(null)
  const [todayWorkDate, setTodayWorkDate] = useState(() => todayIsoDate())
  const [recordToClockOut, setRecordToClockOut] =
    useState<AttendanceRecordDto | null>(null)
  const [recordToCorrect, setRecordToCorrect] =
    useState<AttendanceRecordDto | null>(null)
  const [correctionToDecide, setCorrectionToDecide] =
    useState<AttendanceCorrectionDto | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )
  const resetCorrectionPage = useCallback(
    () => setCorrectionPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { records, total, isLoading, isError, error, refetch } =
    useAttendanceRecordListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const timesheet = useTimesheetQuery(orgId, timesheetMonth)
  const correctionsQuery = useAttendanceCorrectionListQuery(orgId, {
    page: correctionPagination.pageIndex + 1,
    pageSize: correctionPagination.pageSize,
    scope: correctionScope,
    search,
  })
  // The open record for the Today board's employee + work date.
  const openRecordQuery = useAttendanceRecordListQuery(orgId, {
    page: 1,
    pageSize: 1,
    scope: "OPEN",
    search: "",
    employeeId: todayEmployeeId ?? undefined,
    workDateFrom: todayWorkDate,
    workDateTo: todayWorkDate,
  })
  const openRecord = todayEmployeeId
    ? (openRecordQuery.records[0] ?? null)
    : null
  const abilities = useAttendanceAbilities(orgId)
  const { getRecordStatusLabel, getCorrectionStatusLabel, getSourceLabel } =
    useAttendanceLabels()
  const { getEmployeeName } = useAttendanceEmployeeNames(orgId)
  const employeeSource = useAttendanceEmployeeOptionsSource(orgId)
  const comboboxCopy = useAsyncComboboxCopy()

  // Deleting is impossible for records, but a filter can still leave an
  // empty page: step back.
  useEffect(() => {
    if (!isLoading && records.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, records.length, pagination.pageIndex])
  useEffect(() => {
    if (
      !correctionsQuery.isLoading &&
      correctionsQuery.corrections.length === 0 &&
      correctionPagination.pageIndex > 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCorrectionPagination((c) => ({
        ...c,
        pageIndex: c.pageIndex - 1,
      }))
    }
  }, [
    correctionsQuery.isLoading,
    correctionsQuery.corrections.length,
    correctionPagination.pageIndex,
  ])

  const stepTimesheetMonth = useCallback(
    (delta: -1 | 1) => {
      const key = shiftMonth(
        monthKey(timesheetMonth.year, timesheetMonth.month),
        delta,
      )
      setTimesheetMonth({
        year: Number(key.slice(0, 4)),
        month: Number(key.slice(5, 7)),
      })
    },
    [timesheetMonth],
  )

  /* row actions: view → clock out → request correction */
  const getRecordActions = useCallback(
    (record: AttendanceRecordDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewRecord(record.id),
        },
      ]
      const allowed = allowedAttendanceRecordActions(record.status)
      if (abilities.attendance.canCreate && allowed.canClockOut) {
        actions.push({
          id: "clock-out",
          label: t("actions.clockOut"),
          icon: <LogOut className="size-4" aria-hidden />,
          onSelect: () => setRecordToClockOut(record),
        })
      }
      if (
        abilities.correction.canCreate &&
        allowed.canRequestCorrection
      ) {
        actions.push({
          id: "request-correction",
          label: t("actions.requestCorrection"),
          icon: <NotebookPen className="size-4" aria-hidden />,
          onSelect: () => setRecordToCorrect(record),
        })
      }
      return actions
    },
    [
      t,
      onViewRecord,
      abilities.attendance.canCreate,
      abilities.correction.canCreate,
    ],
  )

  const getCorrectionActions = useCallback(
    (correction: AttendanceCorrectionDto): RowAction[] => {
      const actions: RowAction[] = []
      const allowed = allowedAttendanceCorrectionActions(correction.status)
      if (abilities.correction.canApproveCorrection && allowed.canDecide) {
        actions.push({
          id: "decide",
          label: t("correction.decide.title"),
          icon: <Scale className="size-4" aria-hidden />,
          onSelect: () => setCorrectionToDecide(correction),
        })
      }
      return actions
    },
    [t, abilities.correction.canApproveCorrection],
  )

  /* columns + tables */
  const recordColumnsCopy: AttendanceColumnsCopy = useMemo(
    () => ({
      employee: t("record.table.employee"),
      workDate: t("record.table.workDate"),
      checkIn: t("record.table.checkIn"),
      checkOut: t("record.table.checkOut"),
      source: t("record.table.source"),
      status: t("record.table.status"),
      lateMinutes: t("record.table.lateMinutes"),
      earlyMinutes: t("record.table.earlyMinutes"),
      workedMinutes: t("record.table.workedMinutes"),
      overtimeMinutes: t("record.table.overtimeMinutes"),
      actions: t("record.table.actions"),
      actionsFor: (name) => t("record.table.actionsFor", { name }),
      getEmployeeName,
      unknownEmployee: t("record.table.unknownEmployee"),
      getSourceLabel,
      getRecordStatusLabel,
    }),
    [t, getEmployeeName, getSourceLabel, getRecordStatusLabel],
  )

  const recordColumns = useMemo(
    () => createAttendanceColumns({ copy: recordColumnsCopy, getActions: getRecordActions }),
    [recordColumnsCopy, getRecordActions],
  )

  const recordTable = useDataTable<AttendanceRecordDto>({
    data: records,
    columns: recordColumns,
    getRowId: (record) => record.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const recordPaginationProps = getTablePaginationProps(recordTable)

  const correctionColumnsCopy: CorrectionColumnsCopy = useMemo(
    () => ({
      employee: t("correction.table.employee"),
      workDate: t("correction.table.workDate"),
      reason: t("correction.table.reason"),
      requestedBy: t("correction.table.requestedBy"),
      decidedBy: t("correction.table.decidedBy"),
      status: t("correction.table.status"),
      actions: t("correction.table.actions"),
      actionsFor: (name) => t("correction.table.actionsFor", { name }),
      getEmployeeName,
      unknownEmployee: t("record.table.unknownEmployee"),
      getCorrectionStatusLabel,
    }),
    [t, getEmployeeName, getCorrectionStatusLabel],
  )

  const correctionColumns = useMemo(
    () =>
      createCorrectionColumns({
        orgId,
        copy: correctionColumnsCopy,
        getActions: getCorrectionActions,
      }),
    [orgId, correctionColumnsCopy, getCorrectionActions],
  )

  const correctionTable = useDataTable<AttendanceCorrectionDto>({
    data: correctionsQuery.corrections,
    columns: correctionColumns,
    getRowId: (correction) => correction.id,
    manual: true,
    rowCount: correctionsQuery.total,
    pagination: correctionPagination,
    onPaginationChange: setCorrectionPagination,
  })
  const correctionPaginationProps = getTablePaginationProps(correctionTable)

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

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("record.list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("record.list.description")}
        </p>
      </div>

      {/* Today board: clock employees in and out for one work date. */}
      <section
        aria-label={t("today.title")}
        className="rounded-lg border border-border bg-card p-5 text-card-foreground"
      >
        <h2 className="text-base font-semibold text-foreground">
          {t("today.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("today.description")}
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="today-employee">
              {t("fields.employee.label")}
            </FieldLabel>
            <AsyncCombobox
              id="today-employee"
              value={todayEmployeeId}
              onValueChange={(id) => setTodayEmployeeId(id)}
              source={employeeSource}
              copy={comboboxCopy}
              placeholder={t("today.selectEmployee")}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="today-work-date">
              {t("fields.workDate.label")}
            </FieldLabel>
            <Input
              id="today-work-date"
              type="date"
              value={todayWorkDate}
              onChange={(e) => setTodayWorkDate(e.target.value)}
            />
          </Field>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t("today.workDateNote")}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!todayEmployeeId ? (
            <p className="text-sm text-muted-foreground">
              {t("today.selectEmployee")}
            </p>
          ) : openRecord ? (
            <>
              <p className="text-sm text-foreground">
                {t("today.openRecord")} ·{" "}
                {t("today.checkedInAt", {
                  time: isoToTimeOfDay(openRecord.checkInAt),
                })}
              </p>
              {abilities.attendance.canCreate ? (
                <ClockOutButton
                  orgId={orgId}
                  recordId={openRecord.id}
                  workDate={openRecord.workDate}
                />
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => onViewRecord(openRecord.id)}
              >
                {t("actions.view")}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {t("today.noOpenRecord")}
              </p>
              {abilities.attendance.canCreate ? (
                <ClockInButton
                  orgId={orgId}
                  initialEmployeeId={todayEmployeeId}
                  initialWorkDate={todayWorkDate}
                />
              ) : null}
            </>
          )}
        </div>
      </section>

      {abilities.correction.canList ? (
        <DataTableViewTabs
          ariaLabel={t("record.list.resourceTabs.aria")}
          value={tab}
          onValueChange={(value) => {
            if (
              value === "records" ||
              value === "timesheet" ||
              value === "corrections"
            )
              setTab(value)
          }}
          tabs={[
            {
              value: "records",
              label: t("record.list.resourceTabs.records"),
            },
            {
              value: "timesheet",
              label: t("record.list.resourceTabs.timesheet"),
            },
            {
              value: "corrections",
              label: t("record.list.resourceTabs.corrections"),
            },
          ]}
        />
      ) : null}

      {tab === "timesheet" ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                {t("timesheet.title")}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t("timesheet.description")}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("timesheet.previousMonth")}
                onClick={() => stepTimesheetMonth(-1)}
              >
                <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
              </Button>
              <p
                className="text-sm font-medium tabular-nums"
                aria-label={t("timesheet.monthLabel")}
              >
                {monthKey(timesheetMonth.year, timesheetMonth.month)}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("timesheet.nextMonth")}
                onClick={() => stepTimesheetMonth(1)}
              >
                <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
              </Button>
            </div>
          </div>
          {timesheet.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {parseApiError(timesheet.error).message}
            </p>
          ) : (
            <TimesheetGrid
              month={timesheetMonth}
              records={timesheet.records}
              total={timesheet.total}
              isLoading={timesheet.isLoading}
              copy={{
                employee: t("timesheet.employee"),
                daysPresent: t("timesheet.daysPresent"),
                totalWorked: t("timesheet.totalWorked"),
                totalOvertime: t("timesheet.totalOvertime"),
                totalLate: t("timesheet.totalLate"),
                empty: t("timesheet.empty"),
                loading: t("timesheet.loading"),
                truncated: (shown, totalCount) =>
                  t("timesheet.truncated", { shown, total: totalCount }),
                getRecordStatusLabel,
                getEmployeeName,
                unknownEmployee: t("record.table.unknownEmployee"),
              }}
            />
          )}
        </>
      ) : tab === "corrections" ? (
        <>
          <DataTableViewTabs
            ariaLabel={t("correction.list.tabs.aria")}
            value={correctionScope}
            onValueChange={(value) => {
              const next = CORRECTION_SCOPES.find((item) => item === value)
              if (!next) return
              setCorrectionScope(next)
              resetCorrectionPage()
            }}
            tabs={CORRECTION_SCOPES.map((item) => ({
              value: item,
              label:
                item === "all"
                  ? t("correction.list.tabs.all")
                  : t(`correction.list.tabs.${item}`),
            }))}
          />

          <DataTableToolbar
            search={
              <DataTableSearch
                value={search}
                onChange={(next) => {
                  setSearch(next)
                  resetCorrectionPage()
                }}
                placeholder={t("correction.list.search.placeholder")}
                clearLabel={t("correction.list.search.clear")}
              />
            }
          />

          <DataTable
            table={correctionTable}
            isLoading={correctionsQuery.isLoading}
            error={correctionsQuery.isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={correctionsQuery.error}
                onRetry={() => correctionsQuery.refetch()}
                testId="attendance-correction-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={correctionsQuery.error}
                onRetry={() => correctionsQuery.refetch()}
                testId="attendance-correction-list-stale-error"
                variant="banner"
              />
            }
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("correction.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("correction.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <CorrectionMobileCard
                orgId={orgId}
                correction={row.original}
                copy={{
                  employeeLabel: t("correction.table.employee"),
                  workDateLabel: t("correction.table.workDate"),
                  requestedByLabel: t("correction.table.requestedBy"),
                  decidedByLabel: t("correction.table.decidedBy"),
                  getEmployeeName,
                  unknownEmployee: t("record.table.unknownEmployee"),
                  getCorrectionStatusLabel,
                }}
                actions={getCorrectionActions(row.original)}
                actionsTriggerLabel={t("correction.table.actionsFor", {
                  name: getCorrectionDisplayName(row.original),
                })}
              />
            )}
            footer={
              <DataTablePagination
                {...correctionPaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {correctionToDecide ? (
            <DecideCorrectionDialog
              orgId={orgId}
              correctionId={correctionToDecide.id}
              open
              onOpenChange={(open) => {
                if (!open) setCorrectionToDecide(null)
              }}
            />
          ) : null}
        </>
      ) : (
        <>
          <DataTableViewTabs
            ariaLabel={t("record.list.tabs.aria")}
            value={scope}
            onValueChange={(value) => {
              const next = RECORD_SCOPES.find((item) => item === value)
              if (!next) return
              setScope(next)
              resetPage()
            }}
            tabs={RECORD_SCOPES.map((item) => ({
              value: item,
              label:
                item === "all"
                  ? t("record.list.tabs.all")
                  : t(`record.list.tabs.${item}`),
            }))}
          />

          <DataTableToolbar
            search={
              <DataTableSearch
                value={search}
                onChange={(next) => {
                  setSearch(next)
                  resetPage()
                }}
                placeholder={t("record.list.search.placeholder")}
                clearLabel={t("record.list.search.clear")}
              />
            }
          />

          {!abilities.attendance.canReadAll ? (
            <p className="text-sm text-muted-foreground">
              {t("record.list.scopeNote")}
            </p>
          ) : null}

          <DataTable
            table={recordTable}
            isLoading={isLoading}
            error={isError}
            errorState={
              // A failed fetch is not "nothing here yet" (#1049): say the request
              // failed and offer a retry instead of the empty copy.
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="attendance-record-list-error"
              />
            }
            staleErrorState={
              // The same failure after a successful load: the rows stay, and this strip says
              // they may be stale with the retry that clears it (#1282, #1295).
              <ApiErrorState
                error={error}
                onRetry={() => refetch()}
                testId="attendance-record-list-stale-error"
                variant="banner"
              />
            }
            onRowClick={(record) => onViewRecord(record.id)}
            emptyState={
              <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
                <p className="text-sm font-medium text-foreground">
                  {t("record.empty.title")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("record.empty.description")}
                </p>
              </div>
            }
            renderMobileCard={(row) => (
              <AttendanceMobileCard
                record={row.original}
                copy={{
                  workDateLabel: t("record.table.workDate"),
                  checkInLabel: t("record.table.checkIn"),
                  checkOutLabel: t("record.table.checkOut"),
                  sourceLabel: t("record.table.source"),
                  lateLabel: t("record.table.lateMinutes"),
                  workedLabel: t("record.table.workedMinutes"),
                  overtimeLabel: t("record.table.overtimeMinutes"),
                  getEmployeeName,
                  unknownEmployee: t("record.table.unknownEmployee"),
                  getSourceLabel,
                  getRecordStatusLabel,
                }}
                actions={getRecordActions(row.original)}
                actionsTriggerLabel={t("record.table.actionsFor", {
                  name: getRecordDisplayName(row.original),
                })}
                onClick={() => onViewRecord(row.original.id)}
              />
            )}
            footer={
              <DataTablePagination
                {...recordPaginationProps}
                copy={paginationCopy}
              />
            }
          />

          {recordToClockOut ? (
            <ClockOutDialog
              orgId={orgId}
              recordId={recordToClockOut.id}
              workDate={recordToClockOut.workDate}
              open
              onOpenChange={(open) => {
                if (!open) setRecordToClockOut(null)
              }}
            />
          ) : null}

          {recordToCorrect ? (
            <CorrectionDialog
              orgId={orgId}
              recordId={recordToCorrect.id}
              open
              onOpenChange={(open) => {
                if (!open) setRecordToCorrect(null)
              }}
            />
          ) : null}
        </>
      )}
    </div>
  )
}
