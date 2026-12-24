import type { RoleModeRowOption } from "../forms/role-form-types"

/**
 * The rows grouped under the application that offers them (#735 item 9).
 *
 * Only when the catalog spans more than one application: two applications can each offer a mode
 * whose label reads the same, and a flat list gives an editor no way to tell which is which. A
 * single-application organization keeps exactly the flat list it had, so the screen that shipped in
 * #1490 does not change shape for the common case.
 */
export function groupRowsByApplication(
  rows: readonly RoleModeRowOption[],
  locale: "en" | "ar"
): {
  applicationKey: string
  label: string | null
  rows: RoleModeRowOption[]
}[] {
  const byApplication = new Map<string, RoleModeRowOption[]>()
  for (const row of rows) {
    const bucket = byApplication.get(row.applicationKey)
    if (bucket) bucket.push(row)
    else byApplication.set(row.applicationKey, [row])
  }
  if (byApplication.size <= 1) {
    return [
      {
        applicationKey: rows[0]?.applicationKey ?? "",
        label: null,
        rows: [...rows],
      },
    ]
  }
  return [...byApplication.entries()].map(([applicationKey, groupRows]) => {
    const first = groupRows.find((row) => row.applicationLabel)
    return {
      applicationKey,
      label: first?.applicationLabel ? first.applicationLabel[locale] : null,
      rows: groupRows,
    }
  })
}
