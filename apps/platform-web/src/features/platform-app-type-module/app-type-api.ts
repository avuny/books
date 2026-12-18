// The only file in this feature that knows the transport. Slice 2b-1
// (platform-server) is being built in parallel, so these calls go through the
// shared mutator against the contract shapes in
// @avuny/contracts/platform-admin (app-types.ts) instead of generated hooks.
// When 2b-1 lands and the client is regenerated, swap the internals for the
// generated hooks; the exported hook signatures stay the same.
//
// Assumed endpoints (2b-1 to confirm):
//   GET    /platform-app-types                       -> { items: PlatformAppType[] }
//   POST   /platform-app-types                       { key, name: { en, ar } } -> PlatformAppType
//   PUT    /platform-app-types/{appTypeId}           { name: { en, ar }, isActive } -> PlatformAppType
//   PUT    /platform-business-applications/{applicationId}/app-type
//                                                    { appTypeId: string | null }
// Assumed permissions: read/create/update:platform-app-type, and the business
// application DTO gaining `appTypeId: string | null`.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
  PlatformAppType,
  PlatformAppTypeCreate,
  PlatformAppTypeList,
  PlatformAppTypeUpdate,
} from "@avuny/contracts/platform-admin"

import { customInstance } from "@/mutator/custom-instance"

export type AppType = PlatformAppType

const NO_APP_TYPES: AppType[] = []

export const appTypeListQueryKey = ["platform-app-types"] as const

/** A type with no business applications is empty, not an error (#1772). */
export function isEmptyAppType(appType: Pick<AppType, "applicationCount">) {
  return appType.applicationCount === 0
}

/** Active types first, then by English name; inactive stay visible. */
export function normalizeAppTypes(
  list: PlatformAppTypeList | undefined
): AppType[] {
  if (!list?.items?.length) return NO_APP_TYPES
  return [...list.items].sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
    return a.name.en.localeCompare(b.name.en)
  })
}

export function useAppTypes() {
  const query = useQuery({
    queryKey: appTypeListQueryKey,
    queryFn: () =>
      customInstance<PlatformAppTypeList>({
        url: "/platform-app-types",
        method: "GET",
      }),
  })
  return { ...query, appTypes: normalizeAppTypes(query.data) }
}

export function useCreateAppType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: PlatformAppTypeCreate) =>
      customInstance<PlatformAppType>({
        url: "/platform-app-types",
        method: "POST",
        data,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
  })
}

export function useUpdateAppType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      appTypeId,
      data,
    }: {
      appTypeId: string
      data: PlatformAppTypeUpdate
    }) =>
      customInstance<PlatformAppType>({
        url: `/platform-app-types/${appTypeId}`,
        method: "PUT",
        data,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
  })
}

/** Set (or clear, with null) the app type a business application belongs to. */
export function useSetApplicationAppType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      applicationId,
      appTypeId,
    }: {
      applicationId: string
      appTypeId: string | null
    }) =>
      customInstance<unknown>({
        url: `/platform-business-applications/${applicationId}/app-type`,
        method: "PUT",
        data: { appTypeId },
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
  })
}
