import { type PackageEntity, type PackageManifest, verifyManifest } from "./migration-package.js"
import { readZip, type ZipCode } from "./zip-reader.js"

/**
 * Opens a migration package for import (interoperability.md section 5): strict ZIP read, manifest
 * parse and verification, then an ordered plan of per-entity steps. Pure. Each step becomes an
 * ordinary import job for that entity, so resume is "skip the entities already done".
 */

export type PackageOpenCode = ZipCode | "PACKAGE_NO_MANIFEST" | "PACKAGE_MANIFEST_INVALID" | "PACKAGE_VERIFY_FAILED"

export interface PackageStep {
  entity: PackageEntity
  file: string
  rowCount: number
  csv: Buffer
  /** Records the exporter could not carry; shown to the user before import, never hidden. */
  omittedCount: number
  missingRelations: number
}

export type PackageOpen =
  | { ok: true; manifest: PackageManifest; steps: PackageStep[] }
  | { ok: false; code: PackageOpenCode; message: string; problems?: string[] }

export function openMigrationPackage(bytes: Uint8Array): PackageOpen {
  const zip = readZip(bytes)
  if (!zip.ok) return { ok: false, code: zip.code, message: zip.message }
  const raw = zip.files.get("manifest.json")
  if (!raw) return { ok: false, code: "PACKAGE_NO_MANIFEST", message: "The package has no manifest.json" }
  let manifest: PackageManifest
  try {
    manifest = JSON.parse(raw.toString("utf8")) as PackageManifest
  } catch {
    return { ok: false, code: "PACKAGE_MANIFEST_INVALID", message: "manifest.json is not valid JSON" }
  }
  if (!manifest || typeof manifest !== "object" || !Array.isArray(manifest.entities)) {
    return { ok: false, code: "PACKAGE_MANIFEST_INVALID", message: "manifest.json has no entity list" }
  }
  const check = verifyManifest(manifest, zip.files)
  if (!check.ok) return { ok: false, code: "PACKAGE_VERIFY_FAILED", message: "The package does not match its manifest", problems: check.problems }
  const steps = manifest.entities.map((e) => ({
    entity: e.entity,
    file: e.file,
    rowCount: e.rowCount,
    csv: zip.files.get(e.file)!,
    omittedCount: e.omitted.reduce((n, o) => n + (o.count ?? 1), 0),
    missingRelations: e.missingRelations,
  }))
  return { ok: true, manifest, steps }
}

/** Next entity to import: the first step not yet completed. Order is the manifest's dependency order. */
export function nextPackageStep(steps: readonly PackageStep[], done: ReadonlySet<PackageEntity>): PackageStep | null {
  return steps.find((s) => !done.has(s.entity)) ?? null
}

/** Resume is only safe when completed entities form a prefix of the plan; otherwise a later file may point at missing records. */
export function resumeIsConsistent(steps: readonly PackageStep[], done: ReadonlySet<PackageEntity>): boolean {
  let gap = false
  for (const s of steps) {
    if (!done.has(s.entity)) gap = true
    else if (gap) return false
  }
  return true
}
