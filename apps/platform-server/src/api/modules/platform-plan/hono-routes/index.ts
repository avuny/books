import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformCatalogModuleParamsSchema,
  PlatformCatalogModuleSchema,
  PlatformCatalogSchema,
  PlatformUpdateCatalogModuleSchema,
  PlatformManagementErrorCode as MgmtCode,
  PlatformPlanDetailSchema,
  PlatformPlanErrorCode as Code,
  PlatformPlanImpactSchema,
  PlatformPlanListItemSchema,
  PlatformPricingPreviewSchema,
  PlatformPlanValidationSchema,
  PlatformPublishPlanSchema,
  PlatformPublishedVersionSchema,
  PlatformRollbackPlanSchema,
  PlatformUpdateDraftSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformPlanErrorsHttpMap as errors,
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
  getPlan,
  listCatalog,
  listPlans,
  planImpact,
  pricingPreview,
  publishPlan,
  rollbackPlan,
  updateCatalogModule,
  updateDraft,
  validatePlanDraft,
} from "../platform-plan.service.js"

const errorMap = { ...errors, ...platformManagementErrorsHttpMap }
const planId = z.object({ planId: z.string().uuid() })
const allPlanCodes = Object.values(Code) as [string, ...string[]]
const base = {
  404: jsonError("Not found", allPlanCodes),
  409: jsonError("Conflict", allPlanCodes),
  422: jsonError("Invalid", allPlanCodes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}
const body = <T extends z.ZodTypeAny>(schema: T) => ({
  content: { "application/json": { schema } },
})

/** Plan configurator routes (A2-02): catalog, plans, draft, validate, publish, rollback. */
export const createPlatformPlanRoutes = ({
  db,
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
    moduleName: "platform-plan",
  }

  const catalog = createRoute({
    method: "get",
    path: "/platform-catalog",
    operationId: "platformGetCatalog",
    tags: ["platform-plan"],
    summary: "Entitlement catalog: the keys a plan can carry",
    middleware: need("read:platform-catalog"),
    responses: { ...base, 200: jsonOk("Catalog", PlatformCatalogSchema) },
  })
  router.use(honoPath(catalog.path), requireAuth)
  router.openapi(catalog, async (c) =>
    handleResult({ c, result: ok({ data: await listCatalog(db) }), ...opts })
  )

  const putModule = createRoute({
    method: "put",
    path: "/platform-catalog/modules/{moduleKey}",
    operationId: "platformUpdateCatalogModule",
    tags: ["platform-plan"],
    summary: "Rename a module and edit its description (text only)",
    middleware: need("update:platform-catalog"),
    request: {
      params: PlatformCatalogModuleParamsSchema,
      body: body(PlatformUpdateCatalogModuleSchema),
    },
    responses: { ...base, 200: jsonOk("Module", PlatformCatalogModuleSchema) },
  })
  router.use(honoPath(putModule.path), requireAuth)
  router.openapi(putModule, async (c) =>
    handleResult({
      c,
      result: await updateCatalogModule(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").moduleKey,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const list = createRoute({
    method: "get",
    path: "/platform-plans",
    operationId: "platformListPlans",
    tags: ["platform-plan"],
    summary: "List plans",
    middleware: need("read:platform-plan"),
    responses: {
      ...base,
      200: jsonOk("Plans", z.array(PlatformPlanListItemSchema)),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({ c, result: ok({ data: await listPlans(db) }), ...opts })
  )

  const preview = createRoute({
    method: "get",
    path: "/platform-plans/pricing-preview",
    operationId: "platformPricingPreview",
    tags: ["platform-plan"],
    summary: "The public pricing table as customers would see it",
    middleware: need("read:platform-plan"),
    responses: {
      ...base,
      200: jsonOk("Pricing preview", PlatformPricingPreviewSchema),
    },
  })
  router.use(honoPath(preview.path), requireAuth)
  router.openapi(preview, async (c) =>
    handleResult({ c, result: ok({ data: await pricingPreview(db) }), ...opts })
  )

  const get = createRoute({
    method: "get",
    path: "/platform-plans/{planId}",
    operationId: "platformGetPlan",
    tags: ["platform-plan"],
    summary: "One plan with its versions, published entries and draft",
    middleware: need("read:platform-plan"),
    request: { params: planId },
    responses: {
      ...base,
      200: jsonOk("Plan", PlatformPlanDetailSchema),
      404: jsonError("Plan not found", [Code.PLAN_NOT_FOUND]),
    },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) =>
    handleResult({
      c,
      result: await getPlan(db, c.req.valid("param").planId),
      ...opts,
    })
  )

  const patch = createRoute({
    method: "patch",
    path: "/platform-plans/{planId}/draft",
    operationId: "platformUpdatePlanDraft",
    tags: ["platform-plan"],
    summary: "Set or remove entries on the draft (opens it when missing)",
    middleware: need("update:platform-plan"),
    request: { params: planId, body: body(PlatformUpdateDraftSchema) },
    responses: {
      ...base,
      200: jsonOk("Plan with its draft", PlatformPlanDetailSchema),
      404: jsonError("Plan not found", [Code.PLAN_NOT_FOUND]),
    },
  })
  router.use(honoPath(patch.path), requireAuth)
  router.openapi(patch, async (c) =>
    handleResult({
      c,
      result: await updateDraft(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").planId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const impact = createRoute({
    method: "get",
    path: "/platform-plans/{planId}/draft/impact",
    operationId: "platformPlanDraftImpact",
    tags: ["platform-plan"],
    summary: "What publishing the draft would do to current subscribers",
    middleware: need("read:platform-plan"),
    request: { params: planId },
    responses: {
      ...base,
      200: jsonOk("Impact", PlatformPlanImpactSchema),
    },
  })
  router.use(honoPath(impact.path), requireAuth)
  router.openapi(impact, async (c) =>
    handleResult({
      c,
      result: await planImpact(db, c.req.valid("param").planId),
      ...opts,
    })
  )

  const validate = createRoute({
    method: "post",
    path: "/platform-plans/{planId}/draft/validate",
    operationId: "platformValidatePlanDraft",
    tags: ["platform-plan"],
    summary: "Check the draft against the catalog, dependencies and prices",
    middleware: need("update:platform-plan"),
    request: { params: planId },
    responses: {
      ...base,
      200: jsonOk(
        "Problems found (empty when publishable)",
        PlatformPlanValidationSchema
      ),
      404: jsonError("Plan not found", [Code.PLAN_NOT_FOUND]),
      409: jsonError("No draft", [Code.NO_DRAFT]),
    },
  })
  router.use(honoPath(validate.path), requireAuth)
  router.openapi(validate, async (c) =>
    handleResult({
      c,
      result: await validatePlanDraft(db, c.req.valid("param").planId),
      ...opts,
    })
  )

  const publish = createRoute({
    method: "post",
    path: "/platform-plans/{planId}/publish",
    operationId: "platformPublishPlan",
    tags: ["platform-plan"],
    summary: "Publish the draft as the new version",
    middleware: need("publish:platform-plan"),
    request: { params: planId, body: body(PlatformPublishPlanSchema) },
    responses: {
      ...base,
      200: jsonOk("Published", PlatformPublishedVersionSchema),
      404: jsonError("Plan not found", [Code.PLAN_NOT_FOUND]),
      409: jsonError("No draft", [Code.NO_DRAFT]),
      422: jsonError("Draft has problems", [Code.PLAN_INVALID]),
    },
  })
  router.use(honoPath(publish.path), requireAuth)
  router.openapi(publish, async (c) =>
    handleResult({
      c,
      result: await publishPlan(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").planId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const rollback = createRoute({
    method: "post",
    path: "/platform-plans/{planId}/rollback",
    operationId: "platformRollbackPlan",
    tags: ["platform-plan"],
    summary: "Publish an earlier version again as a new version",
    middleware: need("publish:platform-plan"),
    request: { params: planId, body: body(PlatformRollbackPlanSchema) },
    responses: {
      ...base,
      200: jsonOk("Published", PlatformPublishedVersionSchema),
      404: jsonError("Not found", [
        Code.PLAN_NOT_FOUND,
        Code.VERSION_NOT_FOUND,
      ]),
      409: jsonError("A draft is open", [Code.DRAFT_EXISTS]),
      422: jsonError("Version has problems", [Code.PLAN_INVALID]),
    },
  })
  router.use(honoPath(rollback.path), requireAuth)
  router.openapi(rollback, async (c) =>
    handleResult({
      c,
      result: await rollbackPlan(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").planId,
        c.req.valid("json").version,
        c.req.valid("json").reason,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformPlanRoutes = createPlatformPlanRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
