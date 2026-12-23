// The only file in this feature that knows the transport. These calls go
// through the shared mutator against the contract shapes in
// @avuny/contracts/platform-admin (app-types.ts) instead of generated hooks,
// because the generated client predates slice 2b-1; when it is regenerated,
// swap the internals for the generated hooks and keep the hook signatures.
//
// Endpoints as built in 2b-1 (platform-server, branch
// bot-018/1772-platform-server), responses in the standard { data } envelope:
//   GET    /platform-app-types            -> { data: { items: PlatformAppType[] } }
//   POST   /platform-app-types            { key, name: { en, ar } }
//                                         -> { data: { appType: PlatformAppType } }
//   PATCH  /platform-app-types/{appTypeId} { name: { en, ar }, isActive }
//                                         -> { data: { appType: PlatformAppType } }
//   PATCH  /platform-business-applications/{applicationId}
//          { label, description, icon, appTypeId: string | null }
//          (appTypeId rides the application update payload; there is no
//          separate app-type endpoint on the application)
// Permissions: read/create/update:platform-app-type for the type routes;
// update:platform-business-application for the application PATCH. The
// business application summary exposes `appTypeId: string | null`.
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
    queryFn: async () => {
      const body = await customInstance<{ data: PlatformAppTypeList }>({
        url: "/api/platform-app-types",
        method: "GET",
      })
      return body.data
    },
  })
  return { ...query, appTypes: normalizeAppTypes(query.data) }
}

export function useCreateAppType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (data: PlatformAppTypeCreate) => {
      const body = await customInstance<{ data: { appType: PlatformAppType } }>(
        {
          url: "/api/platform-app-types",
          method: "POST",
          data,
        }
      )
      return body.data.appType
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
  })
}

export function useUpdateAppType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      appTypeId,
      data,
    }: {
      appTypeId: string
      data: PlatformAppTypeUpdate
    }) => {
      const body = await customInstance<{ data: { appType: PlatformAppType } }>(
        {
          url: `/api/platform-app-types/${appTypeId}`,
          method: "PATCH",
          data,
        }
      )
      return body.data.appType
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
  })
}

/**
 * Set (or clear, with null) the app type a business application belongs to.
 * The server takes appTypeId on the application update payload
 * (PlatformBaApplicationUpdateSchema: label, description, icon, appTypeId
 * optional-nullable), so the current label/description/icon ride along
 * unchanged; omitted would leave the type alone, null clears it.
 */
export function useSetApplicationAppType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      applicationId,
      label,
      description,
      icon,
      appTypeId,
    }: {
      applicationId: string
      label: { en: string; ar: string }
      description: { en: string; ar: string }
      icon: string
      appTypeId: string | null
    }) =>
      customInstance<unknown>({
        url: `/api/platform-business-applications/${applicationId}`,
        method: "PATCH",
        data: { label, description, icon, appTypeId },
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
  })
}
