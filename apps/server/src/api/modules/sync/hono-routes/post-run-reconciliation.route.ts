import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ReconciliationRunDtoSchema,
  SyncErrorCode as Code,
} from "@avuny/contracts/sync"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

/**
 * POST /organizations/{orgId}/sync/reconciliation/run — run the
 * drift check now (the daily job runs it on schedule). Read-only:
 * findings are flagged in sync_reconciliation_runs and surfaced by
 * GET /sync/health, never auto-corrected. A run with status `drift`
 * means a human must look.
 */
export const postRunReconciliationRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/sync/reconciliation/run",
    operationId: "runSyncReconciliation",
    tags: ["sync"],
    summary: "Run the sync reconciliation drift check now",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Reconciliation completed", ReconciliationRunDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const result = await service.runReconciliation(user.id, orgId)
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

export default postRunReconciliationRoute
