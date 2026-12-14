import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { syncErrorsHttpMap as errors } from "../sync.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PowerSyncTokenResponseSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SYNC_POWERSYNC_NOT_CONFIGURED: errors.SYNC_POWERSYNC_NOT_CONFIGURED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * GET /organizations/{orgId}/sync/powersync/token — short-lived JWT
 * the phone presents to PowerSync as its connector auth (RS256,
 * 15 minutes, org/user in the claims so the streams can only ever
 * return the caller's tenant; HS256 survives only behind the dev
 * flags). 503 when the server has no PowerSync signing key
 * configured: the phone then keeps using checkpoint pull, which is
 * the supported path. The streams themselves must be created in
 * PowerSync Cloud / the self-hosted config with the SQL in
 * sync.powersync.ts — this endpoint alone is not a live PowerSync
 * deployment. Membership is enforced in the service (on top of the
 * pull:sync permission check): minting a token for an org the user
 * is not a member of fails 403.
 */
export const getPowerSyncTokenRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/sync/powersync/token",
    operationId: "getPowerSyncToken",
    tags: ["sync"],
    summary: "Short-lived PowerSync connector token for this tenant",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: z.object({ deviceId: z.string().uuid().optional() }),
    },
    responses: {
      200: jsonOk("PowerSync token issued", PowerSyncTokenResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      503: jsonError("PowerSync not configured", [Code.SYNC_POWERSYNC_NOT_CONFIGURED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.getPowerSyncToken(
      user.id,
      orgId,
      user.id,
      query.deviceId ?? null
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

export default getPowerSyncTokenRoute
