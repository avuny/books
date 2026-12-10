import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  DeleteJobOpeningResponseSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_JOB_OPENING_NOT_FOUND: errors.HR_JOB_OPENING_NOT_FOUND,
  HR_JOB_OPENING_REFERENCED: errors.HR_JOB_OPENING_REFERENCED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const deleteJobOpeningRoute = ({ jobOpenings, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/hr/recruitment/openings/{openingId}",
    operationId: "deleteJobOpening",
    tags: ["recruitment"],
    summary: "Delete a job opening",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), openingId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Job opening deleted", DeleteJobOpeningResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_JOB_OPENING_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_JOB_OPENING_REFERENCED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, openingId } = c.req.valid("param")
    const result = await jobOpenings.remove(user.id, orgId, openingId)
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

export default deleteJobOpeningRoute
