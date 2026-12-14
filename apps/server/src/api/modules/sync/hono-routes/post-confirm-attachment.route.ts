import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ConfirmAttachmentRequestSchema,
  ConfirmAttachmentResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_ATTACHMENT_NOT_CONFIGURED: errors.SYNC_ATTACHMENT_NOT_CONFIGURED,
  SYNC_ATTACHMENT_NOT_FOUND: errors.SYNC_ATTACHMENT_NOT_FOUND,
  SYNC_ATTACHMENT_EXPIRED: errors.SYNC_ATTACHMENT_EXPIRED,
  SYNC_ATTACHMENT_MISMATCH: errors.SYNC_ATTACHMENT_MISMATCH,
  SYNC_ATTACHMENT_UNVERIFIED: errors.SYNC_ATTACHMENT_UNVERIFIED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/attachments/{key}/confirm —
 * verify a presigned upload in storage (signed HEAD: exists,
 * unexpired, size/type match) and link it to its parent record.
 * The key is the server-chosen object key from presign, URL-encoded
 * in the path. Idempotent: confirming an already-CONFIRMED
 * attachment returns it unchanged. A presign that is never
 * confirmed stays unreferenced and is surfaced by GET /sync/health.
 */
export const postConfirmAttachmentRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/attachments/{key}/confirm",
    operationId: "confirmSyncAttachment",
    tags: ["sync"],
    summary: "Verify an uploaded attachment in storage and link it to its parent record",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), key: z.string().min(1) }),
      body: { content: { "application/json": { schema: ConfirmAttachmentRequestSchema } } },
    },
    responses: {
      200: jsonOk("Attachment confirmed and linked", ConfirmAttachmentResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Attachment not found", [Code.SYNC_ATTACHMENT_NOT_FOUND]),
      422: jsonError("Unprocessable", [
        Code.SYNC_ATTACHMENT_EXPIRED,
        Code.SYNC_ATTACHMENT_MISMATCH,
      ]),
      503: jsonError("Not configured or unverifiable", [
        Code.SYNC_ATTACHMENT_NOT_CONFIGURED,
        Code.SYNC_ATTACHMENT_UNVERIFIED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, key } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.confirmAttachment(
      user.id,
      orgId,
      decodeURIComponent(key),
      body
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

export default postConfirmAttachmentRoute
