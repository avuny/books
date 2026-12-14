import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import {
  CreateUnitConversionSchema,
  UnitConversionDtoSchema,
  UnitConversionErrorCode,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { unitConversionErrorsHttpMap as errors } from "../unit-conversion.errors.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  UNIT_CONVERSION_FORBIDDEN: errors.UNIT_CONVERSION_FORBIDDEN,
  UNIT_CONVERSION_UNIT_NOT_FOUND: errors.UNIT_CONVERSION_UNIT_NOT_FOUND,
  UNIT_CONVERSION_SAME_UNIT: errors.UNIT_CONVERSION_SAME_UNIT,
  UNIT_CONVERSION_TYPE_MISMATCH: errors.UNIT_CONVERSION_TYPE_MISMATCH,
  UNIT_CONVERSION_DUPLICATE: errors.UNIT_CONVERSION_DUPLICATE,
  UNIT_CONVERSION_INVALID_FACTOR: errors.UNIT_CONVERSION_INVALID_FACTOR,
} as const

const errorMap = rawErrorMap as Record<
  UnitConversionErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createUnitConversionRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/unit-conversions",
    operationId: "createUnitConversion",
    tags: ["unit-conversion"],
    summary: "Create a same-type unit conversion rule (1 from = factor to)",
    middleware: [requireAuth, requirePermission("create:unit-conversion")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateUnitConversionSchema } } },
    },
    responses: {
      201: jsonOk("Unit conversion created", UnitConversionDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED, UnitConversionErrorCode.UNIT_CONVERSION_FORBIDDEN]),
      404: jsonError("Unit not found", [
        UnitConversionErrorCode.UNIT_CONVERSION_UNIT_NOT_FOUND,
      ]),
      409: jsonError("A rule for these two units exists", [
        UnitConversionErrorCode.UNIT_CONVERSION_DUPLICATE,
      ]),
      422: jsonError("Invalid conversion", [
        UnitConversionErrorCode.UNIT_CONVERSION_SAME_UNIT,
        UnitConversionErrorCode.UNIT_CONVERSION_TYPE_MISMATCH,
        UnitConversionErrorCode.UNIT_CONVERSION_INVALID_FACTOR,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user") as { id: string }
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.create(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "unit-conversion",
    })
  })

  return router
}

export default createUnitConversionRoute
