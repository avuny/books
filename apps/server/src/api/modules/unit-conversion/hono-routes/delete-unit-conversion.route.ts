import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import {
  DeleteUnitConversionResponseSchema,
  UnitConversionErrorCode,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { unitConversionErrorsHttpMap as errors } from "../unit-conversion.errors.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  UNIT_CONVERSION_FORBIDDEN: errors.UNIT_CONVERSION_FORBIDDEN,
  UNIT_CONVERSION_NOT_FOUND: errors.UNIT_CONVERSION_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  UnitConversionErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteUnitConversionRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/unit-conversions/{conversionId}",
    operationId: "deleteUnitConversion",
    tags: ["unit-conversion"],
    summary: "Delete a unit conversion rule (history is not rewritten)",
    middleware: [requireAuth, requirePermission("delete:unit-conversion")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), conversionId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Unit conversion deleted", DeleteUnitConversionResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, UnitConversionErrorCode.UNIT_CONVERSION_FORBIDDEN]),
      404: jsonError("Conversion not found", [
        UnitConversionErrorCode.UNIT_CONVERSION_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user") as { id: string }
    const { orgId, conversionId } = c.req.valid("param")

    const result = await service.delete(user.id, orgId, conversionId)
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

export default deleteUnitConversionRoute
