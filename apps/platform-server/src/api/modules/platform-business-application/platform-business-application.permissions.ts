import type { PlatformRouteAccess } from "../platform-auth/platform-auth.permissions.js"

/** Route permission declarations for the Business Application editor (#733, PA-R7). */
export const PLATFORM_BUSINESS_APPLICATION_ROUTE_ACCESS: Record<
  string,
  PlatformRouteAccess
> = {
  "GET /platform-business-application-catalog":
    "read:platform-business-application",
  "GET /platform-business-applications": "read:platform-business-application",
  "POST /platform-business-applications":
    "create:platform-business-application",
  "GET /platform-business-applications/{applicationId}":
    "read:platform-business-application",
  "PATCH /platform-business-applications/{applicationId}":
    "update:platform-business-application",
  "POST /platform-business-applications/{applicationId}/clone":
    "clone:platform-business-application",
  "POST /platform-business-applications/{applicationId}/archive":
    "archive:platform-business-application",
  "POST /platform-business-applications/{applicationId}/retire":
    "retire:platform-business-application",
  "GET /platform-business-applications/{applicationId}/versions/{versionId}":
    "read:platform-business-application",
  "PUT /platform-business-applications/{applicationId}/draft/modules":
    "update:platform-business-application",
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}":
    "update:platform-business-application",
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}":
    "update:platform-business-application",
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}":
    "update:platform-business-application",
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}":
    "update:platform-business-application",
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}/modules/{moduleKey}":
    "update:platform-business-application",
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}/modules/{moduleKey}":
    "update:platform-business-application",
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}/widgets/{widgetKey}":
    "update:platform-business-application",
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}/widgets/{widgetKey}":
    "update:platform-business-application",
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/validate":
    "update:platform-business-application",
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/publish":
    "publish:platform-business-application",
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/retire":
    "retire:platform-business-application",
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/revert":
    "publish:platform-business-application",
  "GET /platform-organizations/{organizationId}/business-applications":
    "read:platform-business-application",
  "PUT /platform-organizations/{organizationId}/business-applications/{applicationId}":
    "update:platform-business-application",
  "DELETE /platform-organizations/{organizationId}/business-applications/{applicationId}":
    "update:platform-business-application",
  "POST /platform-organizations/{organizationId}/business-applications/{applicationId}/primary":
    "update:platform-business-application",
  "GET /platform-business-applications/{applicationId}/versions/{versionId}/rollout-preview":
    "read:platform-business-application",
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/migrate":
    "update:platform-business-application",
  "POST /platform-organizations/{organizationId}/business-applications/{applicationId}/rollback":
    "update:platform-business-application",
} as const
