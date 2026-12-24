import { ParseError } from "../parser/limits.js"

/**
 * The reason a workbook was refused, grouped into what the person reading it can act on (#1619).
 *
 * The guard distinguishes six internal reasons (`xlsx-guard.ts`), but three of them are the same
 * instruction to a user: a macro/link/embedded object has to be removed, a package that is huge once
 * unpacked has to be saved as a plain copy, and a malformed archive cannot be opened at all. Naming
 * the group instead of the raw reason is the difference between "refused for safety" and knowing
 * what to do next.
 */
const UNSAFE_REASON_GROUP: Record<string, "parts" | "size" | "structure"> = {
  "blocked-part": "parts",
  ratio: "size",
  entries: "size",
  "uncompressed-size": "size",
  zip64: "size",
  path: "structure",
}

/**
 * The translation key for a parse failure, or `null` when the error is not a parse failure at all
 * (the caller then falls back to the API error message).
 *
 * A guard refusal carries its reason in `detail.reason`; when it is one this build knows, the key is
 * the reason's own sentence rather than the code's list of every possible refusal.
 */
export function parseErrorMessageKey(error: unknown): string | null {
  if (!(error instanceof ParseError)) return null
  if (error.code === "UNSAFE_FILE") {
    const reason = error.detail?.reason
    const group =
      typeof reason === "string" ? UNSAFE_REASON_GROUP[reason] : undefined
    if (group) return `import.parseErrors.UNSAFE_FILE_REASONS.${group}`
  }
  return `import.parseErrors.${error.code}`
}

/**
 * The step the wizard may move to once the first parse has been attempted (#1619).
 *
 * A failed parse must leave the wizard on the upload step: advancing with `parsed === null` kept the
 * failed file's settings, so the next file was parsed with the previous file's format and a CSV that
 * had just worked failed as a workbook. Only a table that actually parsed opens the format step.
 */
export function nextStepAfterParse(
  parsed: unknown | null
): "format" | "upload" {
  return parsed ? "format" : "upload"
}
