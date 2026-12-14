import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  RecoverCaptureResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_CAPTURE_NOT_FOUND: errors.SYNC_CAPTURE_NOT_FOUND,
  SYNC_PROMOTION_IN_FLIGHT: errors.SYNC_PROMOTION_IN_FLIGHT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/captures/{captureId}/recover —
 * clear a STALE promotion lease so the capture returns to FAILED
 * and can be retried. A promote that crashed mid-saga leaves the
 * capture PROMOTING; its orphan DRAFTs stay visible online and
 * deletable, and the next promote reuses them via the notes marker.
 * Recover never deletes documents and never re-runs the saga. A
 * live lease is refused with SYNC_PROMOTION_IN_FLIGHT (409); any
 * other status is returned unchanged.
 */
export const postRecoverCaptureRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/captures/{captureId}/recover",
    operationId: "recoverSyncCapture",
    tags: ["sync"],
    summary: "Clear a stale promotion lease so the capture can be retried",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), captureId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Stale promotion lease cleared", RecoverCaptureResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Capture not found", [Code.SYNC_CAPTURE_NOT_FOUND]),
      409: jsonError("Promotion in flight", [Code.SYNC_PROMOTION_IN_FLIGHT]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, captureId } = c.req.valid("param")
    const result = await service.recoverCapture(user.id, orgId, captureId)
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

export default postRecoverCaptureRoute
