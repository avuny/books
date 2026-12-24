/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the values returned here, so if a
 * hook name or response shape differs, this is the one place to fix.
 *
 * Assumed (same as invitation-api): every response is the `{ success, data }`
 * body, so `query.data.data` is the payload and `mutateAsync(...).data` is the DTO.
 */
import { useMemo } from "react"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import {
  hasPermission,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"

import {
  getGetMemberRolesQueryKey,
  getGetMyPermissionsQueryKey,
  getListOrganizationUsersQueryKey,
  getListRolesQueryKey,
  useGetMemberRoles,
  useGetMyPermissions,
  useListOrganizationUsers,
  useListRoles,
  useRemoveOrganizationUser,
  useSetMemberRoles,
  useSetOrganizationUserStatus,
  useTransferOrganizationOwnership,
  useUpdateOrganizationUser,
} from "@/api"

import type {
  MemberRoleOption,
  MemberStatusFilter,
  OrganizationUserDto,
} from "./types"

const NO_MEMBERS: OrganizationUserDto[] = []
const NO_ROLE_OPTIONS: MemberRoleOption[] = []
const NO_ROLE_IDS: string[] = []

/* --------------------------------- queries -------------------------------- */

export type MemberListParams = {
  /** 1-based. */
  page: number
  pageSize: number
  status: MemberStatusFilter
  /** Already debounced; empty means no search. */
  search: string
}

/** Members of one organization. */
export function useMemberList(
  orgId: string,
  { page, pageSize, status, search }: MemberListParams
) {
  const query = useListOrganizationUsers(
    orgId,
    {
      page,
      pageSize,
      // The query schema takes "true" | "false" strings.
      isActive:
        status === "all" ? undefined : status === "active" ? "true" : "false",
      search: search || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  return {
    members: query.data?.data.items ?? NO_MEMBERS,
    total: query.data?.data.total ?? 0,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

/**
 * What the signed-in user may do with members; used to show or hide actions.
 * The server is the authority: these keys only decide what the UI offers, so if
 * your permission catalog names an action differently, change it here.
 * Transferring ownership is owner-only, so it follows `isOwner`, not a key.
 */
const PERMISSION_KEYS = {
  read: "read:organization-user",
  update: "update:organization-user",
  remove: "remove:organization-user",
  // The role routes gate on these, not on the member keys above: reading the
  // current roles and the role list needs `read:role`, replacing them needs
  // `assign:role`. The dialog needs both, so the action follows both.
  readRole: "read:role",
  assignRole: "assign:role",
} as const

export function useMemberAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data

  return useMemo(() => {
    if (!snapshot) {
      return {
        canRead: false,
        canUpdate: false,
        canRemove: false,
        canTransferOwnership: false,
        canChangeRoles: false,
      }
    }
    // The generated type marks `effect` and `resourceId` optional (zod defaults).
    const permissions: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map((statement) => ({
        effect: statement.effect === "deny" ? "deny" : "allow",
        resource: statement.resource as PermissionStatement["resource"],
        action: statement.action as PermissionStatement["action"],
        resourceId: statement.resourceId ?? "*",
      })),
    }
    return {
      canRead: hasPermission(permissions, PERMISSION_KEYS.read),
      canUpdate: hasPermission(permissions, PERMISSION_KEYS.update),
      canRemove: hasPermission(permissions, PERMISSION_KEYS.remove),
      canTransferOwnership: snapshot.isOwner,
      canChangeRoles:
        hasPermission(permissions, PERMISSION_KEYS.readRole) &&
        hasPermission(permissions, PERMISSION_KEYS.assignRole),
    }
  }, [snapshot])
}

/* ------------------------------ member roles ------------------------------ */

/** Every role this organization can assign, system and custom alike. */
export function useAssignableRoles(orgId: string, enabled: boolean) {
  const query = useListRoles(orgId, { pageSize: 100 }, { query: { enabled } })
  const roles = useMemo<MemberRoleOption[]>(
    () =>
      query.data?.data.items.map((role) => ({
        id: role.id,
        name: role.name,
        description: role.description ?? null,
        isSystem: role.isSystem,
      })) ?? NO_ROLE_OPTIONS,
    [query.data]
  )

  return {
    roles,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

/** The roles one member currently holds; idle until a member is chosen. */
export function useMemberRoleIds(orgId: string, memberId: string | null) {
  const query = useGetMemberRoles(orgId, memberId ?? "", {
    query: { enabled: memberId !== null },
  })
  const roleIds = useMemo<string[]>(
    () => query.data?.data.roles.map((role) => role.id) ?? NO_ROLE_IDS,
    [query.data]
  )

  return {
    roleIds,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

/* -------------------------------- mutations ------------------------------- */

function useInvalidateMembers(orgId: string) {
  const queryClient = useQueryClient()

  return () =>
    queryClient.invalidateQueries({
      queryKey: getListOrganizationUsersQueryKey(orgId),
    })
}

/** `mutateAsync({ orgId, memberId, data: { username } })` */
export function useUpdateMemberMutation(orgId: string) {
  const invalidate = useInvalidateMembers(orgId)
  return useUpdateOrganizationUser({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, memberId, data: { isActive } })` */
export function useSetMemberStatusMutation(orgId: string) {
  const invalidate = useInvalidateMembers(orgId)
  return useSetOrganizationUserStatus({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, memberId })` — ends the membership, keeps the history. */
export function useRemoveMemberMutation(orgId: string) {
  const invalidate = useInvalidateMembers(orgId)
  return useRemoveOrganizationUser({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, data: { newOwnerMemberId, confirmCode } })` */
export function useTransferOwnershipMutation(orgId: string) {
  const queryClient = useQueryClient()
  const invalidateMembers = useInvalidateMembers(orgId)

  return useTransferOrganizationOwnership({
    mutation: {
      // The previous owner's abilities change, so refresh the permissions too.
      onSuccess: () =>
        Promise.all([
          invalidateMembers(),
          queryClient.invalidateQueries({
            queryKey: getGetMyPermissionsQueryKey(orgId),
          }),
        ]),
    },
  })
}

/** `mutateAsync({ orgId, memberId, data: { roleIds } })` — replaces the set. */
export function useSetMemberRolesMutation(orgId: string) {
  const queryClient = useQueryClient()
  return useSetMemberRoles({
    mutation: {
      onSuccess: (_data, variables) =>
        Promise.all([
          queryClient.invalidateQueries({
            queryKey: getGetMemberRolesQueryKey(orgId, variables.memberId),
          }),
          // Role member counts move with the assignment.
          queryClient.invalidateQueries({
            queryKey: getListRolesQueryKey(orgId),
          }),
        ]),
    },
  })
}
