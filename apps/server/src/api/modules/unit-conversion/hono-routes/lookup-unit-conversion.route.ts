import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import {
  UnitConversionLookupQuerySchema,
  UnitConversionLookupResponseSchema,
  UnitConversionErrorCode,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { unitConversionErrorsHttpMap as errors } from "../unit-conversion.errors.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  UNIT_CONVERSION_FORBIDDEN: errors.UNIT_CONVERSION_FORBIDDEN,
} as const

const errorMap = rawErrorMap as Record<
  UnitConversionErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const lookupUnitConversionRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/unit-conversions/lookup",
    operationId: "lookupUnitConversion",
    tags: ["unit-conversion"],
    summary: "Direct conversion factor between two units (stored rule or its inverse, no chaining)",
    middleware: [requireAuth, requirePermission("read:unit-conversion")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: UnitConversionLookupQuerySchema,
    },
    responses: {
      200: jsonOk("Conversion factor, or null when there is no direct rule", UnitConversionLookupResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, UnitConversionErrorCode.UNIT_CONVERSION_FORBIDDEN]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user") as { id: string } | undefined
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")

    const result = await service.lookup(orgId, query, user?.id)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "unit-conversion",
    })
  })

  return router
}

export default lookupUnitConversionRoute
