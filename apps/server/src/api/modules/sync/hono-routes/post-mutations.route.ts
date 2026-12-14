import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PostMutationsRequestSchema,
  PostMutationsResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_IDEMPOTENCY_CONFLICT: errors.SYNC_IDEMPOTENCY_CONFLICT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/mutations — the offline write path.
 * One result per entry; the batch is 200 unless the caller may not push
 * at all. Each entry's `id` is its idempotency key; a single-entry
 * batch may also send the same value as the `Idempotency-Key` header.
 */
export const postMutationsRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/mutations",
    operationId: "postSyncMutations",
    tags: ["sync"],
    summary: "Replay offline outbox mutations (idempotent, one transaction per entry)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: PostMutationsRequestSchema } } },
    },
    responses: {
      200: jsonOk("Mutations processed (one result per entry)", PostMutationsResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      422: jsonError("Unprocessable", [Code.SYNC_IDEMPOTENCY_CONFLICT]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const idempotencyKey = c.req.header("Idempotency-Key") ?? null
    const result = await service.postMutations(user.id, orgId, body, idempotencyKey)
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

export default postMutationsRoute
