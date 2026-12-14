import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformCancelSubscriptionSchema,
  PlatformChangeSubscriptionSchema,
  PlatformResumeSubscriptionSchema,
  PlatformSubscriptionErrorCode as Code,
  PlatformSubscriptionExportQuerySchema,
  PlatformSubscriptionExportSchema,
  PlatformSubscriptionListQuerySchema,
  PlatformSubscriptionListSchema,
  PlatformSubscriptionParamsSchema,
  PlatformSubscriptionSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
} from "@avuny/contracts/platform-admin"
import {
  platformSubscriptionErrorsHttpMap,
  platformManagementErrorsHttpMap,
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
  cancelSubscription,
  changeSubscriptionPlan,
  exportPlatformSubscriptions,
  listPlatformSubscriptions,
  resumeSubscription,
} from "../platform-subscription.service.js"

const errorMap = {
  ...platformManagementErrorsHttpMap,
  ...platformSubscriptionErrorsHttpMap,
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

/** Subscriptions: list, cancel, resume, change plan (A4-04). Each action is audited. */
export const createPlatformSubscriptionRoutes = ({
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
    moduleName: "platform-subscription",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-subscriptions",
    operationId: "platformListSubscriptions",
    tags: ["platform-subscription"],
    summary: "Subscriptions, newest first",
    middleware: need("read:platform-subscription"),
    request: { query: PlatformSubscriptionListQuerySchema },
    responses: {
      ...base,
      200: jsonOk("Subscriptions", PlatformSubscriptionListSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listPlatformSubscriptions(db, c.req.valid("query")),
      ...opts,
    })
  )

  // A7-01c: gated on read:platform-subscription, the same key as the list. The registry has no
  // separate export action for subscriptions; see the plan on #157.
  const exportRoute = createRoute({
    method: "get",
    path: "/platform-subscriptions-export",
    operationId: "platformExportSubscriptions",
    tags: ["platform-subscription"],
    summary: "CSV of the subscription list under the screen's filters, capped at 5000 rows",
    middleware: need("read:platform-subscription"),
    request: { query: PlatformSubscriptionExportQuerySchema },
    responses: {
      ...base,
      200: jsonOk("CSV", PlatformSubscriptionExportSchema),
    },
  })
  router.use(honoPath(exportRoute.path), requireAuth)
  router.openapi(exportRoute, async (c) =>
    handleResult({
      c,
      result: await exportPlatformSubscriptions(db, c.req.valid("query")),
      ...opts,
    })
  )

  const cancel = createRoute({
    method: "post",
    path: "/platform-subscriptions/{subscriptionId}/cancel",
    operationId: "platformCancelSubscription",
    tags: ["platform-subscription"],
    summary: "Cancel at period end or immediately",
    middleware: need("cancel:platform-subscription"),
    request: {
      params: PlatformSubscriptionParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformCancelSubscriptionSchema },
        },
      },
    },
    responses: {
      ...base,
      200: jsonOk("Subscription", PlatformSubscriptionSchema),
    },
  })
  router.use(honoPath(cancel.path), requireAuth)
  router.openapi(cancel, async (c) =>
    handleResult({
      c,
      result: await cancelSubscription(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").subscriptionId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const resume = createRoute({
    method: "post",
    path: "/platform-subscriptions/{subscriptionId}/resume",
    operationId: "platformResumeSubscription",
    tags: ["platform-subscription"],
    summary: "Undo a scheduled cancellation",
    middleware: need("resume:platform-subscription"),
    request: {
      params: PlatformSubscriptionParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformResumeSubscriptionSchema },
        },
      },
    },
    responses: {
      ...base,
      200: jsonOk("Subscription", PlatformSubscriptionSchema),
    },
  })
  router.use(honoPath(resume.path), requireAuth)
  router.openapi(resume, async (c) =>
    handleResult({
      c,
      result: await resumeSubscription(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").subscriptionId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const change = createRoute({
    method: "post",
    path: "/platform-subscriptions/{subscriptionId}/change",
    operationId: "platformChangeSubscriptionPlan",
    tags: ["platform-subscription"],
    summary: "Change plan now",
    middleware: need("change:platform-subscription"),
    request: {
      params: PlatformSubscriptionParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformChangeSubscriptionSchema },
        },
      },
    },
    responses: {
      ...base,
      200: jsonOk("Subscription", PlatformSubscriptionSchema),
    },
  })
  router.use(honoPath(change.path), requireAuth)
  router.openapi(change, async (c) =>
    handleResult({
      c,
      result: await changeSubscriptionPlan(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").subscriptionId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformSubscriptionRoutes = createPlatformSubscriptionRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
