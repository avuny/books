import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  UpdateSalesReturnSchema,
  SalesReturnDtoSchema,
  SalesReturnErrorCode as Code,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { salesReturnErrorsHttpMap as errors } from "../sales-return.errors.js"
import type { RouteDeps } from "./module-routes.types.js"

// Keys here must match the codes declared in `responses` below; the cast only widens the key type.
const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  SALES_RETURN_NOT_FOUND: errors.SALES_RETURN_NOT_FOUND,
  SALES_RETURN_NOT_EDITABLE: errors.SALES_RETURN_NOT_EDITABLE,
  SALES_RETURN_DELIVERY_NOT_FOUND: errors.SALES_RETURN_DELIVERY_NOT_FOUND,
  SALES_RETURN_NO_LINES: errors.SALES_RETURN_NO_LINES,
  SALES_RETURN_LINE_NOT_ON_DELIVERY: errors.SALES_RETURN_LINE_NOT_ON_DELIVERY,
  SALES_RETURN_DUPLICATE_LINES: errors.SALES_RETURN_DUPLICATE_LINES,
  SALES_RETURN_QUANTITY_NOT_POSITIVE: errors.SALES_RETURN_QUANTITY_NOT_POSITIVE,
  SALES_RETURN_EXCEEDS_RETURNABLE: errors.SALES_RETURN_EXCEEDS_RETURNABLE,
  SALES_RETURN_EXCEEDS_ALLOCATION: errors.SALES_RETURN_EXCEEDS_ALLOCATION,
  SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY: errors.SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY,
  SALES_RETURN_ALLOCATION_UNAVAILABLE: errors.SALES_RETURN_ALLOCATION_UNAVAILABLE,
  SALES_RETURN_BATCH_NOT_ON_DELIVERY: errors.SALES_RETURN_BATCH_NOT_ON_DELIVERY,
  SALES_RETURN_DATE_BEFORE_DELIVERY: errors.SALES_RETURN_DATE_BEFORE_DELIVERY,
  SALES_RETURN_LOCATION_INVALID: errors.SALES_RETURN_LOCATION_INVALID,
  SALES_RETURN_CONDITION_DESTINATION: errors.SALES_RETURN_CONDITION_DESTINATION,
} as const

const errorMap = rawErrorMap as unknown as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const updateSalesReturnRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/sales-returns/{id}",
    operationId: "updateSalesReturn",
    tags: ["sales-return"],
    summary: "Update a draft sales return",
    middleware: [requireAuth, requirePermission("update:sales-return")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), id: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateSalesReturnSchema } } },
    },
    responses: {
      200: jsonOk("Update a draft sales return", SalesReturnDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.SALES_RETURN_NOT_FOUND, Code.SALES_RETURN_DELIVERY_NOT_FOUND]),
      409: jsonError("Conflict", [
        Code.SALES_RETURN_NOT_EDITABLE,
        Code.SALES_RETURN_EXCEEDS_RETURNABLE,
        Code.SALES_RETURN_EXCEEDS_ALLOCATION,
        Code.SALES_RETURN_ALLOCATION_UNAVAILABLE,
      ]),
      422: jsonError("Invalid request", [
        Code.SALES_RETURN_NO_LINES,
        Code.SALES_RETURN_LINE_NOT_ON_DELIVERY,
        Code.SALES_RETURN_DUPLICATE_LINES,
        Code.SALES_RETURN_QUANTITY_NOT_POSITIVE,
        Code.SALES_RETURN_BATCH_NOT_ON_DELIVERY,
        Code.SALES_RETURN_ALLOCATION_NOT_ON_DELIVERY,
        Code.SALES_RETURN_DATE_BEFORE_DELIVERY,
        Code.SALES_RETURN_LOCATION_INVALID,
        Code.SALES_RETURN_CONDITION_DESTINATION,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, id } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.update(user.id, orgId, id, body)
    return handleResult({ c, result, successStatus: 200, errorMap, errorTrans, moduleName: "sales-return" })
  })

  return router
}
