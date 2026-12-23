import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { ApiErrorState } from "@/components/query-error-state"
import { useBatchAbilities, useBatchList } from "../batch-api"
import { formatBatchDate, formatShelfLife } from "../batch-view"
import { CreateBatchDialog } from "../forms/create-batch-dialog"
import type { BatchListStatus } from "../types"
import { useBatchListCopy } from "../use-batch-copy"
import { BatchCard, BatchStatusBadge } from "./batch-card"

const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300

type ItemBatchesTabProps = {
  orgId: string
  itemId: string
}

/**
 * One item's batches (#1614). The list route is scoped to an item, so this lives
 * on the item page rather than on a top-level screen: it lists what is recorded
 * and opens the create dialog that carries the dates and the shelf life.
 */
export function ItemBatchesTab({ orgId, itemId }: ItemBatchesTabProps) {
  const { t, i18n } = useTranslation("batch")
  const copy = useBatchListCopy()
  const abilities = useBatchAbilities(orgId)

  const [status, setStatus] = useState<BatchListStatus>("all")
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [searchInput])

  const { batches, total, isLoading, isError, error, refetch } = useBatchList(
    orgId,
    itemId,
    { page, pageSize: PAGE_SIZE, status, search }
  )

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
            className="sm:max-w-xs"
          />
          <Select
            value={status}
            items={copy.statusFilterOptions}
            onValueChange={(value) => {
              setStatus(value as BatchListStatus)
              setPage(1)
            }}
          >
            <SelectTrigger
              className="sm:w-48"
              aria-label={copy.statusFilterLabel}
            >
              <SelectValue placeholder={copy.statusFilterLabel} />
            </SelectTrigger>
            <SelectContent>
              {copy.statusFilterOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {abilities.canCreate ? (
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            {copy.newBatch}
          </Button>
        ) : null}
      </div>

      {isError ? (
        <ApiErrorState
          error={error}
          onRetry={() => refetch()}
          testId="item-batches-error"
        />
      ) : isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : batches.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {search || status !== "all"
              ? t("list.empty.filteredTitle", "No batches match this filter")
              : copy.emptyTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            {search || status !== "all"
              ? t(
                  "list.empty.filteredDescription",
                  "Clear the search or the status filter to see every batch."
                )
              : copy.emptyDescription}
          </p>
        </div>
      ) : (
        <>
          {/* Phone width: a card per batch, so the dates, the shelf life and the
              notes are readable instead of sitting past the right edge (#1740). */}
          <div className="flex flex-col gap-2 md:hidden">
            {batches.map((batch) => (
              <BatchCard
                key={batch.id}
                batch={batch}
                statusLabel={copy.statusLabel(batch.status)}
                manufacturedOn={formatBatchDate(
                  batch.manufacturedOn,
                  i18n.language,
                  copy.none
                )}
                expiresOn={formatBatchDate(
                  batch.expiresOn,
                  i18n.language,
                  copy.none
                )}
                shelfLife={formatShelfLife(
                  batch,
                  copy.shelfLifeUnitLabels,
                  copy.none
                )}
                labels={{
                  manufacturedOn: copy.columns.manufacturedOn,
                  expiresOn: copy.columns.expiresOn,
                  shelfLife: copy.columns.shelfLife,
                  notes: copy.columns.notes,
                }}
              />
            ))}
          </div>

          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{copy.columns.number}</TableHead>
                  <TableHead>{copy.columns.status}</TableHead>
                  <TableHead>{copy.columns.manufacturedOn}</TableHead>
                  <TableHead>{copy.columns.expiresOn}</TableHead>
                  <TableHead>{copy.columns.shelfLife}</TableHead>
                  <TableHead>{copy.columns.notes}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((batch) => (
                  <TableRow key={batch.id}>
                    <TableCell className="font-medium">
                      {batch.batchNumber}
                    </TableCell>
                    <TableCell>
                      <BatchStatusBadge
                        status={batch.status}
                        label={copy.statusLabel(batch.status)}
                      />
                    </TableCell>
                    <TableCell>
                      {formatBatchDate(
                        batch.manufacturedOn,
                        i18n.language,
                        copy.none
                      )}
                    </TableCell>
                    <TableCell>
                      {formatBatchDate(
                        batch.expiresOn,
                        i18n.language,
                        copy.none
                      )}
                    </TableCell>
                    <TableCell>
                      {formatShelfLife(
                        batch,
                        copy.shelfLifeUnitLabels,
                        copy.none
                      )}
                    </TableCell>
                    <TableCell className="max-w-[16rem] truncate text-muted-foreground">
                      {batch.notes || copy.none}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {!isError && total > PAGE_SIZE ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {copy.pagination.summary({ from, to, total })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft className="size-4" />
              {copy.pagination.previous}
            </Button>
            <span className="text-sm text-muted-foreground">
              {copy.pagination.pageOf(page, pageCount)}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= pageCount}
              onClick={() =>
                setPage((current) => Math.min(pageCount, current + 1))
              }
            >
              {copy.pagination.next}
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}

      <CreateBatchDialog
        orgId={orgId}
        itemId={itemId}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          // A new batch belongs on the first page of the unfiltered list, so the
          // operator sees the row they just added.
          setStatus("all")
          setSearchInput("")
          setSearch("")
          setPage(1)
          void refetch()
        }}
      />
    </div>
  )
}
