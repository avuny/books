/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here,
 * so if a hook name or response shape differs, this is the one place to fix.
 */
import { useMemo } from "react"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  hasPermission,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"

import {
  getGetRoleQueryKey,
  getListRoleOptionsQueryKey,
  getListRolesQueryKey,
  listRoleOptions,
  useCreateRole,
  useDeleteRole,
  useGetMyPermissions,
  useGetPermissionCatalog,
  useGetRole,
  useListRoles,
  useUpdateRole,
} from "@/api"

import type {
  PermissionGroup,
  RoleDto,
  RoleListItemDto,
  RoleModeOption,
  RoleScope,
} from "./types"
import { useCursorOptions } from "../lib/options/use-cursor-options"
import { customInstance } from "@/mutator/custom-instance"
import { normalizeModeCatalog } from "./lib/mode-catalog"
import type { RoleModeCatalogResponse } from "@avuny/contracts"

const NO_ROLES: RoleListItemDto[] = []
const NO_GROUPS: PermissionGroup[] = []
const NO_MODES: RoleModeOption[] = []

export function normalizeStatement(s: {
  effect?: "allow" | "deny" | string
  resource: string
  action: string
  resourceId?: string
}): PermissionStatement {
  return {
    effect: s.effect === "deny" ? "deny" : "allow",
    resource: s.resource as PermissionStatement["resource"],
    action: s.action as PermissionStatement["action"],
    resourceId: s.resourceId ?? "*",
  }
}

export function normalizeRole(data: {
  id: string
  orgId: string | null
  name: string
  description?: string | null
  isSystem: boolean
  memberCount: number
  permissions: Array<{
    effect?: "allow" | "deny" | string
    resource: string
    action: string
    resourceId?: string
  }>
  createdAt: string
  updatedAt: string
}): RoleDto {
  return {
    id: data.id,
    orgId: data.orgId,
    name: data.name,
    description: data.description ?? null,
    isSystem: data.isSystem,
    memberCount: data.memberCount,
    permissions: data.permissions.map(normalizeStatement),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  }
}

/* --------------------------------- queries -------------------------------- */

export type RoleListParams = {
  /** 1-based. */
  page: number
  pageSize: number
  scope: RoleScope
  search: string
}

export function useRoleList(
  orgId: string,
  { page, pageSize, scope, search }: RoleListParams
) {
  const query = useListRoles(
    orgId,
    { page, pageSize, scope, search: search || undefined },
    { query: { placeholderData: keepPreviousData } }
  )

  return {
    roles: query.data?.data.items ?? NO_ROLES,
    total: query.data?.data.total ?? 0,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useRole(orgId: string, roleId: string) {
  const query = useGetRole(orgId, roleId)
  const roleData = query.data?.data
  const role = useMemo<RoleDto | null>(
    () => (roleData ? normalizeRole(roleData) : null),
    [roleData]
  )

  return {
    role,
    isLoading: query.isLoading,
    error: query.error,
  }
}

export function usePermissionGroups() {
  const query = useGetPermissionCatalog()
  const resources = query.data?.data.resources

  const groups = useMemo<PermissionGroup[]>(
    () =>
      resources
        ? resources.map(({ resource, actions }) => ({ resource, actions }))
        : NO_GROUPS,
    [resources]
  )

  return { groups, isLoading: query.isLoading }
}

/** What the signed-in user may do with roles; used to show or hide buttons. */
export function useRoleAbilities(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data

  return useMemo(() => {
    if (!snapshot) {
      return { canCreate: false, canUpdate: false, canDelete: false }
    }
    const normalizedSnapshot: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return {
      canCreate: hasPermission(normalizedSnapshot, "create:role"),
      canUpdate: hasPermission(normalizedSnapshot, "update:role"),
      canDelete: hasPermission(normalizedSnapshot, "delete:role"),
    }
  }, [snapshot])
}

/* -------------------------------- mutations ------------------------------- */

function useInvalidateRoles(orgId: string) {
  const queryClient = useQueryClient()

  return (roleId?: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListRolesQueryKey(orgId) }),
      roleId
        ? queryClient.invalidateQueries({
            queryKey: getGetRoleQueryKey(orgId, roleId),
          })
        : Promise.resolve(),
    ])
}

/** `mutateAsync({ orgId, data })` */
export function useCreateRoleMutation(orgId: string) {
  const invalidate = useInvalidateRoles(orgId)
  return useCreateRole({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, roleId, data })` */
export function useUpdateRoleMutation(orgId: string) {
  const invalidate = useInvalidateRoles(orgId)
  return useUpdateRole({
    mutation: {
      onSuccess: (_response, variables) => invalidate(variables.roleId),
    },
  })
}

/** `mutateAsync({ orgId, roleId })` */
export function useDeleteRoleMutation(orgId: string) {
  const invalidate = useInvalidateRoles(orgId)
  return useDeleteRole({ mutation: { onSuccess: () => invalidate() } })
}

export function useRoleOptions(orgId: string) {
  return useCursorOptions({
    queryKey: getListRoleOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) =>
      (await listRoleOptions(orgId, { cursor, search, limit }, { signal }))
        .data,
    enabled: Boolean(orgId),
  })
}

/**
 * The organization's mode catalog for the role editor (#735 step b).
 *
 * Read through the mutator directly rather than a generated hook: the generated client is built from
 * `apps/server/openapi/openapi.json`, which predates the route, and refreshing it is a separate
 * chore. The response is typed from the contract schema, so the shape cannot drift; when the client
 * is regenerated this function is replaced by the generated hook and the normalizer stays.
 */
export function useRoleModeCatalog(orgId: string) {
  const query = useQuery({
    queryKey: ["role", "mode-catalog", orgId],
    queryFn: () =>
      customInstance<RoleModeCatalogResponse>({
        // Roles are mounted at `/roles` on the server (`apps/server/src/api/routes.ts`), so the
        // module's own `/organizations/...` path is served under that prefix — the generated client
        // for the rest of this module shows the same shape.
        url: `/roles/organizations/${orgId}/roles/permissions/mode-catalog`,
        method: "GET",
      }),
    enabled: Boolean(orgId),
    staleTime: 60_000,
  })

  const catalog = useMemo(
    () => (query.data ? normalizeModeCatalog(query.data) : null),
    [query.data]
  )

  return {
    catalog,
    modes: catalog?.modes ?? NO_MODES,
    modeSource: catalog?.modeSource ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}
