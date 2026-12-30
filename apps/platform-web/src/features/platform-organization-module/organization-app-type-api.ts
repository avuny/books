// The only file in this feature that knows the transport for the
// organisation app-type section (#1772). Calls go through the shared
// mutator against the contract shapes in @avuny/contracts/platform-admin,
// the same pattern as platform-app-type-module/app-type-api.ts, so the
// section does not depend on generated hook names.
//
// Endpoints (platform-server), responses in the standard { data } envelope:
//   GET /platform-business-applications
//       -> { data: { applications: BaApplicationSummary[] } } (appTypeId incl.)
//   GET /platform-organizations/{organizationId}/business-applications
//       -> { data: { assignments: BaOrgAssignmentSummary[] } }
//   PUT /platform-organizations/{orgId}/app-type { appTypeId }
//       (update:platform-app-type)
//   GET /platform-business-applications/{applicationId}
//       -> { data: { application, versions } } — assigning pins a published
//          version, so the latest published one is resolved from here.
//   PUT /platform-organizations/{organizationId}/business-applications/{applicationId}
//       { versionId, makePrimary? } (update:platform-business-application)
//   DELETE /platform-organizations/{organizationId}/business-applications/{applicationId}
//       (update:platform-business-application; history kept, #989 slice 2)
//   POST /platform-organizations/{organizationId}/business-applications/{applicationId}/primary
//       (update:platform-business-application; #989 slice 2)
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
  BaApplicationSummary,
  BaOrgAssignmentList,
  BaVersionSummary,
  PlatformOrganizationAppType,
} from "@avuny/contracts/platform-admin"

import { getPlatformGetOrganizationQueryKey } from "@/api"
import { customInstance } from "@/mutator/custom-instance"

import { appTypeListQueryKey } from "../platform-app-type-module/app-type-api"

import { latestPublishedVersionId } from "./app-type-picker"

export const organizationAssignmentsQueryKey = (organizationId: string) =>
  ["platform-organization-assignments", organizationId] as const

export const businessApplicationsQueryKey = [
  "platform-business-applications",
] as const

const NO_APPLICATIONS: BaApplicationSummary[] = []

export function useBusinessApplications() {
  const query = useQuery({
    queryKey: businessApplicationsQueryKey,
    queryFn: async () => {
      const body = await customInstance<{
        data: { applications: BaApplicationSummary[] }
      }>({ url: "/api/platform-business-applications", method: "GET" })
      return body.data.applications
    },
  })
  return { ...query, applications: query.data ?? NO_APPLICATIONS }
}

export function useOrganizationAssignments(organizationId: string) {
  const query = useQuery({
    queryKey: organizationAssignmentsQueryKey(organizationId),
    queryFn: async () => {
      const body = await customInstance<{ data: BaOrgAssignmentList }>({
        url: `/api/platform-organizations/${organizationId}/business-applications`,
        method: "GET",
      })
      return body.data.assignments
    },
  })
  return { ...query, assignments: query.data ?? [] }
}

/** After either mutation the record, its assignments and the type counts move. */
function useInvalidateOrganizationAppType(organizationId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: getPlatformGetOrganizationQueryKey(organizationId),
      }),
      queryClient.invalidateQueries({
        queryKey: organizationAssignmentsQueryKey(organizationId),
      }),
      queryClient.invalidateQueries({ queryKey: appTypeListQueryKey }),
      queryClient.invalidateQueries({
        queryKey: businessApplicationsQueryKey,
      }),
    ])
}

export function useSetOrganizationAppType(organizationId: string) {
  const invalidate = useInvalidateOrganizationAppType(organizationId)
  return useMutation({
    mutationFn: (data: PlatformOrganizationAppType) =>
      customInstance<unknown>({
        url: `/api/platform-organizations/${organizationId}/app-type`,
        method: "PUT",
        data,
      }),
    onSuccess: invalidate,
  })
}

export function useAssignApplicationToOrganization(organizationId: string) {
  const invalidate = useInvalidateOrganizationAppType(organizationId)
  return useMutation({
    mutationFn: async (applicationId: string) => {
      // Assigning pins a published version (PlatformBaOrgAssignmentUpsert:
      // versionId is required); pin the latest published one, which is what
      // "assign this application" means on this screen. No published version
      // is the server's VERSION_NOT_PUBLISHED refusal, said before the PUT.
      const detail = await customInstance<{
        data: { versions: BaVersionSummary[] }
      }>({
        url: `/api/platform-business-applications/${applicationId}`,
        method: "GET",
      })
      const versionId = latestPublishedVersionId(detail.data.versions)
      if (!versionId) throw { code: "VERSION_NOT_PUBLISHED" }
      return customInstance<unknown>({
        url: `/api/platform-organizations/${organizationId}/business-applications/${applicationId}`,
        method: "PUT",
        data: { versionId },
      })
    },
    onSuccess: invalidate,
  })
}

/** Remove an assignment (#989 slice 2): history is kept server-side. */
export function useRemoveApplicationFromOrganization(organizationId: string) {
  const invalidate = useInvalidateOrganizationAppType(organizationId)
  return useMutation({
    mutationFn: (applicationId: string) =>
      customInstance<unknown>({
        url: `/api/platform-organizations/${organizationId}/business-applications/${applicationId}`,
        method: "DELETE",
      }),
    onSuccess: invalidate,
  })
}

/** Make an assigned application the primary (#989 slice 2). */
export function useSetOrganizationPrimaryApplication(organizationId: string) {
  const invalidate = useInvalidateOrganizationAppType(organizationId)
  return useMutation({
    mutationFn: (applicationId: string) =>
      customInstance<unknown>({
        url: `/api/platform-organizations/${organizationId}/business-applications/${applicationId}/primary`,
        method: "POST",
      }),
    onSuccess: invalidate,
  })
}
