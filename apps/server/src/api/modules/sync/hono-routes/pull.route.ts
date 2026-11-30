import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PullQuerySchema,
  PullResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_CHECKPOINT_EXPIRED: errors.SYNC_CHECKPOINT_EXPIRED,
  SYNC_CHECKPOINT_INVALID: errors.SYNC_CHECKPOINT_INVALID,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * GET /organizations/{orgId}/sync/pull — delta pull from the change
 * feed. 410 Gone + SYNC_CHECKPOINT_EXPIRED when the checkpoint
 * predates the oldest retained tombstone: the phone must bootstrap
 * from scratch (Phase 2 endpoint).
 */
export const pullRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/sync/pull",
    operationId: "pullSyncChanges",
    tags: ["sync"],
    summary: "Pull changes since a checkpoint (change_log, not updated_at)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: PullQuerySchema,
    },
    responses: {
      200: jsonOk("Changes since the checkpoint", PullResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      410: jsonError("Checkpoint expired — full resync required", [
        Code.SYNC_CHECKPOINT_EXPIRED,
      ]),
      422: jsonError("Unprocessable", [Code.SYNC_CHECKPOINT_INVALID]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.pull(
      user.id,
      orgId,
      user.id,
      query.deviceId ?? null,
      query.checkpoint ?? null,
      query.limit
    )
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

export default pullRoute
