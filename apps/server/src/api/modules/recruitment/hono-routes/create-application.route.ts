import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  CreateApplicationSchema,
  ApplicationDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_APPLICATION_APPLICANT_NOT_FOUND: errors.HR_APPLICATION_APPLICANT_NOT_FOUND,
  HR_APPLICATION_OPENING_NOT_FOUND: errors.HR_APPLICATION_OPENING_NOT_FOUND,
  HR_APPLICATION_DUPLICATE: errors.HR_APPLICATION_DUPLICATE,
  HR_APPLICANT_CONSENT_REQUIRED: errors.HR_APPLICANT_CONSENT_REQUIRED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const createApplicationRoute = ({ applications, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/applications",
    operationId: "createApplication",
    tags: ["recruitment"],
    summary: "Create an application for an applicant and opening",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateApplicationSchema } } },
    },
    responses: {
      201: jsonOk("Application created", ApplicationDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_APPLICATION_APPLICANT_NOT_FOUND,
        Code.HR_APPLICATION_OPENING_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_APPLICATION_DUPLICATE,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_APPLICANT_CONSENT_REQUIRED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await applications.create(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "recruitment",
    })
  })

  return router
}

export default createApplicationRoute
