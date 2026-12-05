type Mode = { key: string; order: number; retired: boolean }
type Section = { modeKey: string; key: string; order: number }
type ModuleAssignment = {
  modeKey: string
  sectionKey: string
  moduleKey: string
  order: number
}
type WidgetAssignment = {
  modeKey: string
  widgetKey: string
  order: number
  size: string
}

export const byOrder = <T extends { order: number }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.order - b.order)

/** Active modes in display order; retired ones are history only. */
export const activeModes = <T extends Mode>(modes: T[]): T[] =>
  byOrder(modes.filter((m) => !m.retired))

export const sectionsOf = <T extends Section>(
  sections: T[],
  modeKey: string
): T[] => byOrder(sections.filter((s) => s.modeKey === modeKey))

export const modulesOf = <T extends ModuleAssignment>(
  rows: T[],
  modeKey: string,
  sectionKey: string
): T[] =>
  byOrder(
    rows.filter((r) => r.modeKey === modeKey && r.sectionKey === sectionKey)
  )

export const widgetsOf = <T extends WidgetAssignment>(
  rows: T[],
  modeKey: string
): T[] => byOrder(rows.filter((r) => r.modeKey === modeKey))

/** Next free order value: appended rows go last. */
export const nextOrder = (rows: { order: number }[]): number =>
  rows.reduce((max, r) => Math.max(max, r.order + 1), 0)

/** Modules the admin can still assign: in the allow-list and not already used in the mode. */
export const assignableModules = (
  allowList: string[],
  rows: ModuleAssignment[],
  modeKey: string
): string[] => {
  const used = new Set(
    rows.filter((r) => r.modeKey === modeKey).map((r) => r.moduleKey)
  )
  return allowList.filter((k) => !used.has(k))
}

const KEY = /^[a-z][a-z0-9-]*$/
export const isValidKey = (v: string): boolean => v.length <= 60 && KEY.test(v)
