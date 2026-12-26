/**
 * The atomic-merge plan (#1946 Phase 0).
 *
 * A write never reads the whole map, edits it and writes it back: two agents
 * editing different locales of the same row would lose one of the changes. A
 * write becomes a patch of only the locales it changes, and the database applies
 * it with one JSONB merge expression (`col || patch`), which Postgres evaluates
 * against the row it locks, so concurrent patches to different locales both
 * survive.
 *
 * `packages/db` owns that one SQL primitive (`mergeTranslationPatch`); this module
 * owns the shape it takes, so the plan is testable without a database.
 */
import type { ValidatedTranslationWrite } from "./validation.js"

export interface TranslationMergePlan {
  /** Locales this write changes. Base excluded: the base is its own column. */
  patch: Record<string, string>
  /** The base column value, when the write carried `en`. */
  base?: string
}

export const planTranslationMerge = (write: ValidatedTranslationWrite): TranslationMergePlan =>
  write.base === undefined
    ? { patch: { ...write.translations } }
    : { patch: { ...write.translations }, base: write.base }

/** True when the plan would change nothing, so the caller can skip the statement. */
export const isEmptyTranslationMerge = (plan: TranslationMergePlan): boolean =>
  plan.base === undefined && Object.keys(plan.patch).length === 0
