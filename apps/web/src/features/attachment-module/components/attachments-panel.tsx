import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  ATTACHMENT_ALLOWED_TYPES,
  ATTACHMENT_RECOVERY_DAYS,
} from "@avuny/contracts/attachment"

import {
  downloadAttachmentFile,
  useAttachmentAbilities,
  useAttachments,
  useDeleteAttachment,
  useRestoreAttachment,
  useUploadAttachment,
} from "../attachment-api"
import { formatFileSize } from "../lib"
import type { AttachmentTargetType } from "../types"
import { AttachmentsView, type AttachmentRow } from "./attachments-view"

type Props = {
  orgId: string
  targetType: AttachmentTargetType
  targetId: string
}

/** Files on one record. Drop it on a details page with the record's type and id. */
export function AttachmentsPanel({ orgId, targetType, targetId }: Props) {
  const { t, i18n } = useTranslation("attachment")
  const abilities = useAttachmentAbilities(orgId, targetType)
  const list = useAttachments(orgId, targetType, targetId, abilities.canRead)
  const upload = useUploadAttachment(orgId, targetType, targetId)
  const remove = useDeleteAttachment(orgId, targetType, targetId)
  const restore = useRestoreAttachment(orgId, targetType, targetId)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{
    text: string
    undoId?: string
  } | null>(null)

  if (!abilities.canRead) return null

  const message = (e: unknown, fallback: "uploadFailed" | "loadFailed") => {
    const known: Record<string, string> = {
      ATTACHMENT_NOT_FOUND: t("errors.ATTACHMENT_NOT_FOUND"),
      ATTACHMENT_TARGET_INVALID: t("errors.ATTACHMENT_TARGET_INVALID"),
      ATTACHMENT_TYPE_NOT_ALLOWED: t("errors.ATTACHMENT_TYPE_NOT_ALLOWED"),
      ATTACHMENT_TOO_LARGE: t("errors.ATTACHMENT_TOO_LARGE"),
      ATTACHMENT_EMPTY: t("errors.ATTACHMENT_EMPTY"),
      ATTACHMENT_UPLOADS_UNAVAILABLE: t(
        "errors.ATTACHMENT_UPLOADS_UNAVAILABLE"
      ),
      LIMIT_REACHED: t("errors.LIMIT_REACHED"),
    }
    const code = parseApiError(e).code
    return (code && known[code]) || t(`ui.${fallback}`)
  }

  const rows: AttachmentRow[] = list.items.map((a) => ({
    ...a,
    sizeLabel: formatFileSize(a.sizeBytes, i18n.language),
    dateLabel: t("ui.uploadedOn", {
      date: new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
      }).format(new Date(a.uploadedAt)),
    }),
  }))

  return (
    <AttachmentsView
      copy={{
        title: t("ui.title"),
        upload: t("ui.upload"),
        uploading: t("ui.uploading"),
        empty: t("ui.empty"),
        loading: t("ui.loading"),
        loadFailed: t("ui.loadFailed"),
        download: t("ui.download"),
        delete: t("ui.delete"),
        restore: t("ui.restore"),
        allowedHint: t("ui.allowedHint"),
      }}
      rows={rows}
      isLoading={list.isLoading}
      loadFailed={Boolean(list.error)}
      isUploading={upload.isPending}
      canWrite={abilities.canWrite}
      error={error}
      notice={
        notice
          ? {
              text: notice.text,
              onUndo: notice.undoId
                ? async () => {
                    const id = notice.undoId!
                    setError(null)
                    try {
                      await restore.mutateAsync(id)
                      setNotice(null)
                    } catch (e) {
                      setError(message(e, "uploadFailed"))
                    }
                  }
                : undefined,
            }
          : null
      }
      accept={ATTACHMENT_ALLOWED_TYPES.join(",")}
      onPick={async (file) => {
        setError(null)
        setNotice(null)
        try {
          await upload.mutateAsync(file)
        } catch (e) {
          setError(message(e, "uploadFailed"))
        }
      }}
      onDownload={async (row) => {
        setError(null)
        try {
          await downloadAttachmentFile(orgId, row)
        } catch (e) {
          setError(message(e, "loadFailed"))
        }
      }}
      onDelete={async (row) => {
        setError(null)
        try {
          await remove.mutateAsync(row.id)
          setNotice({
            text: t("ui.removed", {
              name: row.fileName,
              days: ATTACHMENT_RECOVERY_DAYS,
            }),
            undoId: row.id,
          })
        } catch (e) {
          setError(message(e, "loadFailed"))
        }
      }}
    />
  )
}
