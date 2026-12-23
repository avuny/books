import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { QueryError } from "@/components/query-status"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { useCurrentAdmin } from "@/features/platform-auth-module"
import {
  getPlatformListSiteMatrixQueryKey,
  usePlatformGetCatalog,
  usePlatformListSiteMatrix,
  usePlatformPutSiteMatrix,
} from "@/api"

type Row = { catalogKey: string; group: string; isPublic: boolean }

/**
 * The comparison matrix: which catalog keys the landing shows, in what order and under which group.
 * A row can only name a key the catalog already has, so the matrix cannot invent a capability; the
 * whole list is saved in one request and the position is the index here.
 */
export function SiteMatrix() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string>("")

  const { hasPermission } = useCurrentAdmin()
  const canUpdate = hasPermission("update:platform-site")

  const matrixQuery = usePlatformListSiteMatrix()
  const catalogQuery = usePlatformGetCatalog()

  const save = usePlatformPutSiteMatrix({
    mutation: {
      onSuccess: () => {
        setDraft(null)
        void queryClient.invalidateQueries({
          queryKey: getPlatformListSiteMatrixQueryKey(),
        })
      },
      onError: (cause: unknown) =>
        setError(parseApiError(cause).message ?? "Request failed"),
    },
  })

  if (matrixQuery.isPending || catalogQuery.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  // Fail closed: the PUT replaces the whole list, so a failed load must never render as an empty
  // matrix with a working Save button.
  if (matrixQuery.isError || catalogQuery.isError) {
    return (
      <div className="space-y-3">
        <h1 className="text-lg font-semibold text-foreground">
          {t("site.matrix.title")}
        </h1>
        <QueryError
          message={
            matrixQuery.isError
              ? t("site.matrix.loadFailed")
              : t("site.matrix.catalogFailed")
          }
          onRetry={() => {
            void matrixQuery.refetch()
            void catalogQuery.refetch()
          }}
        />
      </div>
    )
  }

  const saved: Row[] = (matrixQuery.data?.data ?? []).map(
    (row: { catalogKey: string; group: string; isPublic: boolean }) => ({
      catalogKey: row.catalogKey,
      group: row.group,
      isPublic: row.isPublic,
    })
  )
  const rows = draft ?? saved

  const catalog = catalogQuery.data?.data
  const catalogKeys = [
    ...(catalog?.modules ?? []),
    ...(catalog?.features ?? []),
    ...(catalog?.limits ?? []),
  ].map((item) => item.key)
  const available = catalogKeys.filter(
    (key) => !rows.some((row) => row.catalogKey === key)
  )

  const setRows = (next: Row[]) => setDraft(next)
  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length) return
    const next = [...rows]
    const [moved] = next.splice(from, 1)
    if (!moved) return
    next.splice(to, 0, moved)
    setRows(next)
  }

  const invalidGroup = rows.some(
    (row) =>
      row.group.trim().length === 0 || !/^[a-z][a-z0-9_]*$/.test(row.group)
  )
  const dirty =
    draft !== null && JSON.stringify(draft) !== JSON.stringify(saved)

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-foreground">
        {t("site.matrix.title")}
      </h1>
      <p className="text-sm text-muted-foreground">{t("site.matrix.hint")}</p>

      {invalidGroup ? (
        <Alert variant="destructive">
          <AlertDescription>{t("site.matrix.groupInvalid")}</AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* Below `sm` the table's own columns do not fit a phone, so each row becomes a card: the key
          is its title and every other cell labels itself, which keeps the Public checkbox and the
          three controls inside the viewport instead of past the right edge (#1036). */}
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("site.matrix.empty")}
        </p>
      ) : (
        <Table className="max-sm:block">
          <TableHeader className="max-sm:hidden">
            <TableRow>
              <TableHead>{t("site.matrix.columns.key")}</TableHead>
              <TableHead>{t("site.matrix.columns.group")}</TableHead>
              <TableHead>{t("site.matrix.columns.public")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody className="max-sm:block max-sm:space-y-2 max-sm:[&_tr:last-child]:border">
            {rows.map((row, index) => (
              <TableRow
                key={row.catalogKey}
                className="max-sm:block max-sm:rounded-md max-sm:border max-sm:border-border max-sm:px-3 max-sm:py-2 max-sm:hover:bg-transparent"
              >
                <TableCell className="font-mono text-xs max-sm:block max-sm:p-0 max-sm:pb-1 max-sm:break-all max-sm:whitespace-normal">
                  {row.catalogKey}
                </TableCell>
                <TableCell
                  data-label={t("site.matrix.columns.group")}
                  className="max-sm:flex max-sm:items-center max-sm:gap-2 max-sm:p-0 max-sm:py-1 max-sm:before:text-xs max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]"
                >
                  <Input
                    className="h-8 w-40"
                    disabled={!canUpdate}
                    value={row.group}
                    onChange={(event) =>
                      setRows(
                        rows.map((old, i) =>
                          i === index
                            ? { ...old, group: event.target.value }
                            : old
                        )
                      )
                    }
                  />
                </TableCell>
                <TableCell
                  data-label={t("site.matrix.columns.public")}
                  className="max-sm:flex max-sm:items-center max-sm:gap-2 max-sm:p-0 max-sm:py-1 max-sm:before:text-xs max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)]"
                >
                  <Checkbox
                    checked={row.isPublic}
                    disabled={!canUpdate}
                    onCheckedChange={(checked) =>
                      setRows(
                        rows.map((old, i) =>
                          i === index
                            ? { ...old, isPublic: checked === true }
                            : old
                        )
                      )
                    }
                  />
                </TableCell>
                <TableCell className="text-right max-sm:flex max-sm:justify-start max-sm:p-0 max-sm:pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("site.matrix.moveUp")}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("site.matrix.moveDown")}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("site.matrix.remove")}
                    onClick={() => setRows(rows.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-full space-y-1 sm:w-auto">
          <Label htmlFor="matrix-key">{t("site.matrix.addKey")}</Label>
          <select
            id="matrix-key"
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
            value={picked}
            onChange={(event) => setPicked(event.target.value)}
          >
            <option value="">{t("site.matrix.pickKey")}</option>
            {available.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={!picked}
          onClick={() => {
            const group = picked.includes(".")
              ? picked.slice(0, picked.indexOf("."))
              : picked
            setRows([...rows, { catalogKey: picked, group, isPublic: true }])
            setPicked("")
          }}
        >
          {t("site.matrix.add")}
        </Button>
        <Button
          type="button"
          size="sm"
          className="ml-auto"
          disabled={!canUpdate || !dirty || invalidGroup || save.isPending}
          onClick={() =>
            save.mutate({
              data: {
                rows: rows.map((row) => ({
                  catalogKey: row.catalogKey,
                  group: row.group,
                  isPublic: row.isPublic,
                })),
              },
            })
          }
        >
          {save.isPending ? t("site.matrix.saving") : t("site.matrix.save")}
        </Button>
      </div>
    </div>
  )
}
