import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  SubmitInterviewFeedbackSchema,
  InterviewFeedbackDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER: errors.HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER,
  HR_INTERVIEW_NOT_FOUND: errors.HR_INTERVIEW_NOT_FOUND,
  HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN: errors.HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const submitInterviewFeedbackRoute = ({ interviews, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/interviews/{interviewId}/feedback",
    operationId: "submitInterviewFeedback",
    tags: ["recruitment"],
    summary: "Submit feedback for an interview",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), interviewId: z.string().uuid() }),
      body: { content: { "application/json": { schema: SubmitInterviewFeedbackSchema } } },
    },
    responses: {
      201: jsonOk("Interview feedback submitted", InterviewFeedbackDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
        Code.HR_INTERVIEW_FEEDBACK_NOT_INTERVIEWER,
      ]),
      404: jsonError("Not found", [
        Code.HR_INTERVIEW_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_INTERVIEW_FEEDBACK_ALREADY_GIVEN,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, interviewId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await interviews.submitFeedback(user.id, orgId, interviewId, body)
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

export default submitInterviewFeedbackRoute
