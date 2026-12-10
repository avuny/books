import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  ApplicantDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_APPLICANT_NOT_FOUND: errors.HR_APPLICANT_NOT_FOUND,
  HR_APPLICANT_WITHDRAWN: errors.HR_APPLICANT_WITHDRAWN,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const withdrawApplicantConsentRoute = ({ applicants, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/applicants/{applicantId}/withdraw-consent",
    operationId: "withdrawApplicantConsent",
    tags: ["recruitment"],
    summary: "Withdraw an applicant's consent",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), applicantId: z.string().uuid() }),
    },
    responses: {
      200: jsonOk("Applicant consent withdrawn", ApplicantDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_APPLICANT_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_APPLICANT_WITHDRAWN,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, applicantId } = c.req.valid("param")
    const result = await applicants.withdrawConsent(user.id, orgId, applicantId)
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

export default withdrawApplicantConsentRoute
