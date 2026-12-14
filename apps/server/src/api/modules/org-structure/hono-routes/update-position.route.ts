import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { orgStructureErrorsHttpMap as errors } from "../org-structure.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdatePositionSchema,
  PositionDtoSchema,
  OrgStructureErrorCode as Code,
} from "@avuny/contracts/org-structure"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_POSITION_MODULE_DISABLED: errors.HR_POSITION_MODULE_DISABLED,
  HR_POSITION_NOT_FOUND: errors.HR_POSITION_NOT_FOUND,
  HR_POSITION_DEPARTMENT_NOT_FOUND: errors.HR_POSITION_DEPARTMENT_NOT_FOUND,
  HR_POSITION_GRADE_NOT_FOUND: errors.HR_POSITION_GRADE_NOT_FOUND,
  HR_POSITION_CODE_CONFLICT: errors.HR_POSITION_CODE_CONFLICT,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updatePositionRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/positions/{positionId}",
    operationId: "updatePosition",
    tags: ["org-structure"],
    summary: "Update a position",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), positionId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdatePositionSchema } } },
    },
    responses: {
      200: jsonOk("Position updated", PositionDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_POSITION_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_POSITION_NOT_FOUND,
        Code.HR_POSITION_DEPARTMENT_NOT_FOUND,
        Code.HR_POSITION_GRADE_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_POSITION_CODE_CONFLICT,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, positionId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updatePosition(user.id, orgId, positionId, body)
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

export default updatePositionRoute
