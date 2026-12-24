import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, ShieldOff, Trash2 } from "lucide-react"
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

import { useRecruitmentLabels } from "../lib/use-recruitment-labels.js"
import {
  useApplicantListQuery,
  useDeleteApplicantMutation,
  useRecruitmentAbilities,
  useWithdrawApplicantConsentMutation,
} from "../recruitment-api.js"
import { APPLICANT_STATUSES } from "../types.js"
import type { ApplicantDto, ApplicantScope, ApplicantStatus } from "../types.js"
import { ApplicantButton } from "../forms/index.js"
import {
  createApplicantColumns,
  type ApplicantColumnsCopy,
} from "./applicant-columns.js"

const SCOPES: readonly ApplicantScope[] = ["all", ...APPLICANT_STATUSES]

export type ApplicantListProps = {
  orgId: string
  /** The route decides how to navigate to the applicant page. */
  onViewApplicant: (applicantId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: ApplicantScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function ApplicantList({
  orgId,
  onViewApplicant,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: ApplicantListProps) {
  const { t } = useTranslation("recruitment")

  /* state */
  const [scope, setScope] = useState<ApplicantScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [applicantToEdit, setApplicantToEdit] = useState<ApplicantDto | null>(
    null
  )
  const [applicantToDelete, setApplicantToDelete] =
    useState<ApplicantDto | null>(null)
  const [applicantToWithdraw, setApplicantToWithdraw] =
    useState<ApplicantDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { applicants, total, isLoading, isError, error, refetch } =
    useApplicantListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useRecruitmentAbilities(orgId)
  const { getApplicantStatusLabel, getApplicantSourceLabel, formatDate } =
    useRecruitmentLabels()
  const deleteMutation = useDeleteApplicantMutation(orgId)
  const withdrawMutation = useWithdrawApplicantConsentMutation(orgId)

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && applicants.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, applicants.length, pagination.pageIndex])

  /* row actions: view → edit → withdraw consent → delete */
  const getActions = useCallback(
    (applicant: ApplicantDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewApplicant(applicant.id),
        },
      ]
      if (abilities.canUpdateApplicant && applicant.status === "ACTIVE") {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setApplicantToEdit(applicant),
        })
        actions.push({
          id: "withdraw",
          label: t("actions.withdrawConsent"),
          icon: <ShieldOff className="size-4" aria-hidden />,
          onSelect: () => setApplicantToWithdraw(applicant),
        })
      }
      if (abilities.canDeleteApplicant) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setApplicantToDelete(applicant),
        })
      }
      return actions
    },
    [
      t,
      onViewApplicant,
      abilities.canUpdateApplicant,
      abilities.canDeleteApplicant,
    ]
  )

  /* columns + table */
  const columnsCopy: ApplicantColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      email: t("table.email"),
      phone: t("table.phone"),
      source: t("table.source"),
      status: t("table.status"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getApplicantStatusLabel,
      getSourceLabel: getApplicantSourceLabel,
      formatDate,
      unknownName: t("table.unknownName"),
    }),
    [t, getApplicantStatusLabel, getApplicantSourceLabel, formatDate]
  )

  const columns = useMemo(
    () => createApplicantColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<ApplicantDto>({
    data: applicants,
    columns,
    getRowId: (applicant) => applicant.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setApplicantToDelete(null)
    setApplicantToWithdraw(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!applicantToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        applicantId: applicantToDelete.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleWithdraw = async () => {
    if (!applicantToWithdraw) return
    setActionError(null)
    try {
      await withdrawMutation.mutateAsync({
        orgId,
        applicantId: applicantToWithdraw.id,
      })
      closeDialogs()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.applicants.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.applicants.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.applicants.tabs.aria")}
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
              ? t("list.applicants.tabs.all")
              : t(`list.applicants.tabs.${item as ApplicantStatus}`),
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
            placeholder={t("list.applicants.search.placeholder")}
            clearLabel={t("list.applicants.search.clear")}
          />
        }
        actions={
          abilities.canCreateApplicant ? (
            <ApplicantButton orgId={orgId} />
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
            testId="applicant-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="applicant-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(applicant) => onViewApplicant(applicant.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("applicant.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("applicant.empty.description")}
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

      {applicantToEdit ? (
        <ApplicantButton
          orgId={orgId}
          applicant={applicantToEdit}
          onDone={() => setApplicantToEdit(null)}
        />
      ) : null}

      <ConfirmDialog
        open={applicantToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("applicant.delete.title")}
        description={
          applicantToDelete
            ? t("applicant.delete.description").replace(
                "{name}",
                applicantToDelete.fullName ?? t("table.unknownName")
              )
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
      />

      <ConfirmDialog
        open={applicantToWithdraw !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("applicant.withdrawConsent.title")}
        description={
          applicantToWithdraw
            ? t("applicant.withdrawConsent.description").replace(
                "{name}",
                applicantToWithdraw.fullName ?? t("table.unknownName")
              )
            : ""
        }
        confirmLabel={t("actions.withdrawConsent")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleWithdraw}
        isLoading={withdrawMutation.isPending}
      />
    </div>
  )
}
