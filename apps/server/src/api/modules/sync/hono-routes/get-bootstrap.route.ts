import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  BootstrapQuerySchema,
  BootstrapResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_CHECKPOINT_INVALID: errors.SYNC_CHECKPOINT_INVALID,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * GET /organizations/{orgId}/sync/bootstrap — full snapshot for a
 * new device, an expired checkpoint (410 from pull), or a new scope.
 * A pull from the beginning, paged the same way, plus per-entity
 * counts. It NEVER 410s. The phone replaces its local store, then
 * advances its checkpoint only after durably applying the page.
 */
export const getBootstrapRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/sync/bootstrap",
    operationId: "getSyncBootstrap",
    tags: ["sync"],
    summary: "Full sync snapshot (new device / expired checkpoint)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: BootstrapQuerySchema,
    },
    responses: {
      200: jsonOk("Full sync snapshot", BootstrapResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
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
    const result = await service.bootstrap(
      user.id,
      orgId,
      user.id,
      query.deviceId ?? null,
      query.cursor ?? null,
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

export default getBootstrapRoute
