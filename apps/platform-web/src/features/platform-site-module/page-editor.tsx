import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { SITE_BLOCK_TYPES } from "@avuny/contracts/platform-admin"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import { Checkbox } from "@workspace/ui/components/checkbox"

import { BlockForm, hasBlockForm } from "./block-form"
import { StackedRow } from "@/components/stacked-row"
import { FormColumn } from "@/components/form-column"
import { QueryError, QueryLoading } from "@/components/query-status"

import { RichTextEditor } from "./rich-text-editor"
import {
  getPlatformGetSitePageQueryKey,
  getPlatformListSitePagesQueryKey,
  usePlatformCreateSiteBlock,
  usePlatformDeleteSiteBlock,
  usePlatformGetSitePage,
  usePlatformReorderSiteBlocks,
  usePlatformUpdateSiteBlock,
} from "@/api"

/**
 * One landing page: its metadata and its blocks in order. The block editor for each type lands in the
 * next slice; this one owns the page, the block order, visibility and removal.
 */
export function PageEditor({ pageId }: { pageId: string }) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const [blockType, setBlockType] = useState<string>(SITE_BLOCK_TYPES[0] ?? "")
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const pageQuery = usePlatformGetSitePage(pageId)
  const page = pageQuery.data?.data

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: getPlatformGetSitePageQueryKey(pageId),
    })
    void queryClient.invalidateQueries({
      queryKey: getPlatformListSitePagesQueryKey(),
    })
  }
  const onError = (cause: unknown) =>
    setError(parseApiError(cause).message ?? "Request failed")

  const createBlock = usePlatformCreateSiteBlock({
    mutation: { onSuccess: refresh, onError },
  })
  const updateBlock = usePlatformUpdateSiteBlock({
    mutation: { onSuccess: refresh, onError },
  })
  const deleteBlock = usePlatformDeleteSiteBlock({
    mutation: { onSuccess: refresh, onError },
  })
  const reorderBlocks = usePlatformReorderSiteBlocks({
    mutation: { onSuccess: refresh, onError },
  })

  if (pageQuery.isPending) {
    return <QueryLoading query={pageQuery} />
  }

  if (pageQuery.isError || !page) {
    return (
      <div className="space-y-4">
        <QueryError
          message={t("site.editor.loadFailed")}
          onRetry={() => void pageQuery.refetch()}
        />
        <Link to="/site" className="text-sm underline">
          {t("site.editor.back")}
        </Link>
      </div>
    )
  }

  const busy =
    createBlock.isPending ||
    updateBlock.isPending ||
    deleteBlock.isPending ||
    reorderBlocks.isPending

  const move = (from: number, to: number) => {
    if (to < 0 || to >= page.blocks.length) return
    const ids = page.blocks.map((block) => block.id)
    const [moved] = ids.splice(from, 1)
    if (!moved) return
    ids.splice(to, 0, moved)
    reorderBlocks.mutate({ pageId, data: { blockIds: ids } })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <Link
          to="/site"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground underline"
        >
          <ArrowLeft className="size-3.5" />
          {t("site.editor.back")}
        </Link>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-lg font-semibold break-words text-foreground">
            {page.key}
          </h1>
          <Badge
            variant={page.status === "published" ? "default" : "secondary"}
          >
            {t(`site.status.${page.status}`)}
          </Badge>
        </div>
        <span className="text-sm text-muted-foreground sm:ml-auto">
          {page.slug.en}
          {page.slug.ar ? ` / ${page.slug.ar}` : ""}
        </span>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <FormColumn className="space-y-6">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="block-type">{t("site.editor.blockType")}</Label>
            <select
              id="block-type"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              value={blockType}
              onChange={(event) => setBlockType(event.target.value)}
            >
              {SITE_BLOCK_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={busy || !blockType}
            onClick={() =>
              createBlock.mutate({ pageId, data: { type: blockType } })
            }
          >
            {t("site.editor.addBlock")}
          </Button>
        </div>

        {page.blocks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("site.editor.noBlocks")}
          </p>
        ) : (
          <ol className="space-y-2">
            {page.blocks.map((block, index) => (
              <li
                key={block.id}
                className="rounded-md border border-border px-3 py-2"
              >
                <StackedRow
                  leading={
                    <>
                      <span className="w-6 text-xs text-muted-foreground">
                        {index + 1}
                      </span>
                      <span className="font-mono text-xs">{block.type}</span>
                      {hasBlockForm(block.type) ||
                      block.type === "rich_text" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            setEditing(editing === block.id ? null : block.id)
                          }
                        >
                          {editing === block.id
                            ? t("site.editor.cancel")
                            : t("site.editor.edit")}
                        </Button>
                      ) : (
                        <span className="min-w-0 text-xs text-muted-foreground">
                          {t("site.editor.noForm")}
                        </span>
                      )}
                    </>
                  }
                  controls={
                    <>
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox
                          checked={block.isVisible}
                          disabled={busy}
                          onCheckedChange={(checked) =>
                            updateBlock.mutate({
                              pageId,
                              blockId: block.id,
                              data: { isVisible: checked === true },
                            })
                          }
                        />
                        {t("site.editor.visible")}
                      </label>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("site.editor.moveUp")}
                          disabled={busy || index === 0}
                          onClick={() => move(index, index - 1)}
                        >
                          <ArrowUp className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("site.editor.moveDown")}
                          disabled={busy || index === page.blocks.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          <ArrowDown className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("site.editor.remove")}
                          disabled={busy}
                          onClick={() =>
                            deleteBlock.mutate({ pageId, blockId: block.id })
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </>
                  }
                />
                {editing === block.id ? (
                  block.type === "rich_text" ? (
                    <RichTextEditor
                      data={block.data}
                      disabled={busy}
                      onCancel={() => setEditing(null)}
                      onSave={(next) => {
                        updateBlock.mutate(
                          { pageId, blockId: block.id, data: { data: next } },
                          { onSuccess: () => setEditing(null) }
                        )
                      }}
                    />
                  ) : (
                    <BlockForm
                      type={block.type}
                      data={block.data}
                      disabled={busy}
                      onCancel={() => setEditing(null)}
                      onSave={(next) => {
                        updateBlock.mutate(
                          { pageId, blockId: block.id, data: { data: next } },
                          { onSuccess: () => setEditing(null) }
                        )
                      }}
                    />
                  )
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </FormColumn>
    </div>
  )
}
