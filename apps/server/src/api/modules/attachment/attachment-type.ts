import type { AttachmentContentType } from "@avuny/contracts/attachment"

/**
 * File type detection (attachments SPEC section 5, owner decision A3). The type is read from the
 * bytes. The client's content type and the file extension are never trusted, except that plain
 * text and CSV have no signature, so the extension picks between those two after the bytes pass
 * the text checks. Refused: SVG, HTML, scripts, executables, archives, macro enabled Office files
 * and old binary Office files (they can carry macros).
 */

export interface DetectedType {
  contentType: AttachmentContentType
  extension: string
}

const startsWith = (b: Uint8Array, sig: readonly number[], at = 0): boolean =>
  b.length >= at + sig.length && sig.every((v, i) => b[at + i] === v)

const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0))

function includesText(b: Uint8Array, text: string): boolean {
  return Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes(text)
}

function isUtf8Text(b: Uint8Array): boolean {
  if (b.includes(0)) return false
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(b)
  } catch {
    return false
  }
  // Markup and scripts are refused even when named .txt.
  const head = new TextDecoder().decode(b.subarray(0, 512)).trimStart()
  if (head.startsWith("<") || head.startsWith("#!")) return false
  return true
}

export function detectAttachmentType(
  bytes: Uint8Array,
  fileName: string
): DetectedType | null {
  if (bytes.length === 0) return null
  if (startsWith(bytes, ascii("%PDF-")))
    return { contentType: "application/pdf", extension: "pdf" }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { contentType: "image/png", extension: "png" }
  if (startsWith(bytes, [0xff, 0xd8, 0xff]))
    return { contentType: "image/jpeg", extension: "jpg" }
  if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a")))
    return { contentType: "image/gif", extension: "gif" }
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8))
    return { contentType: "image/webp", extension: "webp" }
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    // A zip. Only Office Open XML documents are allowed, and never with macros.
    if (!includesText(bytes, "[Content_Types].xml")) return null
    if (includesText(bytes, "vbaProject.bin")) return null
    if (includesText(bytes, "word/"))
      return {
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        extension: "docx",
      }
    if (includesText(bytes, "xl/"))
      return {
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        extension: "xlsx",
      }
    if (includesText(bytes, "ppt/"))
      return {
        contentType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        extension: "pptx",
      }
    return null
  }
  const ext = fileName.toLowerCase().split(".").pop() ?? ""
  if ((ext === "csv" || ext === "txt") && isUtf8Text(bytes))
    return ext === "csv"
      ? { contentType: "text/csv", extension: "csv" }
      : { contentType: "text/plain", extension: "txt" }
  return null
}

/**
 * A safe display name: control characters and path parts removed, length capped. It is stored for
 * display only and never used in a path or object key. The extension follows the detected type.
 */
export function safeAttachmentFileName(
  raw: string,
  extension: string,
  maxLength = 200
): string {
  const base = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .split(/[\\/]/)
    .pop()!
    .trim()
  const stem = base.replace(/\.[^.]*$/, "").trim() || "file"
  const room = Math.max(1, maxLength - extension.length - 1)
  return `${stem.slice(0, room)}.${extension}`
}
