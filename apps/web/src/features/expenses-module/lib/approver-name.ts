/**
 * The decided-by text on the claims list (#1607). `decidedBy` is a user
 * id, so the list shows the approver's permitted display name, a readable
 * localized fallback when that name cannot be resolved, or the empty
 * placeholder before a decision. The raw id never reaches the cell.
 */
export const APPROVER_PLACEHOLDER = "\u2014"

export function formatApproverName(
  decidedBy: string | null,
  resolveName: (userId: string) => string | null,
  nameNotShown: string
): string {
  if (!decidedBy) return APPROVER_PLACEHOLDER
  return resolveName(decidedBy) ?? nameNotShown
}
