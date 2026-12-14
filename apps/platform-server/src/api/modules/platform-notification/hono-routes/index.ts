import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  NotificationLogListSchema,
  NotificationLogQuerySchema,
  NotificationPreviewSchema,
  NotificationTemplateListSchema,
  NotificationTemplateParamsSchema,
  NotificationTemplateSchema,
  NotificationTestSendResultSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformTemplateErrorCode as Code,
  SaveNotificationTemplateSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformTemplateErrorsHttpMap,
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
  listNotificationLog,
  listTemplates,
  previewTemplate,
  saveTemplate,
  sendTestToAdmin,
} from "../platform-notification.service.js"
import {
  senderFromEnv,
  type NotificationSender,
} from "../platform-notification.sender.js"

const errorMap = {
  ...platformManagementErrorsHttpMap,
  ...platformTemplateErrorsHttpMap,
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

/** Templates (list, save, preview, test send) and the notification log (A6-03). */
export const createPlatformNotificationRoutes = ({
  db,
  requireAuth,
  sender = senderFromEnv(),
}: PlatformAuthRouteDeps & { sender?: NotificationSender }) => {
  const router = createOpenAPIRouter()
  const need = (key: Parameters<typeof createRequirePlatformPermission>[1]) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-notification",
  }
  const body = (schema: typeof SaveNotificationTemplateSchema) => ({
    content: { "application/json": { schema } },
  })

  const list = createRoute({
    method: "get",
    path: "/platform-templates",
    operationId: "platformListTemplates",
    tags: ["platform-notification"],
    summary: "Notification templates, text in effect per locale",
    middleware: need("read:platform-template"),
    responses: {
      ...base,
      200: jsonOk("Templates", NotificationTemplateListSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({ c, result: await listTemplates(db), ...opts })
  )

  const save = createRoute({
    method: "put",
    path: "/platform-templates/{templateKey}/{locale}",
    operationId: "platformSaveTemplate",
    tags: ["platform-notification"],
    summary: "Save template text (variables are checked)",
    middleware: need("update:platform-template"),
    request: {
      params: NotificationTemplateParamsSchema,
      body: body(SaveNotificationTemplateSchema),
    },
    responses: { ...base, 200: jsonOk("Template", NotificationTemplateSchema) },
  })
  router.use(honoPath(save.path), requireAuth)
  router.openapi(save, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await saveTemplate(
        db,
        c.get("platformAdmin"),
        p.templateKey,
        p.locale,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const preview = createRoute({
    method: "post",
    path: "/platform-templates/{templateKey}/{locale}/preview",
    operationId: "platformPreviewTemplate",
    tags: ["platform-notification"],
    summary: "Render text with sample values",
    middleware: need("read:platform-template"),
    request: {
      params: NotificationTemplateParamsSchema,
      body: body(SaveNotificationTemplateSchema),
    },
    responses: { ...base, 200: jsonOk("Preview", NotificationPreviewSchema) },
  })
  router.use(honoPath(preview.path), requireAuth)
  router.openapi(preview, async (c) =>
    handleResult({
      c,
      result: previewTemplate(
        c.req.valid("param").templateKey,
        c.req.valid("json")
      ),
      ...opts,
    })
  )

  const test = createRoute({
    method: "post",
    path: "/platform-templates/{templateKey}/{locale}/test",
    operationId: "platformTestSendTemplate",
    tags: ["platform-notification"],
    summary: "Send the text in effect to the signed-in admin",
    middleware: need("update:platform-template"),
    request: { params: NotificationTemplateParamsSchema },
    responses: {
      ...base,
      200: jsonOk("Sent", NotificationTestSendResultSchema),
    },
  })
  router.use(honoPath(test.path), requireAuth)
  router.openapi(test, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await sendTestToAdmin(
        db,
        sender,
        c.get("platformAdmin"),
        p.templateKey,
        p.locale,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const log = createRoute({
    method: "get",
    path: "/platform-notification-log",
    operationId: "platformListNotificationLog",
    tags: ["platform-notification"],
    summary: "Notification log, newest first",
    middleware: need("read:platform-template"),
    request: { query: NotificationLogQuerySchema },
    responses: { ...base, 200: jsonOk("Log", NotificationLogListSchema) },
  })
  router.use(honoPath(log.path), requireAuth)
  router.openapi(log, async (c) =>
    handleResult({
      c,
      result: await listNotificationLog(db, c.req.valid("query")),
      ...opts,
    })
  )

  return router
}

export const platformNotificationRoutes = createPlatformNotificationRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
