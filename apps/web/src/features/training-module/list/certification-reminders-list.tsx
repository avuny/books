
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Play } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
} from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { ApiErrorState } from "@/components/query-error-state"

import { useTrainingLabels } from "../lib/use-training-labels.js"
import {
  useCertificationRemindersQuery,
  useTrainingAbilities,
} from "../training-api.js"
import { CERTIFICATION_REMINDER_STATUSES } from "../types.js"
import type {
  CertificationReminderDto,
  CertificationReminderScope,
  CertificationReminderStatus,
} from "../types.js"
import { RunRemindersDialog } from "../forms/index.js"
import {
  createCertificationReminderColumns,
  type CertificationReminderColumnsCopy,
} from "./certification-reminder-columns.js"

const SCOPES: readonly CertificationReminderScope[] = [
  "all",
  ...CERTIFICATION_REMINDER_STATUSES,
]

export type CertificationRemindersListProps = {
  orgId: string
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: CertificationReminderScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// In-app expiry reminders (AC3, D-TRN-11); the manual run is gated on
// update:hr-certification until a scheduler surface exists.
export function CertificationRemindersList({
  orgId,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: CertificationRemindersListProps) {
  const { t } = useTranslation("training")

  const [scope, setScope] = useState<CertificationReminderScope>(initialScope)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [showRun, setShowRun] = useState(false)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  const { reminders, total, isLoading, isError, error, refetch } =
    useCertificationRemindersQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
    })
  const abilities = useTrainingAbilities(orgId)
  const { getReminderStatusLabel, pickName, formatDate } =
    useTrainingLabels()

  useEffect(() => {
    if (!isLoading && reminders.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, reminders.length, pagination.pageIndex])

  const columnsCopy: CertificationReminderColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      employee: t("table.employee"),
      leadDays: t("table.leadDays"),
      expires: t("table.expires"),
      status: t("table.status"),
      created: t("table.created"),
      getStatusLabel: getReminderStatusLabel,
      getCertificationName: (reminder) =>
        pickName(
          reminder.certificationNameEn,
          reminder.certificationNameAr,
        ) ?? t("table.unknownCourse"),
      formatDate,
      unknownEmployee: t("table.unknownEmployee"),
    }),
    [t, getReminderStatusLabel, pickName, formatDate],
  )

  const columns = useMemo(
    () => createCertificationReminderColumns({ copy: columnsCopy }),
    [columnsCopy],
  )

  const table = useDataTable<CertificationReminderDto>({
    data: reminders,
    columns,
    getRowId: (reminder) => reminder.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.reminders.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.reminders.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("tabs.status.aria")}
        value={scope}
        onValueChange={(value) => {
          const next = SCOPES.find((item) => item === value)
          if (!next) return
          setScope(next)
          resetPage()
        }}
        tabs={SCOPES.map((item) => ({
          value: item,
          label:
            item === "all"
              ? t("tabs.status.all")
              : getReminderStatusLabel(item as CertificationReminderStatus),
        }))}
      />

      <DataTableToolbar
        actions={
          abilities.canRunReminders ? (
            <Button
              type="button"
              onClick={() => setShowRun(true)}
            >
              <Play className="size-4" aria-hidden />
              {t("actions.runReminders")}
            </Button>
          ) : null
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}

        errorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="certification-reminders-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="certification-reminders-list-stale-error"
            variant="banner"
          />
        }

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("reminder.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("reminder.empty.description")}
            </p>
          </div>
        }

      />

      <DataTablePagination
        {...paginationProps}
        copy={{
          navLabel: t("pagination.nav"),
          previous: t("pagination.previous"),
          next: t("pagination.next"),
          rowsPerPage: t("pagination.rowsPerPage"),
          summary: ({ from, to, total: count }) =>
            t("pagination.summary")
              .replace("{from}", String(from))
              .replace("{to}", String(to))
              .replace("{total}", String(count)),
          pageOf: (page, pageCount) =>
            t("pagination.pageOf")
              .replace("{page}", String(page))
              .replace("{pageCount}", String(pageCount)),
          pageLabel: (page) =>
            t("pagination.goTo").replace("{page}", String(page)),
        }}
      />

      <RunRemindersDialog
        orgId={orgId}
        open={showRun}
        onOpenChange={setShowRun}
      />
    </div>
  )
}
