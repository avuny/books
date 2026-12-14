import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { fail, globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { activityErrorsHttpMap as errors } from "../activity.errors.js"
import {
  patchHasStatusField,
  patchHasImmutableField,
} from "../activity.rules.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  UpdateActivitySchema,
  ActivityDtoSchema,
  ActivityErrorCode as Code,
} from "@avuny/contracts/activity"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  CRM_MODULE_DISABLED: errors.CRM_MODULE_DISABLED,
  CRM_ACTIVITY_NOT_FOUND: errors.CRM_ACTIVITY_NOT_FOUND,
  CRM_INVALID_TRANSITION: errors.CRM_INVALID_TRANSITION,
  CRM_ACTIVITY_IMMUTABLE_FIELD: errors.CRM_ACTIVITY_IMMUTABLE_FIELD,
  CRM_ACTIVITY_DUE_REQUIRED: errors.CRM_ACTIVITY_DUE_REQUIRED,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const updateActivityRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/crm/activities/{activityId}",
    operationId: "activityUpdate",
    tags: ["activity"],
    summary: "Update an activity (ACT-R4: status and parent/type cannot be written here)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), activityId: z.string().uuid() }),
      body: { content: { "application/json": { schema: UpdateActivitySchema } } },
    },
    responses: {
      200: jsonOk("Activity updated", ActivityDtoSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.CRM_MODULE_DISABLED,
      ]),
      404: jsonError("Not found", [Code.CRM_ACTIVITY_NOT_FOUND]),
      409: jsonError("Conflict", [Code.CRM_INVALID_TRANSITION]),
      422: jsonError("Unprocessable", [
        Code.CRM_ACTIVITY_IMMUTABLE_FIELD,
        Code.CRM_ACTIVITY_DUE_REQUIRED,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  // ACT-R4 pre-validation guard: @hono/zod-openapi validates the body
  // against UpdateActivitySchema before the handler runs, and the schema's
  // "send at least one field" refine only sees the body AFTER Zod strips
  // the unknown `status` / `leadId` / `type` keys — so a patch carrying
  // only a forbidden key dies with 422 and never reaches the service's
  // CRM_INVALID_TRANSITION / CRM_ACTIVITY_IMMUTABLE_FIELD check. This
  // middleware (after requireAuth, before the OpenAPI route) peeks at a
  // clone of the raw JSON body — the original body stays untouched for
  // validation — and answers with the domain error when the patch carries
  // a forbidden key. The service stays the authoritative ACT-R4 check for
  // direct callers.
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
    if (patchHasStatusField(raw)) {
      const errorTrans = trans({ lang: getRequestLocale() })
      return handleResult({
        c,
        result: fail({
          error: Code.CRM_INVALID_TRANSITION,
          msg: "Activity status can only change through complete or cancel",
        }),
        successStatus: 200,
        errorMap,
        errorTrans,
        moduleName: "activity",
      })
    }
    if (patchHasImmutableField(raw)) {
      const errorTrans = trans({ lang: getRequestLocale() })
      return handleResult({
        c,
        result: fail({
          error: Code.CRM_ACTIVITY_IMMUTABLE_FIELD,
          msg: "The lead, deal, or type of an activity cannot change",
        }),
        successStatus: 200,
        errorMap,
        errorTrans,
        moduleName: "activity",
      })
    }
    await next()
  })

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, activityId } = c.req.valid("param")
    const body = c.req.valid("json")

    // ACT-R4: the schema is not .strict(), so the raw body goes to the
    // service alongside the validated body; forbidden keys there are
    // rejected with 409 / 422. The pre-validation guard above is what
    // lets a forbidden-key-only patch reach this point at all.
    const rawBody: unknown = await c.req.json()
    const result = await service.update(user.id, orgId, activityId, body, rawBody)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "activity",
    })
  })

  return router
}

export default updateActivityRoute
