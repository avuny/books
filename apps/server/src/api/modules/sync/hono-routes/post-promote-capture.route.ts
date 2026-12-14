import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PromoteCaptureResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_CAPTURE_NOT_FOUND: errors.SYNC_CAPTURE_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/captures/{captureId}/promote —
 * promote one capture to its posted domain document (invoice /
 * payment / stock movement). A promotion failure is data, not an
 * HTTP error: the response carries status FAILED + the domain
 * reasonCode and the capture stays FAILED (retryable). Only a
 * missing capture (404) or a forbidden caller (403) fails the call.
 * A replay of a PROMOTED capture returns its original posted
 * document id, never a second posting.
 */
export const postPromoteCaptureRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/captures/{captureId}/promote",
    operationId: "promoteSyncCapture",
    tags: ["sync"],
    summary: "Promote a capture to its posted domain document (idempotent)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), captureId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Capture promotion processed", PromoteCaptureResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Capture not found", [Code.SYNC_CAPTURE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, captureId } = c.req.valid("param")
    const result = await service.promoteCapture(user.id, orgId, captureId)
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

export default postPromoteCaptureRoute
