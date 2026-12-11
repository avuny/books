
import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  DataTable,
  DataTablePagination,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { ApiErrorState } from "@/components/query-error-state"

import { useTrainingLabels } from "../lib/use-training-labels.js"
import { useExpiringCertificationsQuery } from "../training-api.js"
import type { CertificationListItemDto } from "../types.js"
import {
  createCertificationColumns,
  type CertificationColumnsCopy,
} from "./certification-columns.js"

export type ExpiringCertificationsListProps = {
  orgId: string
  /** The route decides how to navigate to the certification page. */
  onViewCertification: (certificationId: string) => void
  /** Narrows the default reminder window (largest lead time). */
  withinDays?: number
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
}

// Composition only: strings + API behavior wired into the pure data-table kit.
// Expiring soon (AC2, D-TRN-10): the window and "today" are computed
// server-side in the organization time zone; already-expired rows
// are flagged by their EXPIRED validity badge.
export function ExpiringCertificationsList({
  orgId,
  onViewCertification,
  withinDays,
  title,
  description,
  emptyTitle,
  emptyDescription,
}: ExpiringCertificationsListProps) {
  const { t } = useTranslation("training")

  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })

  const { certifications, total, isLoading, isError, error, refetch } =
    useExpiringCertificationsQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      withinDays,
    })
  const { getValidityLabel, pickName, formatDate } = useTrainingLabels()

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

  const getActions = useCallback(
    (certification: CertificationListItemDto): RowAction[] => [
      {
        id: "view",
        label: t("actions.view"),
        icon: <Eye className="size-4" aria-hidden />,
        onSelect: () => onViewCertification(certification.id),
      },
    ],
    [t, onViewCertification],
  )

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

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.expiring.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.expiring.description")}
        </p>
      </div>

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}

        errorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="expiring-certifications-list-error"
          />
        }
        staleErrorState={
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="expiring-certifications-list-stale-error"
            variant="banner"
          />
        }

        onRowClick={(certification) => onViewCertification(certification.id)}

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("expiring.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("expiring.empty.description")}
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
