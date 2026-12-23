/**
 * The one atomic JSONB merge primitive for translation maps (#1946 Phase 0).
 *
 * `col || patch` is a single-statement merge: Postgres evaluates the right-hand
 * side against the row version it locks, so two updates that touch different
 * locales both land. Reading the whole map into application code, editing it and
 * writing it back does not: the second writer overwrites the first, which is why
 * the contract calls that a review rejection.
 *
 * Usage inside one statement:
 *   db.update(table).set({ translations: mergeTranslationPatch(table.translations, plan.patch) })
 *
 * The English base is its own column and never travels in this patch, so a write
 * that only changes the base does not touch the map.
 */
import { sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

export const mergeTranslationPatch = (
  column: AnyPgColumn,
  patch: Readonly<Record<string, string>>
): SQL => {
  if (Object.keys(patch).length === 0) {
    throw new Error("mergeTranslationPatch needs at least one locale to merge")
  }
  return sql`${column} || ${JSON.stringify(patch)}::jsonb`
}
