import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  downloadArchivePart,
  fetchArchiveManifest,
  useCanDownloadArchive,
} from "../attachment-api"
import { formatFileSize } from "../lib"
import { AttachmentsArchiveView } from "./attachments-archive-view"

/**
 * Administrators download every file as ZIP parts, organized by document. It lives next to the
 * records export, which never contains files. Drop it on the export page.
 */
export function AttachmentsArchive({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("attachment")
  const canDownload = useCanDownloadArchive(orgId)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState<{ part: number; count: number } | null>(null)

  if (!canDownload) return null

  const run = async () => {
    setBusy(true)
    setError(null)
    setStatus(null)
    setStep(null)
    try {
      const manifest = await fetchArchiveManifest(orgId)
      const count = manifest.parts.length
      if (count === 0) {
        setStatus(t("archive.none"))
        return
      }
      setStatus(
        t("archive.summary", {
          files: manifest.totalFiles,
          size: formatFileSize(manifest.totalBytes, i18n.language),
          count,
        })
      )
      for (const p of manifest.parts) {
        setStep({ part: p.part, count })
        await downloadArchivePart(orgId, p.part)
      }
      setStatus(t("archive.done", { count }))
    } catch (e) {
      const code = parseApiError(e).code
      setError(
        code === "ATTACHMENT_ARCHIVE_FORBIDDEN"
          ? t("errors.ATTACHMENT_ARCHIVE_FORBIDDEN")
          : t("archive.failed")
      )
    } finally {
      setBusy(false)
      setStep(null)
    }
  }

  return (
    <AttachmentsArchiveView
      copy={{
        title: t("archive.title"),
        intro: t("archive.intro"),
        run: t("archive.run"),
        running: step
          ? t("archive.running", { part: step.part, count: step.count })
          : t("archive.checking"),
      }}
      busy={busy}
      status={status}
      error={error}
      onRun={() => void run()}
    />
  )
}
