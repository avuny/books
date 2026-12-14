import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PresignAttachmentRequestSchema,
  PresignAttachmentResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_ATTACHMENT_NOT_CONFIGURED: errors.SYNC_ATTACHMENT_NOT_CONFIGURED,
  SYNC_ATTACHMENT_TOO_LARGE: errors.SYNC_ATTACHMENT_TOO_LARGE,
  SYNC_ATTACHMENT_TYPE_NOT_ALLOWED: errors.SYNC_ATTACHMENT_TYPE_NOT_ALLOWED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/attachments/presign — presigned
 * PUT URL for one attachment (photo / PDF / receipt). The file
 * never passes through the API: the server verifies size / type /
 * tenant on presign, chooses the tenant-scoped key, and the phone
 * uploads direct to S3-compatible storage. 503 when storage is not
 * configured on this server.
 */
export const postPresignAttachmentRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/attachments/presign",
    operationId: "presignSyncAttachment",
    tags: ["sync"],
    summary: "Presigned upload URL for an attachment (15 minutes)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: PresignAttachmentRequestSchema } } },
    },
    responses: {
      200: jsonOk("Upload URL created", PresignAttachmentResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      422: jsonError("Unprocessable", [
        Code.SYNC_ATTACHMENT_TOO_LARGE,
        Code.SYNC_ATTACHMENT_TYPE_NOT_ALLOWED,
      ]),
      503: jsonError("Storage not configured", [Code.SYNC_ATTACHMENT_NOT_CONFIGURED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.presignAttachment(user.id, orgId, body)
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

export default postPresignAttachmentRoute
