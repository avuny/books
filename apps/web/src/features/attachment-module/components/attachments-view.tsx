import { Download, FileText, Trash2, Undo2, Upload } from "lucide-react"
import { Button } from "@workspace/ui/components/button"

import type { AttachmentDto } from "../types"

export type AttachmentsViewCopy = {
  title: string
  upload: string
  uploading: string
  empty: string
  loading: string
  loadFailed: string
  download: string
  delete: string
  restore: string
  allowedHint: string
}

export type AttachmentRow = AttachmentDto & {
  sizeLabel: string
  dateLabel: string
}

type Props = {
  copy: AttachmentsViewCopy
  rows: AttachmentRow[]
  isLoading: boolean
  loadFailed: boolean
  isUploading: boolean
  canWrite: boolean
  /** Shown above the list: an upload error, or the "deleted, undo" notice. */
  error: string | null
  notice: { text: string; onUndo?: () => void } | null
  accept: string
  onPick: (file: File) => void
  onDownload: (row: AttachmentRow) => void
  onDelete: (row: AttachmentRow) => void
}

/** Pure view: already-translated copy and data in, callbacks out. */
export function AttachmentsView({
  copy,
  rows,
  isLoading,
  loadFailed,
  isUploading,
  canWrite,
  error,
  notice,
  accept,
  onPick,
  onDownload,
  onDelete,
}: Props) {
  return (
    <section className="flex flex-col gap-2" aria-label={copy.title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{copy.title}</h2>
        {canWrite ? (
          <label className="inline-flex">
            <input
              type="file"
              className="sr-only"
              accept={accept}
              disabled={isUploading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ""
                if (file) onPick(file)
              }}
            />
            <span
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 text-sm font-medium has-[:disabled]:opacity-50"
              aria-disabled={isUploading}
            >
              <Upload className="size-4" aria-hidden />
              {isUploading ? copy.uploading : copy.upload}
            </span>
          </label>
        ) : null}
      </div>
      {canWrite ? (
        <p className="text-xs text-muted-foreground">{copy.allowedHint}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
        >
          <span>{notice.text}</span>
          {notice.onUndo ? (
            <Button variant="link" size="sm" onClick={notice.onUndo}>
              <Undo2 className="size-4" aria-hidden />
              {copy.restore}
            </Button>
          ) : null}
        </p>
      ) : null}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{copy.loading}</p>
      ) : loadFailed ? (
        <p className="text-sm text-destructive">{copy.loadFailed}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : (
        <ul className="divide-y rounded-md border">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-3 px-3 py-2"
            >
              <FileText
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-foreground" dir="auto">
                  {r.fileName}
                </p>
                <p className="text-xs text-muted-foreground">
                  <span dir="ltr">{r.sizeLabel}</span> · {r.dateLabel}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${copy.download}: ${r.fileName}`}
                title={copy.download}
                onClick={() => onDownload(r)}
              >
                <Download className="size-4" aria-hidden />
              </Button>
              {canWrite ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`${copy.delete}: ${r.fileName}`}
                  title={copy.delete}
                  onClick={() => onDelete(r)}
                >
                  <Trash2 className="size-4 text-destructive" aria-hidden />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
