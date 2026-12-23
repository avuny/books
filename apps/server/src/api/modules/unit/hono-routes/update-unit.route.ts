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

/**
 * Exactly the codes this route can return (#2071): its four documented unit failures,
 * plus the shared translation denials the write path can now raise. See the create
 * route's note for why a wider map breaks the handler's type.
 */
type UpdateErrorCode =
  | typeof UnitErrorCode.UNIT_NOT_FOUND
  | typeof UnitErrorCode.UNIT_SYSTEM_IMMUTABLE
  | typeof UnitErrorCode.UNIT_NAME_TAKEN
  | typeof UnitErrorCode.UNIT_SYMBOL_TAKEN
  | TranslationErrorCode

const errorMap = {
  UNIT_NOT_FOUND: unitErrorMap.UNIT_NOT_FOUND,
  UNIT_SYSTEM_IMMUTABLE: unitErrorMap.UNIT_SYSTEM_IMMUTABLE,
  UNIT_NAME_TAKEN: unitErrorMap.UNIT_NAME_TAKEN,
  UNIT_SYMBOL_TAKEN: unitErrorMap.UNIT_SYMBOL_TAKEN,
  TRANSLATION_MAP_INVALID: unitErrorMap.TRANSLATION_MAP_INVALID,
  TRANSLATION_LOCALE_UNSUPPORTED: unitErrorMap.TRANSLATION_LOCALE_UNSUPPORTED,
  TRANSLATION_VALUE_INVALID: unitErrorMap.TRANSLATION_VALUE_INVALID,
  TRANSLATION_BASE_LOCALE_INVALID: unitErrorMap.TRANSLATION_BASE_LOCALE_INVALID,
} as const satisfies Record<UpdateErrorCode, (typeof unitErrorMap)[keyof typeof unitErrorMap]>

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

