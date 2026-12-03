import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  TaxPolicyDtoSchema,
  RoleErrorCode,
  UpdateTaxPolicySchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors } from "../tax.error-map.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })

export const taxPolicyRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const readRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/policy",
    operationId: "getTaxPolicy",
    tags: ["tax"],
    summary: "Read the organization tax policy (default PER_LINE, D-TAX-4)",
    middleware: [requireAuth, requirePermission(P.POLICY_READ)] as const,
    request: { params: orgParam },
    responses: {
      200: jsonOk("Tax policy retrieved", TaxPolicyDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(readRoute.path), requireAuth)
  router.openapi(readRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const policy = await service.getPolicy(orgId)
    return handleResult({
      c,
      result: { success: true, data: policy },
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const updateRoute = createRoute({
    method: "put",
    path: "/organizations/{orgId}/tax/policy",
    operationId: "updateTaxPolicy",
    tags: ["tax"],
    summary: "Set the organization rounding policy",
    middleware: [requireAuth, requirePermission(P.POLICY_UPDATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: UpdateTaxPolicySchema } } },
    },
    responses: {
      200: jsonOk("Tax policy updated", TaxPolicyDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(updateRoute.path), requireAuth)
  router.openapi(updateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.setPolicy(user.id, orgId, body.roundingMode)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { roundingMode: result.data.roundingMode as "PER_LINE" | "PER_DOCUMENT" } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
