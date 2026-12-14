import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DeletePositionResponseSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_POSITION_MODULE_DISABLED: errors.HR_POSITION_MODULE_DISABLED,
  HR_POSITION_NOT_FOUND: errors.HR_POSITION_NOT_FOUND,
  HR_POSITION_REFERENCED: errors.HR_POSITION_REFERENCED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deletePositionRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/positions/{positionId}",
    operationId: "deletePosition",
    tags: ["org-structure"],
    summary: "Soft-delete a position (only when no employee holds it, R2)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), positionId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Position deleted", DeletePositionResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_POSITION_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_POSITION_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_POSITION_REFERENCED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, positionId } = c.req.valid("param")
    const result = await service.deletePosition(user.id, orgId, positionId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "org-structure",
    })
  })

  return router
}

export default deletePositionRoute
