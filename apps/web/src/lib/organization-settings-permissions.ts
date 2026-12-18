import { hasPermission, type PermissionSnapshot, type PermissionStatement } from "@avuny/contracts"

/**
 * Whether this caller may change the organization's module and feature switches (#1630).
 *
 * Presentation only. Both write routes require `update:organization` on the server
 * (`PUT /organizations/{orgId}/modules/{key}` and `PUT .../features/{key}`), and the server refuses the
 * write whatever this returns. Reading the same statement here is what stops a read-only Viewer being
 * offered a control that cannot work: the refusal was always right, offering the control was the bug.
 */
export function canUpdateOrganizationSettings(snapshot: PermissionSnapshot): boolean {
  return hasPermission(snapshot, "update:organization" as never)
}

/**
 * The permission snapshot the API returns, in the shape `hasPermission` takes. Kept here rather than in
 * each feature so the two switch screens cannot drift from each other about who may write.
 */
export function toPermissionSnapshot(data: {
  isOwner?: boolean
  statements?: {
    effect?: string
    resource: string
    action: string
    resourceId?: string | null
  }[]
}): PermissionSnapshot {
  return {
    isOwner: data.isOwner ?? false,
    statements: (data.statements ?? []).map(
      (s): PermissionStatement => ({
        effect: s.effect === "deny" ? "deny" : "allow",
        resource: s.resource as PermissionStatement["resource"],
        action: s.action as PermissionStatement["action"],
        resourceId: s.resourceId ?? "*",
      })
    ),
  }
}
