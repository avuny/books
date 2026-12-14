import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import {
  UpdateUnitConversionSchema,
  UnitConversionDtoSchema,
  UnitConversionErrorCode,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { unitConversionErrorsHttpMap as errors } from "../unit-conversion.errors.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  UNIT_CONVERSION_FORBIDDEN: errors.UNIT_CONVERSION_FORBIDDEN,
  UNIT_CONVERSION_NOT_FOUND: errors.UNIT_CONVERSION_NOT_FOUND,
  UNIT_CONVERSION_INVALID_FACTOR: errors.UNIT_CONVERSION_INVALID_FACTOR,
} as const

const errorMap = rawErrorMap as Record<
  UnitConversionErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateUnitConversionRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/unit-conversions/{conversionId}",
    operationId: "updateUnitConversion",
    tags: ["unit-conversion"],
    summary: "Change the factor or the active flag of a unit conversion rule",
    middleware: [requireAuth, requirePermission("update:unit-conversion")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), conversionId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateUnitConversionSchema } } },
    },
    responses: {
      200: jsonOk("Unit conversion updated", UnitConversionDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, UnitConversionErrorCode.UNIT_CONVERSION_FORBIDDEN]),
      404: jsonError("Conversion not found", [
        UnitConversionErrorCode.UNIT_CONVERSION_NOT_FOUND,
      ]),
      422: jsonError("Invalid factor", [
        UnitConversionErrorCode.UNIT_CONVERSION_INVALID_FACTOR,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user") as { id: string }
    const { orgId, conversionId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.update(user.id, orgId, conversionId, body)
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

export default updateUnitConversionRoute
