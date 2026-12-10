import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  MoveApplicationSchema,
  ApplicationDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_APPLICATION_NOT_FOUND: errors.HR_APPLICATION_NOT_FOUND,
  HR_APPLICATION_INVALID_STAGE: errors.HR_APPLICATION_INVALID_STAGE,
  HR_APPLICATION_REJECTION_REASON_REQUIRED: errors.HR_APPLICATION_REJECTION_REASON_REQUIRED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const moveApplicationRoute = ({ applications, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/applications/{applicationId}/move",
    operationId: "moveApplication",
    tags: ["recruitment"],
    summary: "Move an application to another stage",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), applicationId: z.string().uuid() }),
      body: { content: { "application/json": { schema: MoveApplicationSchema } } },
    },
    responses: {
      200: jsonOk("Application moved", ApplicationDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_APPLICATION_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_APPLICATION_INVALID_STAGE,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_APPLICATION_REJECTION_REASON_REQUIRED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, applicationId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await applications.move(user.id, orgId, applicationId, body)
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

export default moveApplicationRoute
