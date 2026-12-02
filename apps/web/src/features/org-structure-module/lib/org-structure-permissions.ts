import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type {
  OrgStructureAbilities,
  ResourceAbilities,
} from "../types.js"

/**
 * Pure permission derivation for the org-structure UI. Hiding is cosmetic
 * only; the server enforces every permission. One derivation per
 * resource so each screen only asks about its own resource; the tab
 * screens (branches inside Departments, grades inside Positions) derive
 * the tab resource separately and hide the tab without its list grant.
 * `read_sensitive:hr_grade` is the only sensitive grant in this module
 * (grade salary band); the other resources never grant it.
 */
export function deriveResourceAbilities(
  snapshot: PermissionSnapshot,
  resource: "hr_department" | "hr_position" | "hr_branch" | "hr_grade",
): ResourceAbilities {
  return {
    canList: hasPermission(snapshot, `list:${resource}`),
    canCreate: hasPermission(snapshot, `create:${resource}`),
    canRead: hasPermission(snapshot, `read:${resource}`),
    canUpdate: hasPermission(snapshot, `update:${resource}`),
    canDelete: hasPermission(snapshot, `delete:${resource}`),
    canReadSensitive: hasPermission(snapshot, `read_sensitive:${resource}`),
  }
}

export function deriveDepartmentAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return deriveResourceAbilities(snapshot, "hr_department")
}

export function derivePositionAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return deriveResourceAbilities(snapshot, "hr_position")
}

export function deriveBranchAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return deriveResourceAbilities(snapshot, "hr_branch")
}

export function deriveGradeAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return deriveResourceAbilities(snapshot, "hr_grade")
}

export function deriveOrgStructureAbilities(
  snapshot: PermissionSnapshot,
): OrgStructureAbilities {
  return {
    department: deriveDepartmentAbilities(snapshot),
    position: derivePositionAbilities(snapshot),
    branch: deriveBranchAbilities(snapshot),
    grade: deriveGradeAbilities(snapshot),
  }
}
