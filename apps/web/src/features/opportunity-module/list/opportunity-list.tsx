import { useCallback, useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil } from "lucide-react"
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
import { Button } from "@workspace/ui/components/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { ApiErrorState } from "@/components/query-error-state"

import { OpportunityDialog } from "../forms/index.js"
import { formatDateOnly } from "../lib/format-date.js"
import { formatMinorAmount } from "../lib/money.js"
import { useOpportunityLabels } from "../lib/use-opportunity-labels.js"
import {
  useLeadNames,
  useMemberFilterOptions,
  useMemberNames,
  useOpportunityAbilities,
  useOpportunityListQuery,
} from "../opportunity-api.js"
import { OPPORTUNITY_STAGES } from "../types.js"
import type {
  OpportunityListItemDto,
  OpportunityScope,
  OpportunityStage,
} from "../types.js"
import {
  createOpportunityColumns,
  mapOpportunityListItemToRow,
  type OpportunityColumnsCopy,
  type OpportunityListRow,
} from "./opportunity-columns.js"
import { OpportunityMobileCard } from "./opportunity-mobile-card.js"

const SCOPES: readonly OpportunityScope[] = ["all", ...OPPORTUNITY_STAGES]

export type OpportunityListProps = {
  orgId: string
  /** The route decides how to navigate to the deal page. */
  onViewOpportunity: (opportunityId: string) => void
  /** The route decides how to navigate to the pipeline board. */
  onViewPipeline: () => void
  /** Usually <OpportunityButton />; omit when the user can't create. */
  createAction?: ReactNode
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function OpportunityList({
  orgId,
  onViewOpportunity,
  onViewPipeline,
  createAction,
}: OpportunityListProps) {
  const { t, i18n } = useTranslation("opportunity")

  /* state */
  const [scope, setScope] = useState<OpportunityScope>("all")
  const [search, setSearch] = useState("")
  const [ownerId, setOwnerId] = useState<string>("")
  const [leadId, setLeadId] = useState<string>("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [opportunityToEdit, setOpportunityToEdit] =
    useState<OpportunityListRow | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { opportunities, total, isLoading, isError, error, refetch } =
    useOpportunityListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
      ownerId: ownerId || undefined,
      leadId: leadId || undefined,
    })
  const abilities = useOpportunityAbilities(orgId)
  const { getStageLabel } = useOpportunityLabels()
  const { getLeadName, leads } = useLeadNames(orgId)
  const { getOwnerName } = useMemberNames(orgId)
  const { members } = useMemberFilterOptions(orgId)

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
    [i18n.language]
  )

  const formatAmount = useCallback(
    (item: OpportunityListItemDto) =>
      formatMinorAmount(item.amountMinor, item.currencyCode, i18n.language),
    [i18n.language]
  )

  const formatCloseDate = useCallback(
    (iso: string) => formatDateOnly(iso, i18n.language),
    [i18n.language]
  )

  const rows = useMemo<OpportunityListRow[]>(
    () =>
      opportunities.map((item) =>
        mapOpportunityListItemToRow(item, {
          getLeadName,
          getOwnerName,
          formatAmount,
          formatDate,
          formatDateOnly: formatCloseDate,
          unknownLead: t("labels.unknownLead"),
          unknownOwner: t("labels.unknownOwner"),
        })
      ),
    [
      opportunities,
      getLeadName,
      getOwnerName,
      formatAmount,
      formatDate,
      formatCloseDate,
      t,
    ]
  )

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && rows.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, rows.length, pagination.pageIndex])

  /* row actions: view → edit (no delete: no DELETE route exists in v1) */
  const getActions = useCallback(
    (row: OpportunityListRow): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewOpportunity(row.id),
        },
      ]
      if (abilities.canUpdate) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setOpportunityToEdit(row),
        })
      }
      return actions
    },
    [t, onViewOpportunity, abilities.canUpdate]
  )

  /* columns + table */
  const columnsCopy: OpportunityColumnsCopy = useMemo(
    () => ({
      title: t("table.title"),
      lead: t("table.lead"),
      amount: t("table.amount"),
      stage: t("table.stage"),
      expectedCloseDate: t("table.expectedCloseDate"),
      owner: t("table.owner"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor", { name }),
      getStageLabel,
    }),
    [t, getStageLabel]
  )

  const columns = useMemo(
    () => createOpportunityColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<OpportunityListRow>({
    data: rows,
    columns,
    getRowId: (row) => row.id,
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
          {t("list.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("list.description")}</p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("list.tabs.aria")}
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
              ? t("list.tabs.all")
              : t(`list.tabs.${item as OpportunityStage}`),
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
            placeholder={t("list.search.placeholder")}
            clearLabel={t("list.search.clear")}
          />
        }
        actions={
          <>
            <Button type="button" variant="outline" onClick={onViewPipeline}>
              {t("list.pipelineLink")}
            </Button>
            {abilities.canCreate ? createAction : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={ownerId === "" ? "all" : ownerId}
          onValueChange={(value) => {
            setOwnerId(!value || value === "all" ? "" : value)
            resetPage()
          }}
        >
          <SelectTrigger
            className="w-[180px]"
            aria-label={t("fields.owner.label")}
          >
            <SelectValue placeholder={t("fields.owner.placeholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.tabs.all")}</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={leadId === "" ? "all" : leadId}
          onValueChange={(value) => {
            setLeadId(!value || value === "all" ? "" : value)
            resetPage()
          }}
        >
          <SelectTrigger
            className="w-[180px]"
            aria-label={t("fields.lead.label")}
          >
            <SelectValue placeholder={t("fields.lead.placeholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.tabs.all")}</SelectItem>
            {leads.map((lead) => (
              <SelectItem key={lead.id} value={lead.id}>
                {lead.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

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
            testId="opportunity-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="opportunity-list-stale-error"
            variant="banner"
          />
        }
        onRowClick={(row) => onViewOpportunity(row.id)}
        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {t("empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("empty.description")}
            </p>
          </div>
        }
        renderMobileCard={(row) => (
          <OpportunityMobileCard
            opportunity={row.original}
            copy={{
              leadLabel: t("table.lead"),
              amountLabel: t("table.amount"),
              expectedCloseDateLabel: t("table.expectedCloseDate"),
              ownerLabel: t("table.owner"),
              createdLabel: t("table.created"),
              getStageLabel,
            }}
            actions={getActions(row.original)}
            actionsTriggerLabel={t("table.actionsFor", {
              name: row.original.title,
            })}
            onClick={() => onViewOpportunity(row.original.id)}
          />
        )}
        footer={
          <DataTablePagination
            {...paginationProps}
            copy={{
              navLabel: t("pagination.nav"),
              previous: t("pagination.previous"),
              next: t("pagination.next"),
              rowsPerPage: t("pagination.rowsPerPage"),
              summary: ({ from, to, total: count }) =>
                t("pagination.summary", { from, to, total: count }),
              pageOf: (page, pageCount) =>
                t("pagination.pageOf", { page, pageCount }),
              pageLabel: (page) => t("pagination.goTo", { page }),
            }}
          />
        }
      />

      {opportunityToEdit ? (
        <OpportunityDialog
          orgId={orgId}
          opportunityId={opportunityToEdit.id}
          open
          onOpenChange={(open) => {
            if (!open) setOpportunityToEdit(null)
          }}
        />
      ) : null}
    </div>
  )
}
