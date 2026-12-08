import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformPlanErrorCode as PlanCode,
  PlanMarketingDtoSchema,
  PutPlanMarketingSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformPlanErrorsHttpMap,
} from "../../platform-admin/platform-management.errors.js"
import {
  createRequirePlatformAuth,
  createRequirePlatformPermission,
  getRequestContext,
} from "../../platform-auth/platform-auth.middleware.js"
import {
  honoPath,
  jsonError,
  jsonOk,
  type PlatformAuthRouteDeps,
} from "../../platform-auth/hono-routes/_shared.js"
import { db as defaultDb } from "../../../db.js"
import {
  getPlanMarketing,
  putPlanMarketing,
} from "../platform-plan-marketing.service.js"

/** Plan marketing routes (A8-02, landing spec 3.2): the pricing section's copy for one plan. */

const errorMap = {
  ...platformPlanErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const allCodes = Object.values(PlanCode) as [string, ...string[]]
const planParams = z.object({ planId: z.string().uuid() })
const base = {
  404: jsonError("Not found", allCodes),
  409: jsonError("Conflict", allCodes),
  422: jsonError("Invalid", allCodes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}
const body = <T extends z.ZodTypeAny>(schema: T) => ({
  content: { "application/json": { schema } },
})

export const createPlatformPlanMarketingRoutes = ({
  db = defaultDb,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const need = (key: Parameters<typeof createRequirePlatformPermission>[1]) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-plan-marketing",
  }

  const get = createRoute({
    method: "get",
    path: "/platform-plan-marketing/{planId}",
    operationId: "platformGetPlanMarketing",
    tags: ["platform-plan-marketing"],
    summary:
      "Marketing text of a plan's draft, or of its published version when it has no draft",
    middleware: need("read:platform-plan-marketing"),
    request: { params: planParams },
    responses: {
      ...base,
      200: jsonOk("Plan marketing", PlanMarketingDtoSchema),
    },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) =>
    handleResult({
      c,
      result: await getPlanMarketing(db, c.req.valid("param").planId),
      ...opts,
    })
  )

  const put = createRoute({
    method: "put",
    path: "/platform-plan-marketing/{planId}",
    operationId: "platformPutPlanMarketing",
    tags: ["platform-plan-marketing"],
    summary: "Write a plan's marketing text on its draft version",
    middleware: need("update:platform-plan-marketing"),
    request: {
      params: planParams,
      body: body(PutPlanMarketingSchema),
    },
    responses: {
      ...base,
      200: jsonOk("Plan marketing", PlanMarketingDtoSchema),
    },
  })
  router.use(honoPath(put.path), requireAuth)
  router.openapi(put, async (c) =>
    handleResult({
      c,
      result: await putPlanMarketing(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").planId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformPlanMarketingRoutes = createPlatformPlanMarketingRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
