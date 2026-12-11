
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, ShieldOff, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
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

import {
  canDeleteCertification,
  canEditCertification,
  canRevokeCertification,
} from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import {
  useCertificationListQuery,
  useDeleteCertificationMutation,
  useTrainingAbilities,
} from "../training-api.js"
import { CERTIFICATION_VALIDITIES } from "../types.js"
import type {
  CertificationListItemDto,
  CertificationScope,
  CertificationValidity,
} from "../types.js"
import {
  CertificationButton,
  RevokeCertificationDialog,
  TrainingConfirmDialog,
} from "../forms/index.js"
import {
  createCertificationColumns,
  type CertificationColumnsCopy,
} from "./certification-columns.js"

const SCOPES: readonly CertificationScope[] = [
  "all",
  ...CERTIFICATION_VALIDITIES,
]

export type CertificationListProps = {
  orgId: string
  /** The route decides how to navigate to the certification page. */
  onViewCertification: (certificationId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: CertificationScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function CertificationList({
  orgId,
  onViewCertification,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: CertificationListProps) {
  const { t } = useTranslation("training")

  /* state */
  const [scope, setScope] = useState<CertificationScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [certificationToEdit, setCertificationToEdit] =
    useState<CertificationListItemDto | null>(null)
  const [certificationToRevoke, setCertificationToRevoke] =
    useState<CertificationListItemDto | null>(null)
  const [certificationToDelete, setCertificationToDelete] =
    useState<CertificationListItemDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    [],
  )

  /* data */
  const { certifications, total, isLoading, isError, error, refetch } =
    useCertificationListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useTrainingAbilities(orgId)
  const { getValidityLabel, pickName, formatDate } = useTrainingLabels()
  const deleteMutation = useDeleteCertificationMutation(orgId)

  const getCertificationName = useCallback(
    (certification: CertificationListItemDto) =>
      pickName(certification.nameEn, certification.nameAr) ??
      certification.courseCode ??
      t("table.unknownCourse"),
    [pickName, t],
  )

  useEffect(() => {
    if (
      !isLoading &&
      certifications.length === 0 &&
      pagination.pageIndex > 0
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, certifications.length, pagination.pageIndex])

  /* row actions: view -> edit -> revoke -> delete */
  const getActions = useCallback(
    (certification: CertificationListItemDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewCertification(certification.id),
        },
      ]
      if (
        abilities.canUpdateCertification &&
        canEditCertification(certification.validity)
      ) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setCertificationToEdit(certification),
        })
      }
      if (
        abilities.canUpdateCertification &&
        canRevokeCertification(certification.validity)
      ) {
        actions.push({
          id: "revoke",
          label: t("actions.revoke"),
          icon: <ShieldOff className="size-4" aria-hidden />,
          onSelect: () => setCertificationToRevoke(certification),
        })
      }
      if (
        abilities.canDeleteCertification &&
        canDeleteCertification(certification.validity)
      ) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setCertificationToDelete(certification),
        })
      }
      return actions
    },
    [
      t,
      onViewCertification,
      abilities.canUpdateCertification,
      abilities.canDeleteCertification,
    ],
  )

  /* columns + table */
  const columnsCopy: CertificationColumnsCopy = useMemo(
    () => ({
      name: t("table.name"),
      employee: t("table.employee"),
      course: t("table.course"),
      issued: t("table.issued"),
      expires: t("table.expires"),
      validity: t("table.validity"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getValidityLabel,
      getCertificationName,
      formatDate,
      unknownEmployee: t("table.unknownEmployee"),
    }),
    [t, getValidityLabel, getCertificationName, formatDate],
  )

  const columns = useMemo(
    () => createCertificationColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions],
  )

  const table = useDataTable<CertificationListItemDto>({
    data: certifications,
    columns,
    getRowId: (certification) => certification.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setCertificationToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!certificationToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        certificationId: certificationToDelete.id,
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
          {title ?? t("list.certifications.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.certifications.description")}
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
              : getValidityLabel(item as CertificationValidity),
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
            placeholder={t("list.certifications.search.placeholder")}
            clearLabel={t("list.certifications.search.clear")}
          />
        }
        actions={
          abilities.canCreateCertification ? (
            <CertificationButton orgId={orgId} />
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
            testId="certification-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="certification-list-stale-error"
            variant="banner"
          />
        }

        onRowClick={(certification) => onViewCertification(certification.id)}

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("certification.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("certification.empty.description")}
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

      {certificationToEdit ? (
        <CertificationButton
          orgId={orgId}
          certification={certificationToEdit}
          onDone={() => setCertificationToEdit(null)}
          defaultOpen
        />
      ) : null}

      {certificationToRevoke ? (
        <RevokeCertificationDialog
          orgId={orgId}
          certificationId={certificationToRevoke.id}
          certificationName={getCertificationName(certificationToRevoke)}
          open
          onOpenChange={(open) => {
            if (!open) setCertificationToRevoke(null)
          }}
        />
      ) : null}

      <TrainingConfirmDialog
        open={certificationToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("certification.delete.title")}
        description={
          certificationToDelete
            ? t("certification.delete.description").replace(
                "{name}",
                getCertificationName(certificationToDelete),
              )
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isPending={deleteMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  )
}
