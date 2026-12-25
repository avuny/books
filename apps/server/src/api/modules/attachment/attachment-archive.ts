import type { PermissionKey } from "@avuny/contracts"
import type { AttachmentTargetType } from "@avuny/contracts/attachment"
import {
  attachments,
  items,
  salesInvoices,
  vendorBills,
  type DB,
} from "@avuny/db"
import { and, asc, eq } from "drizzle-orm"

import { zipStore } from "../data-exchange/export-xlsx.js"
import type { AttachmentStore } from "./attachment-store.js"
import { ATTACHMENT_TARGETS } from "./attachment.targets.js"

/**
 * Attachments download (owner decision A8, Dec 2, 2026): a ZIP of every active file on sales
 * invoices, vendor bills and items, organized by document. It is separate from the records export
 * (CSV or spreadsheet), which never contains files.
 *
 * Files can be large, so the archive is split into parts of about 20 MB. The manifest lists the
 * parts and the client downloads them one by one, each a normal ZIP. Parts are cut from a fixed
 * order, so they do not overlap; files added while a download is running may shift the cut points,
 * so run it again if the manifest total changed.
 *
 * Who may: an organization administrator (`update:organization`), and only for the kinds of
 * document the person may read (`read:` on the target). Deleted files are never included.
 */
export const ARCHIVE_ADMIN_KEY: PermissionKey = "update:organization"
export const ARCHIVE_PART_TARGET_BYTES = 20 * 1024 * 1024

const FOLDERS: Partial<Record<AttachmentTargetType, string>> = {
  sales_invoice: "Sales invoices",
  vendor_bill: "Vendor bills",
  item: "Items",
}

export interface ArchiveDeps {
  db: DB
  store: AttachmentStore
  can(userId: string, key: PermissionKey, orgId: string): Promise<boolean>
}

export interface ArchiveManifest {
  totalFiles: number
  totalBytes: number
  parts: { part: number; files: number; bytes: number }[]
}

type ArchiveFile = {
  id: string
  path: string
  document: string
  targetType: string
  fileName: string
  contentType: string
  sizeBytes: number
  sha256: string
  uploadedAt: Date
}

/** A name that is safe as one path part in a ZIP on any system. */
export function safePathPart(raw: string, fallback: string, max = 80): string {
  const cleaned = [...raw]
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join("")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, max)
    .trim()
  return cleaned || fallback
}

/** Adds " (2)", " (3)" before the extension so two files never share a path. */
export function uniquePath(path: string, used: Set<string>): string {
  const key = (p: string) => p.toLowerCase()
  if (!used.has(key(path))) {
    used.add(key(path))
    return path
  }
  const dot = path.lastIndexOf(".")
  const slash = path.lastIndexOf("/")
  const hasExt = dot > slash + 1
  const stem = hasExt ? path.slice(0, dot) : path
  const ext = hasExt ? path.slice(dot) : ""
  for (let n = 2; ; n++) {
    const candidate = `${stem} (${n})${ext}`
    if (!used.has(key(candidate))) {
      used.add(key(candidate))
      return candidate
    }
  }
}

/** Packs sizes into parts of about `target` bytes, in order. A file larger than the target gets its own part. */
export function packParts(
  sizes: readonly number[],
  target: number = ARCHIVE_PART_TARGET_BYTES
): { start: number; end: number; bytes: number }[] {
  const parts: { start: number; end: number; bytes: number }[] = []
  let start = 0
  let bytes = 0
  sizes.forEach((size, i) => {
    if (i > start && bytes + size > target) {
      parts.push({ start, end: i, bytes })
      start = i
      bytes = 0
    }
    bytes += size
  })
  if (sizes.length > start) parts.push({ start, end: sizes.length, bytes })
  return parts
}

export type ArchiveFailure = {
  ok: false
  status: 403 | 404
  code: string
  message: string
}

async function allowedTypes(
  deps: ArchiveDeps,
  orgId: string,
  userId: string
): Promise<AttachmentTargetType[] | ArchiveFailure> {
  if (!(await deps.can(userId, ARCHIVE_ADMIN_KEY, orgId)))
    return {
      ok: false,
      status: 403,
      code: "ATTACHMENT_ARCHIVE_FORBIDDEN",
      message: "Only an organization administrator can download all files.",
    }
  const types: AttachmentTargetType[] = []
  for (const type of Object.keys(FOLDERS) as AttachmentTargetType[]) {
    const target = ATTACHMENT_TARGETS[type]
    if (target && (await deps.can(userId, target.read, orgId))) types.push(type)
  }
  return types
}

/** Every active file of the allowed kinds, in archive order, with its final path. */
async function listArchiveFiles(
  deps: ArchiveDeps,
  orgId: string,
  types: AttachmentTargetType[]
): Promise<ArchiveFile[]> {
  const rows = await deps.db
    .select()
    .from(attachments)
    .where(and(eq(attachments.orgId, orgId), eq(attachments.status, "active")))
    .orderBy(
      asc(attachments.targetType),
      asc(attachments.targetId),
      asc(attachments.uploadedAt),
      asc(attachments.id)
    )
  const kept = rows.filter((r) =>
    types.includes(r.targetType as AttachmentTargetType)
  )

  const labels = new Map<string, string>()
  const label = (targetType: string, id: string) =>
    labels.get(`${targetType}:${id}`)
  const put = (targetType: string, id: string, text: string) =>
    labels.set(`${targetType}:${id}`, text)
  if (kept.some((r) => r.targetType === "sales_invoice"))
    for (const r of await deps.db
      .select({ id: salesInvoices.id, number: salesInvoices.number })
      .from(salesInvoices)
      .where(eq(salesInvoices.orgId, orgId)))
      // A draft holds no number until it is issued (#2145). An unlabelled target is named by its id
      // in `document` below, so a draft's attachments keep a folder without inventing a number.
      if (r.number) put("sales_invoice", r.id, r.number)
  if (kept.some((r) => r.targetType === "vendor_bill"))
    for (const r of await deps.db
      .select({ id: vendorBills.id, number: vendorBills.number })
      .from(vendorBills)
      .where(eq(vendorBills.orgId, orgId)))
      put("vendor_bill", r.id, r.number)
  if (kept.some((r) => r.targetType === "item"))
    for (const r of await deps.db
      .select({ id: items.id, name: items.name, sku: items.sku })
      .from(items)
      .where(eq(items.orgId, orgId)))
      put("item", r.id, r.sku ? `${r.sku} - ${r.name}` : r.name)

  const used = new Set<string>()
  const folderOwner = new Map<string, string>()
  const out: ArchiveFile[] = kept.map((r) => {
    const document = label(r.targetType, r.targetId) ?? r.targetId
    let folder = safePathPart(document, r.targetId.slice(0, 8))
    // Two documents with the same label (items can share a name across kinds) get different folders.
    const folderKey = `${r.targetType}/${folder}`.toLowerCase()
    const owner = folderOwner.get(folderKey)
    if (owner && owner !== r.targetId)
      folder = `${folder} (${r.targetId.slice(0, 8)})`
    else folderOwner.set(folderKey, r.targetId)
    const path = uniquePath(
      `${FOLDERS[r.targetType as AttachmentTargetType]}/${folder}/${safePathPart(r.fileName, "file", 120)}`,
      used
    )
    return {
      id: r.id,
      path,
      document,
      targetType: r.targetType,
      fileName: r.fileName,
      contentType: r.contentType,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      uploadedAt: r.uploadedAt,
    }
  })
  // Final order is by path, so a part holds whole folders where it can.
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
}

export async function getArchiveManifest(
  deps: ArchiveDeps,
  input: { orgId: string; userId: string }
): Promise<{ ok: true; data: ArchiveManifest } | ArchiveFailure> {
  const types = await allowedTypes(deps, input.orgId, input.userId)
  if (!Array.isArray(types)) return types
  const files = await listArchiveFiles(deps, input.orgId, types)
  const parts = packParts(files.map((f) => f.sizeBytes))
  return {
    ok: true,
    data: {
      totalFiles: files.length,
      totalBytes: files.reduce((s, f) => s + f.sizeBytes, 0),
      parts: parts.map((p, i) => ({
        part: i + 1,
        files: p.end - p.start,
        bytes: p.bytes,
      })),
    },
  }
}

const csvCell = (v: string | number) => {
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function buildArchivePart(
  deps: ArchiveDeps,
  input: { orgId: string; userId: string; part: number; now?: Date }
): Promise<
  { ok: true; data: { zip: Buffer; fileName: string } } | ArchiveFailure
> {
  const types = await allowedTypes(deps, input.orgId, input.userId)
  if (!Array.isArray(types)) return types
  const files = await listArchiveFiles(deps, input.orgId, types)
  const parts = packParts(files.map((f) => f.sizeBytes))
  const p = parts[input.part - 1]
  if (!p)
    return {
      ok: false,
      status: 404,
      code: "ATTACHMENT_NOT_FOUND",
      message: "Not found.",
    }
  const entries: { name: string; data: Buffer }[] = []
  const index = [
    "path,document,file_name,content_type,size_bytes,sha256,uploaded_at,status",
  ]
  for (const f of files.slice(p.start, p.end)) {
    const bytes = await deps.store.get(input.orgId, f.id)
    // A missing file is listed, never skipped silently.
    if (bytes) entries.push({ name: f.path, data: Buffer.from(bytes) })
    index.push(
      [
        f.path,
        f.document,
        f.fileName,
        f.contentType,
        f.sizeBytes,
        f.sha256,
        f.uploadedAt.toISOString(),
        bytes ? "included" : "missing",
      ]
        .map(csvCell)
        .join(",")
    )
  }
  entries.unshift({
    name: `index-part-${input.part}.csv`,
    data: Buffer.from(index.join("\n") + "\n", "utf8"),
  })
  const day = (input.now ?? new Date()).toISOString().slice(0, 10)
  return {
    ok: true,
    data: {
      zip: zipStore(entries),
      fileName: `attachments-${day}-part-${input.part}-of-${parts.length}.zip`,
    },
  }
}
