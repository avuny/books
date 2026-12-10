import { patchHasStatus } from "../recruitment.rules.js"
import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { fail, globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { recruitmentErrorsHttpMap as errors } from "../recruitment.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateJobOpeningSchema,
  JobOpeningDtoSchema,
  RecruitmentErrorCode as Code
} from "@avuny/contracts/recruitment"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_RECRUITMENT_MODULE_DISABLED: errors.HR_RECRUITMENT_MODULE_DISABLED,
  HR_JOB_OPENING_NOT_FOUND: errors.HR_JOB_OPENING_NOT_FOUND,
  HR_JOB_OPENING_INVALID_STATE: errors.HR_JOB_OPENING_INVALID_STATE,
  HR_JOB_OPENING_POSITION_NOT_FOUND: errors.HR_JOB_OPENING_POSITION_NOT_FOUND,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateJobOpeningRoute = ({ jobOpenings, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/hr/recruitment/openings/{openingId}",
    operationId: "updateJobOpening",
    tags: ["recruitment"],
    summary: "Update a job opening (status cannot be written here)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), openingId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateJobOpeningSchema } } },
    },
    responses: {
      200: jsonOk("Job opening updated", JobOpeningDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_RECRUITMENT_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [
        Code.HR_JOB_OPENING_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_JOB_OPENING_INVALID_STATE,
        Code.HR_JOB_OPENING_POSITION_NOT_FOUND,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  // LEAD-R7 pre-validation guard: @hono/zod-openapi validates the body
  // against UpdateJobOpeningSchema before the handler runs, and the
  // schema's "send at least one field" refine only sees the body AFTER
  // Zod strips the unknown `status` key — so a status-only patch dies
  // with 422 and never reaches the service's
  // HR_JOB_OPENING_INVALID_STATE check. This middleware (after
  // requireAuth, before the OpenAPI route) peeks at a clone of the raw
  // JSON body — the original body stays untouched for validation — and
  // answers 409 in the standard domain-error envelope when the patch
  // carries a `status` key. The service stays the authoritative check
  // for direct callers; this only lets HTTP requests reach the same
  // outcome instead of the 422 shadow.
  router.use(honoPath(route.path), async (c, next) => {
    if (c.req.method !== "PATCH") {
      await next()
      return
    }
    let raw: unknown
    try {
      raw = await c.req.raw.clone().json()
    } catch {
      // No (or malformed) JSON body: leave it to the schema validator.
      await next()
      return
    }
    if (!patchHasStatus(raw)) {
      await next()
      return
    }
    const errorTrans = trans({ lang: getRequestLocale() })
    return handleResult({
      c,
      result: fail({
        error: Code.HR_JOB_OPENING_INVALID_STATE,
        msg: "Job opening status can only change through open, hold, fill or close",
      }),
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "recruitment",
    })
  })

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, openingId } = c.req.valid("param")
    const body = c.req.valid("json")
    const rawBody: unknown = await c.req.json()
    const result = await jobOpenings.update(user.id, orgId, openingId, body, rawBody)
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

export default updateJobOpeningRoute
