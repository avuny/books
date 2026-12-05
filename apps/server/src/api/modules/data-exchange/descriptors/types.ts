import type { TargetField } from "@avuny/contracts"

export type DescriptorOperation = "create" | "update"

/** Outcome of writing one validated row through the owning module service. */
export type WriteOutcome = { ok: true; id: string } | { ok: false; code: string; message: string }

/** A target field that points at another entity. The cell holds an id, external id, natural key or name. */
export interface DescriptorReference {
  field: string
  /** Descriptor key of the entity the field points at (its own key for a parent field). */
  entity: string
}

export interface EntityDescriptor {
  key: string
  label: { en: string; ar: string }
  /** Permission keys that allow importing this entity. */
  permissions: { create: string; update: string }
  /** Destination fields, used by the mapping step. */
  targets: readonly TargetField[]
  /** Natural key columns (target field keys) used for duplicate detection in file and database. */
  naturalKey: readonly string[]
  /** Keys that can identify an existing record, strongest first (`kind:value`). Defaults to the natural key. */
  matchKeys?(row: Record<string, unknown>): string[]
  /** Turns a mapped row into the create input (for example flat email, phone and address columns into lists). */
  prepare?(row: Record<string, unknown>): Record<string, unknown>
  /** Document entity: several rows (lines) share one natural key (the document key) and become one record. */
  group?: boolean
  /** Reference fields resolved before the create schema runs. */
  references?: readonly DescriptorReference[]
  /** Normalizes the natural key of a mapped row for comparison (for example lower case). */
  keyOf(row: Record<string, unknown>): string
  /** Validates a mapped row with the module create schema. Returns field issues, or the parsed input. */
  validate(row: Record<string, unknown>): { ok: true; value: unknown } | { ok: false; issues: { field: string; message: string }[] }
  /** Validates a mapped row that updates an existing record: required create fields may be absent (a blank cell keeps the existing value). Falls back to validate when the descriptor has no update shape. */
  validateUpdate?(row: Record<string, unknown>): { ok: true; value: unknown } | { ok: false; issues: { field: string; message: string }[] }
}

