
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableToolbar,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { ApiErrorState } from "@/components/query-error-state"

import { useTrainingLabels } from "../lib/use-training-labels.js"
import { useMandatoryGapsQuery } from "../training-api.js"
import type { MandatoryTrainingGapDto } from "../types.js"
import {
  createMandatoryGapColumns,
  type MandatoryGapColumnsCopy,
} from "./mandatory-gap-columns.js"

export type MandatoryGapsListProps = {
  orgId: string
  /** The route decides how to navigate to the course page. */
  onViewCourse: (courseId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Mandatory gaps (D-TRN-9): active employees with no valid
// certification for a mandatory course, computed server-side.
export function MandatoryGapsList({
  orgId,
  onViewCourse,
  title,
  description,
  emptyTitle,
  emptyDescription,
}: MandatoryGapsListProps) {
  const { t } = useTranslation("training")

  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  const { gaps, total, isLoading, isError, error, refetch } =
    useMandatoryGapsQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      search,
    })
  const { pickName } = useTrainingLabels()

  useEffect(() => {
    if (!isLoading && gaps.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, gaps.length, pagination.pageIndex])

  const getActions = useCallback(
    (gap: MandatoryTrainingGapDto): RowAction[] => [
      {
        id: "view",
        label: t("actions.view"),
        icon: <Eye className="size-4" aria-hidden />,
        onSelect: () => onViewCourse(gap.courseId),
      },
    ],
    [t, onViewCourse],
  )

  const columnsCopy: MandatoryGapColumnsCopy = useMemo(
    () => ({
      code: t("table.code"),
      course: t("table.course"),
      employee: t("table.employee"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getCourseName: (gap) =>
        pickName(gap.courseNameEn, gap.courseNameAr) ?? gap.courseCode,
      unknownEmployee: t("table.unknownEmployee"),
    }),
    [t, pickName],
  )

  const columns = useMemo(
    () => createMandatoryGapColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<MandatoryTrainingGapDto>({
    data: gaps,
    columns,
    getRowId: (gap) => `${gap.courseId}:${gap.employeeId}`,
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
          {title ?? t("list.mandatoryGaps.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.mandatoryGaps.description")}
        </p>
      </div>

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={(next) => {
              setSearch(next)
              resetPage()
            }}
            placeholder={t("list.mandatoryGaps.search.placeholder")}
            clearLabel={t("list.mandatoryGaps.search.clear")}
          />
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
            testId="mandatory-gaps-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="mandatory-gaps-list-stale-error"
            variant="banner"
          />
        }

        onRowClick={(gap) => onViewCourse(gap.courseId)}

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("mandatoryGaps.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("mandatoryGaps.empty.description")}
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

    </div>
  )
}
