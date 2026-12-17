/**
 * The employee name a claim row is described by (#1611). `employeeId` is a
 * raw id, so every label that names the claim's employee — the desktop row
 * menu's aria-label and the mobile card's actions label — shows the
 * resolved name or the localized `unknownEmployee` copy. The raw id never
 * reaches a label a screen reader reads.
 */
export function formatClaimEmployeeName(
  employeeId: string,
  resolveName: (employeeId: string) => string | null,
  unknownEmployee: string
): string {
  return resolveName(employeeId) ?? unknownEmployee
}
