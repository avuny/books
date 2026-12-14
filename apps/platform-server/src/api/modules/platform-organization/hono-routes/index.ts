import { createRoute } from "@hono/zod-openapi"
import type { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformOrganizationDetailSchema,
  PlatformOrganizationErrorCode as Code,
  PlatformOrganizationListQuerySchema,
  PlatformOrganizationListSchema,
  PlatformOrganizationStatusChangeSchema,
  PlatformAssignPlanSchema,
  PlatformExtendTrialSchema,
  PlatformOrganizationParamsSchema,
  PlatformRemoveOverrideSchema,
  PlatformSetOverrideSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformManagementErrorsHttpMap,
  platformOrganizationErrorsHttpMap,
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
  assignPlan,
  extendOrgTrial,
  getOrganization,
  listOrganizations,
  removeOrgOverride,
  setOrgOverride,
  suspendOrganization,
  unsuspendOrganization,
} from "../platform-organization.service.js"

const errorMap = {
  ...platformOrganizationErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const codes = Object.values(Code) as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", codes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED, ...codes]),
  ...globalErrorResponses,
}

/** Organizations list and detail, read only (A4-01). */
export const createPlatformOrganizationRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const need = [
    requireAuth,
    createRequirePlatformPermission(db, "read:platform-organization"),
  ] as [typeof requireAuth, ReturnType<typeof createRequirePlatformPermission>]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-organization",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-organizations",
    operationId: "platformListOrganizations",
    tags: ["platform-organization"],
    summary: "Organizations, newest first, filtered and paginated",
    middleware: need,
    request: { query: PlatformOrganizationListQuerySchema },
    responses: {
      ...base,
      200: jsonOk("Organizations", PlatformOrganizationListSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listOrganizations(db, c.req.valid("query")),
      ...opts,
    })
  )

  const detail = createRoute({
    method: "get",
    path: "/platform-organizations/{orgId}",
    operationId: "platformGetOrganization",
    tags: ["platform-organization"],
    summary:
      "One organization: members, subscription, modules, overrides, limits",
    middleware: need,
    request: { params: PlatformOrganizationParamsSchema },
    responses: {
      ...base,
      200: jsonOk("Organization", PlatformOrganizationDetailSchema),
    },
  })
  router.use(honoPath(detail.path), requireAuth)
  router.openapi(detail, async (c) =>
    handleResult({
      c,
      result: await getOrganization(db, c.req.valid("param").orgId),
      ...opts,
    })
  )

  const needKey = (
    key: Parameters<typeof createRequirePlatformPermission>[1]
  ) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const action = <S extends z.ZodTypeAny>(cfg: {
    path: string
    operationId: string
    summary: string
    permission: Parameters<typeof createRequirePlatformPermission>[1]
    schema: S
  }) =>
    createRoute({
      method: "post",
      path: cfg.path,
      operationId: cfg.operationId,
      tags: ["platform-organization"],
      summary: cfg.summary,
      middleware: needKey(cfg.permission),
      request: {
        params: PlatformOrganizationParamsSchema,
        body: { content: { "application/json": { schema: cfg.schema } } },
      },
      responses: {
        ...base,
        200: jsonOk("Organization", PlatformOrganizationDetailSchema),
      },
    })

  const assign = action({
    path: "/platform-organizations/{orgId}/assign-plan",
    operationId: "platformAssignPlan",
    summary: "Move an organization to a plan by hand (no provider, no trial)",
    permission: "assign_plan:platform-organization",
    schema: PlatformAssignPlanSchema,
  })
  router.use(honoPath(assign.path), requireAuth)
  router.openapi(assign, async (c) =>
    handleResult({
      c,
      result: await assignPlan(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const extend = action({
    path: "/platform-organizations/{orgId}/extend-trial",
    operationId: "platformExtendTrial",
    summary: "Extend a running trial by whole days",
    permission: "extend_trial:platform-organization",
    schema: PlatformExtendTrialSchema,
  })
  router.use(honoPath(extend.path), requireAuth)
  router.openapi(extend, async (c) =>
    handleResult({
      c,
      result: await extendOrgTrial(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const grant = action({
    path: "/platform-organizations/{orgId}/overrides",
    operationId: "platformSetOverride",
    summary:
      "Grant or replace an entitlement override, with reason and optional expiry",
    permission: "override:platform-organization",
    schema: PlatformSetOverrideSchema,
  })
  router.use(honoPath(grant.path), requireAuth)
  router.openapi(grant, async (c) =>
    handleResult({
      c,
      result: await setOrgOverride(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const revoke = action({
    path: "/platform-organizations/{orgId}/overrides/remove",
    operationId: "platformRemoveOverride",
    summary: "Remove an entitlement override",
    permission: "override:platform-organization",
    schema: PlatformRemoveOverrideSchema,
  })
  router.use(honoPath(revoke.path), requireAuth)
  router.openapi(revoke, async (c) =>
    handleResult({
      c,
      result: await removeOrgOverride(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const suspend = action({
    path: "/platform-organizations/{orgId}/suspend",
    operationId: "platformSuspendOrganization",
    summary: "Suspend an organization for fraud or abuse, with a reason",
    permission: "suspend:platform-organization",
    schema: PlatformOrganizationStatusChangeSchema,
  })
  router.use(honoPath(suspend.path), requireAuth)
  router.openapi(suspend, async (c) =>
    handleResult({
      c,
      result: await suspendOrganization(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const unsuspend = action({
    path: "/platform-organizations/{orgId}/unsuspend",
    operationId: "platformUnsuspendOrganization",
    summary:
      "Lift a suspension; the access state returns to what the subscription implies",
    permission: "suspend:platform-organization",
    schema: PlatformOrganizationStatusChangeSchema,
  })
  router.use(honoPath(unsuspend.path), requireAuth)
  router.openapi(unsuspend, async (c) =>
    handleResult({
      c,
      result: await unsuspendOrganization(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").orgId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformOrganizationRoutes = createPlatformOrganizationRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
