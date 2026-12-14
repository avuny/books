import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  ConfirmDialog,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { allowedOpeningActions } from "../lib/recruitment-transitions.js"
import { useRecruitmentLabels } from "../lib/use-recruitment-labels.js"
import {
  useCloseJobOpeningMutation,
  useDeleteJobOpeningMutation,
  useFillJobOpeningMutation,
  useHoldJobOpeningMutation,
  useJobOpeningListQuery,
  useOpenJobOpeningMutation,
  usePositionNames,
  useRecruitmentAbilities,
} from "../recruitment-api.js"
import { JOB_OPENING_STATUSES } from "../types.js"
import type {
  JobOpeningDto,
  JobOpeningScope,
  JobOpeningStatus,
} from "../types.js"
import { JobOpeningButton } from "../forms/index.js"
import {
  createJobOpeningColumns,
  type JobOpeningColumnsCopy,
} from "./job-opening-columns.js"

const SCOPES: readonly JobOpeningScope[] = ["all", ...JOB_OPENING_STATUSES]

export type JobOpeningListProps = {
  orgId: string
  /** The route decides how to navigate to the opening page. */
  onViewOpening: (jobOpeningId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: JobOpeningScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function JobOpeningList({
  orgId,
  onViewOpening,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: JobOpeningListProps) {
  const { t } = useTranslation("recruitment")

  /* state */
  const [scope, setScope] = useState<JobOpeningScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [openingToEdit, setOpeningToEdit] = useState<JobOpeningDto | null>(null)
  const [openingToDelete, setOpeningToDelete] = useState<JobOpeningDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { openings, total, isLoading, isError, error, refetch } =
    useJobOpeningListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useRecruitmentAbilities(orgId)
  const { getOpeningStatusLabel, formatDate } = useRecruitmentLabels()
  const { getPositionName } = usePositionNames(orgId)
  const deleteMutation = useDeleteJobOpeningMutation(orgId)
  const openMutation = useOpenJobOpeningMutation(orgId)
  const holdMutation = useHoldJobOpeningMutation(orgId)
  const fillMutation = useFillJobOpeningMutation(orgId)
  const closeMutation = useCloseJobOpeningMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && openings.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, openings.length, pagination.pageIndex])

  const describeOpening = useCallback(
    (opening: JobOpeningDto) =>
      getPositionName(opening.positionId) ?? opening.positionId,
    [getPositionName],
  )

  /* row actions: view → lifecycle → edit → delete */
  const getActions = useCallback(
    (opening: JobOpeningDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewOpening(opening.id),
        },
      ]
      const allowed = allowedOpeningActions(opening.status)
      const lifecycle = async (
        mutate: (vars: { orgId: string; openingId: string }) => Promise<unknown>,
      ) => {
        setActionError(null)
        try {
          await mutate({ orgId, openingId: opening.id })
        } catch (e) {
          setActionError(parseApiError(e).message || null)
        }
      }
      if (abilities.canUpdateOpening && allowed.includes("OPEN")) {
        actions.push({
          id: "open",
          label: t("actions.open"),
          onSelect: () => lifecycle(openMutation.mutateAsync),
        })
      }
      if (abilities.canUpdateOpening && allowed.includes("ON_HOLD")) {
        actions.push({
          id: "hold",
          label: t("actions.hold"),
          onSelect: () => lifecycle(holdMutation.mutateAsync),
        })
      }
      if (abilities.canUpdateOpening && allowed.includes("FILLED")) {
        actions.push({
          id: "fill",
          label: t("actions.fill"),
          onSelect: () => lifecycle(fillMutation.mutateAsync),
        })
      }
      if (abilities.canUpdateOpening && allowed.includes("CLOSED")) {
        actions.push({
          id: "close",
          label: t("actions.close"),
          onSelect: () => lifecycle(closeMutation.mutateAsync),
        })
      }
      if (abilities.canUpdateOpening && opening.status === "DRAFT") {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setOpeningToEdit(opening),
        })
      }
      if (abilities.canDeleteOpening) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setOpeningToDelete(opening),
        })
      }
      return actions
    },
    [
      t,
      onViewOpening,
      orgId,
      abilities.canUpdateOpening,
      abilities.canDeleteOpening,
      openMutation.mutateAsync,
      holdMutation.mutateAsync,
      fillMutation.mutateAsync,
      closeMutation.mutateAsync,
    ],
  )

  /* columns + table */
  const columnsCopy: JobOpeningColumnsCopy = useMemo(
    () => ({
      position: t("table.position"),
      status: t("table.status"),
      headcount: t("table.headcount"),
      hired: t("table.hired"),
      remaining: t("table.remaining"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) =>
        t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getOpeningStatusLabel,
      formatDate,
      getPositionName,
      unknownPosition: t("table.unknownPosition"),
    }),
    [t, getOpeningStatusLabel, formatDate, getPositionName],
  )

  const columns = useMemo(
    () => createJobOpeningColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<JobOpeningDto>({
    data: openings,
    columns,
    getRowId: (opening) => opening.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setOpeningToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!openingToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        openingId: openingToDelete.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const confirmPending = deleteMutation.isPending

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.jobOpenings.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.jobOpenings.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.jobOpenings.tabs.aria")}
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
              ? t("list.jobOpenings.tabs.all")
              : t(`list.jobOpenings.tabs.${item as JobOpeningStatus}`),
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
            placeholder={t("list.jobOpenings.search.placeholder")}
            clearLabel={t("list.jobOpenings.search.clear")}
          />
        }
        actions={
          abilities.canCreateOpening ? (
            <JobOpeningButton orgId={orgId} />
          ) : null
        }
      />

      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}
        errorState={
          // A failed fetch is not "nothing here yet" (#1049): say the request
          // failed and offer a retry instead of the empty copy.
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="job-opening-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="job-opening-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(opening) => onViewOpening(opening.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("jobOpening.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("jobOpening.empty.description")}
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

      {openingToEdit ? (
        <JobOpeningButton
          orgId={orgId}
          opening={openingToEdit}
          onDone={() => setOpeningToEdit(null)}
        />
      ) : null}

      <ConfirmDialog
        open={openingToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("jobOpening.delete.title")}
        description={
          openingToDelete
            ? t("jobOpening.delete.description").replace(
                "{name}",
                describeOpening(openingToDelete),
              )
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={confirmPending}
      />
    </div>
  )
}
