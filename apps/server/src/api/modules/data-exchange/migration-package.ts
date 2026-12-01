import { createHash } from "node:crypto"
import { zipStore } from "./export-xlsx.js"

/**
 * Migration package (export.md section 5, interoperability.md section 5, AC21): a ZIP of one CSV
 * per entity plus a manifest with the entity order, row counts, omitted records and a SHA-256
 * per file. Pure functions: callers read the data through the export path with the user's
 * permissions, so forbidden fields never reach this module.
 */

/** Dependency order: a file only references entities listed before it. */
export const PACKAGE_ENTITY_ORDER = [
  "unit",
  "item_category",
  "payment_term",
  "warehouse",
  "warehouse_location",
  "accounting",
  "customer",
  "vendor",
  "item",
  "opening_balance",
  "journal_entry",
  "sales_order",
  "purchase_order",
] as const
export type PackageEntity = (typeof PACKAGE_ENTITY_ORDER)[number]

/** Scope 3 (historical transactions) is not offered: posted history is not migrated yet. */
export const PACKAGE_SCOPES = {
  MASTER_DATA: ["unit", "item_category", "payment_term", "warehouse", "warehouse_location", "accounting", "customer", "vendor", "item"],
  MASTER_AND_OPENING: [
    "unit",
    "item_category",
    "payment_term",
    "warehouse",
    "warehouse_location",
    "accounting",
    "customer",
    "vendor",
    "item",
    "opening_balance",
  ],
  FULL: PACKAGE_ENTITY_ORDER,
} as const satisfies Record<string, readonly PackageEntity[]>
export type PackageScope = keyof typeof PACKAGE_SCOPES

export interface PackageOmission {
  code: "COMPAT_FIELD_DROPPED" | "COMPAT_RECORD_OMITTED" | "COMPAT_VALUE_APPROXIMATED" | "FIELD_FORBIDDEN"
  detail: string
  count?: number
}

export interface PackageEntityInput {
  entity: PackageEntity
  csv: Buffer
  rowCount: number
  omitted?: readonly PackageOmission[]
  missingRelations?: number
}

export interface PackageManifest {
  format: "avuny-migration-package"
  version: 1
  scope: PackageScope
  createdAt: string
  entities: {
    entity: PackageEntity
    file: string
    rowCount: number
    bytes: number
    sha256: string
    omitted: PackageOmission[]
    missingRelations: number
  }[]
}

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex")
const fileName = (e: PackageEntity) => `${e}.csv`

export type PackageResult = { ok: true; zip: Buffer; manifest: PackageManifest } | { ok: false; message: string }

export function buildMigrationPackage(scope: PackageScope, inputs: readonly PackageEntityInput[], now: Date = new Date()): PackageResult {
  const allowed = new Set<PackageEntity>(PACKAGE_SCOPES[scope])
  const seen = new Set<PackageEntity>()
  for (const i of inputs) {
    if (!allowed.has(i.entity)) return { ok: false, message: `${i.entity} is not part of scope ${scope}` }
    if (seen.has(i.entity)) return { ok: false, message: `${i.entity} appears twice` }
    seen.add(i.entity)
  }
  const ordered = PACKAGE_ENTITY_ORDER.flatMap((e) => inputs.filter((i) => i.entity === e))
  const manifest: PackageManifest = {
    format: "avuny-migration-package",
    version: 1,
    scope,
    createdAt: now.toISOString(),
    entities: ordered.map((i) => ({
      entity: i.entity,
      file: fileName(i.entity),
      rowCount: i.rowCount,
      bytes: i.csv.length,
      sha256: sha256(i.csv),
      omitted: [...(i.omitted ?? [])],
      missingRelations: i.missingRelations ?? 0,
    })),
  }
  const zip = zipStore([
    { name: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2), "utf8") },
    ...ordered.map((i) => ({ name: fileName(i.entity), data: i.csv })),
  ])
  return { ok: true, zip, manifest }
}

export type ManifestCheck = { ok: true } | { ok: false; problems: string[] }

/** Checks a manifest against file bytes: order, checksums, sizes, unknown or missing files. */
export function verifyManifest(manifest: PackageManifest, files: ReadonlyMap<string, Buffer>): ManifestCheck {
  const problems: string[] = []
  if (manifest.format !== "avuny-migration-package" || manifest.version !== 1) problems.push("Unknown package format or version")
  const allowed = PACKAGE_SCOPES[manifest.scope] as readonly PackageEntity[] | undefined
  if (!allowed) problems.push(`Unknown scope ${String(manifest.scope)}`)
  let last = -1
  for (const e of manifest.entities) {
    const pos = PACKAGE_ENTITY_ORDER.indexOf(e.entity)
    if (pos < 0 || (allowed && !allowed.includes(e.entity))) problems.push(`${e.entity} is not allowed in this package`)
    else if (pos <= last) problems.push(`${e.entity} is out of dependency order`)
    last = Math.max(last, pos)
    if (e.file !== fileName(e.entity)) {
      problems.push(`${e.entity} has an unexpected file name`)
      continue
    }
    const data = files.get(e.file)
    if (!data) problems.push(`${e.file} is missing`)
    else {
      if (data.length !== e.bytes) problems.push(`${e.file} has a different size than the manifest`)
      if (sha256(data) !== e.sha256) problems.push(`${e.file} does not match its checksum`)
    }
  }
  const listed = new Set(manifest.entities.map((e) => e.file))
  for (const name of files.keys()) if (name !== "manifest.json" && !listed.has(name)) problems.push(`${name} is not listed in the manifest`)
  return problems.length === 0 ? { ok: true } : { ok: false, problems }
}
