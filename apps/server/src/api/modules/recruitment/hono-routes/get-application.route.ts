import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ApplicationDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_APPLICATION_NOT_FOUND: errors.HR_APPLICATION_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const getApplicationRoute = ({ applications, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/hr/applications/{applicationId}",
    operationId: "getApplication",
    tags: ["recruitment"],
    summary: "Get one application",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), applicationId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Application retrieved", ApplicationDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
      ]),
      404: jsonError("Not found", [
        Code.HR_APPLICATION_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, applicationId } = c.req.valid("param")
    const result = await applications.get(user.id, orgId, applicationId)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "recruitment",
    })
  })

  return router
}

export default getApplicationRoute
