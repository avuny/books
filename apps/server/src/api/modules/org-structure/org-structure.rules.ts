/**
 * SPEC §4 R1 — the department parent chain must not cycle. Walks
 * `parent_id` upward from the proposed parent; reaching the
 * department's own id (or a chain deeper than 100, i.e. already
 * corrupt) is a cycle. A parent row that no longer resolves ends the
 * walk (soft references: a dangling link is not a cycle). Pure: the
 * walk is driven by a `findParent` lookup the service supplies, so
 * the rule stays unit-testable without a repository.
 */
export async function wouldCreateDepartmentCycle(
  departmentId: string,
  newParentId: string,
  findParent: (id: string) => Promise<string | null | undefined>
): Promise<boolean> {
  let currentId: string | null | undefined = newParentId
  let depth = 0
  while (currentId !== null && currentId !== undefined) {
    if (currentId === departmentId) return true
    depth += 1
    if (depth > 100) return true
    currentId = await findParent(currentId)
  }
  return false
}

/**
 * SPEC §4 R3 — planned headcount is advice only. Exceeding it warns,
 * never blocks. `vacancyCount` is the plan minus ACTIVE holders,
 * floored at 0 — null when no headcount is planned.
 */
export function vacancyForPosition(
  headcountPlanned: number | null,
  activeHolders: number
): { vacancyCount: number | null; headcountExceeded: boolean } {
  if (headcountPlanned === null) {
    return { vacancyCount: null, headcountExceeded: false }
  }
  return {
    vacancyCount: Math.max(0, headcountPlanned - activeHolders),
    headcountExceeded: activeHolders > headcountPlanned,
  }
}

/**
 * SPEC §4 R2 — a department is deletable only when nothing references
 * it: no employees with this department, no positions in it, and no
 * child departments (a child would be orphaned from the tree).
 */
export function isDepartmentDeletable(references: {
  employeeCount: number
  positionCount: number
  childDepartmentCount: number
}): boolean {
  return (
    references.employeeCount === 0 &&
    references.positionCount === 0 &&
    references.childDepartmentCount === 0
  )
}

/** SPEC §4 R2 — a position is deletable only when no employee holds it. */
export function isPositionDeletable(references: {
  employeeCount: number
}): boolean {
  return references.employeeCount === 0
}

/** SPEC §4 R2 — a grade is deletable only when no position uses it. */
export function isGradeDeletable(references: { positionCount: number }): boolean {
  return references.positionCount === 0
}

/** A salary band is valid when min is absent, max is absent, or min <= max. */
export function isValidSalaryBand(
  min: number | null | undefined,
  max: number | null | undefined
): boolean {
  if (min == null || max == null) return true
  return min <= max
}

// ── exported rules object (Party pattern) ──────────────────────────────────

export const orgStructureRules = {
  wouldCreateDepartmentCycle,
  vacancyForPosition,
  isDepartmentDeletable,
  isPositionDeletable,
  isGradeDeletable,
  isValidSalaryBand,
}

export type OrgStructureRules = typeof orgStructureRules
