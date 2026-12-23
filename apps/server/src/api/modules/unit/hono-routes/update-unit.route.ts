import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import {
  UpdateUnitSchema,
  UnitDtoSchema,
  TranslationErrorCode,
  UnitErrorCode,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { unitErrorMap } from "../unit.error-map.js"
import type { RouteDeps } from "./module-routes.types.js"

// The write path can also refuse a bad translation map (#2071), so this route's map
// is the module's whole map: unit codes plus the shared translation denials.
const errorMap = unitErrorMap as Record<
  UnitErrorCode | TranslationErrorCode,
  (typeof unitErrorMap)[keyof typeof unitErrorMap]
>

export const updateUnitRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/units/{unitId}",
    operationId: "updateUnit",
    tags: ["unit"],
    summary: "Update a custom unit (rename, change symbol, or active status)",
    middleware: [requireAuth, requirePermission("update:unit")] as const,
    request: {
      params: z.object({
        orgId: z.string().uuid(),
        unitId: z.string().uuid(),
      }),
      body: { content: { "application/json": { schema: UpdateUnitSchema } } },
    },
    responses: {
      200: jsonOk("Unit updated", UnitDtoSchema),
      400: jsonError("System unit immutable", [UnitErrorCode.UNIT_SYSTEM_IMMUTABLE]),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Unit not found", [UnitErrorCode.UNIT_NOT_FOUND]),
      409: jsonError("Name or symbol collision", [
        UnitErrorCode.UNIT_NAME_TAKEN,
        UnitErrorCode.UNIT_SYMBOL_TAKEN,
      ]),
      422: jsonError("Unprocessable entity", [
        TranslationErrorCode.TRANSLATION_MAP_INVALID,
        TranslationErrorCode.TRANSLATION_LOCALE_UNSUPPORTED,
        TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        TranslationErrorCode.TRANSLATION_BASE_LOCALE_INVALID,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user") as { id: string }
    const { orgId, unitId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.updateUnit(user.id, orgId, unitId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "unit",
    })
  })

  return router
}

export default updateUnitRoute

