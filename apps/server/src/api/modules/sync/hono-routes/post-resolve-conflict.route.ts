import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ResolveConflictRequestSchema,
  ResolveConflictResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_CONFLICT_NOT_FOUND: errors.SYNC_CONFLICT_NOT_FOUND,
  SYNC_CONFLICT_ALREADY_RESOLVED: errors.SYNC_CONFLICT_ALREADY_RESOLVED,
  SYNC_VALIDATION_FAILED: errors.SYNC_VALIDATION_FAILED,
  SYNC_IDEMPOTENCY_IN_FLIGHT: errors.SYNC_IDEMPOTENCY_IN_FLIGHT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/conflicts/{mutationId}/resolve —
 * resolve a version conflict. keepMine re-applies the phone's patch
 * at the server version; keepTheirs accepts the server row;
 * merge applies `patch` over the phone's patch at the server
 * version. The resolution is itself an idempotent mutation
 * (new key `resolutionId`, baseVersion = server version); a replay
 * returns the stored outcome as `duplicate`.
 */
export const postResolveConflictRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/conflicts/{mutationId}/resolve",
    operationId: "resolveSyncConflict",
    tags: ["sync"],
    summary: "Resolve a version conflict (idempotent mutation)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), mutationId: z.string().uuid() }),
      body: { content: { "application/json": { schema: ResolveConflictRequestSchema } } },
    },
    responses: {
      200: jsonOk("Conflict resolved", ResolveConflictResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Conflict not found", [Code.SYNC_CONFLICT_NOT_FOUND]),
      409: jsonError("Already resolved / in flight", [
        Code.SYNC_CONFLICT_ALREADY_RESOLVED,
        Code.SYNC_IDEMPOTENCY_IN_FLIGHT,
      ]),
      422: jsonError("Unprocessable", [Code.SYNC_VALIDATION_FAILED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, mutationId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.resolveConflict(user.id, orgId, mutationId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "sync",
    })
  })

  return router
}

export default postResolveConflictRoute
