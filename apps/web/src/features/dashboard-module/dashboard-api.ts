// The only file in this feature that knows the generated client (@/api).
import { useGetDashboardLayout, useGetDashboardWidget } from "@/api"
import {
  DashboardLayoutSchema,
  DashboardWidgetResponseSchema,
} from "@avuny/contracts/dashboard"
import type { DashboardRangeInput } from "./types"

// Reject malformed responses rather than displaying a plausible zero or full-organization total.
export const normalizeDashboardLayout = (data: unknown) =>
  DashboardLayoutSchema.parse(data)
export const normalizeDashboardWidget = (data: unknown) =>
  DashboardWidgetResponseSchema.parse(data)

export function useDashboardLayout(orgId: string) {
  return useGetDashboardLayout(orgId, {
    query: {
      staleTime: 60_000,
      refetchOnWindowFocus: true,
      select: (response) => normalizeDashboardLayout(response.data),
    },
  })
}

export function useDashboardWidget(
  orgId: string,
  widgetId: string,
  range: DashboardRangeInput
) {
  return useGetDashboardWidget(orgId, widgetId, range, {
    query: {
      staleTime: 60_000,
      refetchOnWindowFocus: true,
      retry: (count, error) => {
        const status = error.response?.status
        return status !== 403 && status !== 404 && status !== 422 && count < 2
      },
      select: (response) => normalizeDashboardWidget(response.data),
    },
  })
}
