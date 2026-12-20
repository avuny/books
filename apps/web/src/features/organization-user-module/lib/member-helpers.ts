import type { MemberStatus, OrganizationUserDto } from "../types"

type WithActive = Pick<OrganizationUserDto, "isActive">

export const getMemberStatus = (member: WithActive): MemberStatus =>
  member.isActive ? "active" : "inactive"

export const canEditMember = (_member: OrganizationUserDto): boolean => true

export const canToggleMemberStatus = (_member: OrganizationUserDto): boolean =>
  true

/** Only a live membership can be removed; the server is the authority either way. */
export const canRemoveMember = (member: WithActive): boolean =>
  member.isActive

/** Only an active member can hold roles; the server refuses the rest. */
export const canChangeMemberRoles = (member: WithActive): boolean =>
  member.isActive

/** Toggles one role id in the selected set, keeping the rest untouched. */
export const toggleRoleId = (
  selected: readonly string[],
  roleId: string
): string[] =>
  selected.includes(roleId)
    ? selected.filter((id) => id !== roleId)
    : [...selected, roleId]

/** True when two role-id sets name the same roles, in any order. */
export const sameRoleIds = (
  a: readonly string[],
  b: readonly string[]
): boolean => a.length === b.length && a.every((id) => b.includes(id))

/**
 * Held roles first, each group keeping the server's order, so the member's
 * current assignments are visible without scrolling the role list.
 */
export const heldRolesFirst = <T extends { id: string }>(
  roles: readonly T[],
  heldRoleIds: readonly string[]
): T[] => [
  ...roles.filter((role) => heldRoleIds.includes(role.id)),
  ...roles.filter((role) => !heldRoleIds.includes(role.id)),
]

/** The new owner must be an active member (server checks validity). */
export const canTransferOwnershipTo = (member: WithActive): boolean =>
  member.isActive
