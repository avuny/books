// The only file in this feature that knows the generated client (@/api).
import { z } from "@avuny/zod"
import {
  AssignedBusinessApplicationSchema,
  BUSINESS_APPLICATION_NOT_ASSIGNED,
} from "@avuny/contracts/business-application"

import { useGetAssignedBusinessApplication } from "@/api"

/**
 * The response envelope, checked rather than assumed.
 *
 * The composition decides what a tenant sees of its own application, so a shape this screen does
 * not understand must fail visibly instead of rendering an empty mode list that reads as "your
 * application has nothing in it" (#1435, the same rule `workspace-api.ts` follows).
 */
export const AssignedApplicationResponseSchema = z.object({
  data: AssignedBusinessApplicationSchema,
  success: z.literal(true),
})

export const normalizeAssignedApplication = (payload: unknown) =>
  AssignedApplicationResponseSchema.parse(payload).data

/** 404 is an answer here, not a failure: the organization simply has no application assigned. */
export const errorStatus = (error: unknown): number | undefined =>
  typeof error === "object" && error !== null && "response" in error
    ? (error as { response?: { status?: number } }).response?.status
    : undefined

export const isNotAssigned = (error: unknown) =>
  errorStatus(error) === 404

/**
 * The application this organization is assigned, with its modes and sections (#1435).
 *
 * `Cache-Control: private, no-store` on the server means nothing may be cached across members, so
 * this asks for a fresh answer on focus. A 403 or a 404 is not retried: both are decisions.
 */
export function useAssignedApplication(orgId: string) {
  const query = useGetAssignedBusinessApplication(orgId, {
    query: {
      staleTime: 0,
      refetchOnWindowFocus: true,
      retry: (count, error) => {
        const status = errorStatus(error)
        return status !== 403 && status !== 404 && count < 2
      },
      // `customInstance` resolves with the response body, not an AxiosResponse, so this is the
      // `{data, success}` envelope itself (see `mutator/custom-instance.ts`).
      select: (response) => normalizeAssignedApplication(response),
    },
  })

  const status = errorStatus(query.error)

  return {
    isLoading: query.isLoading,
    isError: query.isError && status !== 404,
    notAssigned: status === 404,
    /** The server's own code for "nothing assigned", when it sent one. */
    errorCode:
      status === 404
        ? BUSINESS_APPLICATION_NOT_ASSIGNED
        : undefined,
    application: query.data,
    refetch: query.refetch,
  }
}
