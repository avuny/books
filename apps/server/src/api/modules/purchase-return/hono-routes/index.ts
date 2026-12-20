import { createRoute } from "@hono/zod-openapi"
import type { MiddlewareHandler } from "hono"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult, logHttpRequest } from "@avuny/hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreatePurchaseReturnSchema,
  PurchaseReturnDtoSchema,
  PurchaseReturnErrorCode as Code,
  PurchaseReturnListResponseSchema,
  PurchaseReturnRefusalSchema,
  ReturnableResponseSchema,
  ReversePurchaseReturnSchema,
  RoleErrorCode,
  UpdatePurchaseReturnSchema,
  type PermissionKey,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { purchaseReturnErrorMap } from "../purchase-return.error-map.js"
import { purchaseReturnService } from "../deps.js"
import type { PurchaseReturnService } from "../purchase-return.service.js"

export interface RouteDeps {
  service: PurchaseReturnService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

const errorMap = purchaseReturnErrorMap as any

const NOT_FOUND: [string, ...string[]] = [Code.PURCHASE_RETURN_NOT_FOUND, Code.PURCHASE_RETURN_RECEIPT_NOT_FOUND]
const CONFLICT: [string, ...string[]] = [
  Code.PURCHASE_RETURN_NOT_EDITABLE,
  Code.PURCHASE_RETURN_NOT_DELETABLE,
  Code.PURCHASE_RETURN_ALREADY_POSTED,
  Code.PURCHASE_RETURN_NOT_POSTED,
  Code.PURCHASE_RETURN_RECEIPT_NOT_POSTED,
  Code.PURCHASE_RETURN_EXCEEDS_RETURNABLE,
  Code.PURCHASE_RETURN_LINE_PARTLY_BILLED,
  Code.PURCHASE_RETURN_BILLED_NOT_POSTED,
  Code.PURCHASE_RETURN_BILLED_NOT_AVAILABLE,
  Code.PURCHASE_RETURN_STOCK_NOT_AVAILABLE,
  Code.PURCHASE_RETURN_LAYER_UNAVAILABLE,
  Code.PURCHASE_RETURN_POSTING_FAILED,
  Code.PURCHASE_RETURN_HAS_DOWNSTREAM,
  Code.PURCHASE_RETURN_STOCK_ALREADY_USED,
  Code.PURCHASE_RETURN_NUMBER_TAKEN,
]
const INVALID: [string, ...string[]] = [
  Code.PURCHASE_RETURN_NO_LINES,
  Code.PURCHASE_RETURN_LINE_NOT_ON_RECEIPT,
  Code.PURCHASE_RETURN_DUPLICATE_LINES,
  Code.PURCHASE_RETURN_QUANTITY_NOT_POSITIVE,
  Code.PURCHASE_RETURN_DATE_BEFORE_RECEIPT,
  Code.PURCHASE_RETURN_LOCATION_INVALID,
]

const ids = z.object({ orgId: z.string().uuid(), id: z.string().uuid() })

export const createPurchaseReturnRoutes = ({ service, requireAuth, requirePermission = defaultRequirePermission }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const base = (permission: PermissionKey, method: "get" | "post" | "patch" | "delete", path: string, operationId: string, summary: string) =>
    ({ method, path, operationId, tags: ["purchase-return"] as string[], summary, middleware: [requireAuth, requirePermission(permission)] as MiddlewareHandler[] })
  const common = {
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: jsonError("Not found", NOT_FOUND),
    409: jsonError("Conflict", CONFLICT),
    422: jsonError("Invalid request", INVALID),
    ...globalErrorResponses,
  }
  const translate = () => trans({ lang: getRequestLocale() })

  /**
   * The one failure shape that carries figures (#1652).
   *
   * `handleResult` answers every failure with the code's translated message and drops `result.meta`. Making it
   * prefer the service's message would change every module's failures and put an English sentence over the
   * Arabic one, so a refusal that leaves a quantity is answered here instead: the same body `handleResult`
   * builds, plus one additive optional field carrying the figures the decision was made with. Every other
   * failure, and every refusal without figures, still goes through `handleResult`.
   */
  const run = async (c: any, status: 200 | 201, result: any): Promise<any> => {
    const refusal = result.success ? undefined : (result.meta as { refusal?: unknown } | undefined)?.refusal
    const mapped = result.success
      ? undefined
      : (errorMap as Record<string, { statusCode: ContentfulStatusCode; responseMessage: string }>)[String(result.error)]
    if (refusal && mapped) {
      const message = translate()(`purchase-return:errors.${result.error}`) || mapped.responseMessage || "An error occurred"
      logHttpRequest({ c, level: "info", error: result.error, msg: result.msg, meta: result.meta })
      return c.json({ success: false, code: result.error, message, type: "domain", meta: { refusal } }, mapped.statusCode)
    }
    return handleResult({ c, result, successStatus: status, errorMap, errorTrans: translate(), moduleName: "purchase-return" })
  }

  /**
   * The 409 body for the route that can refuse with figures: the same domain-error shape `jsonError` declares,
   * plus the optional `meta.refusal` the screen renders. Additive, so a client that ignores it reads the
   * message alone and nothing it already handles changes.
   */
  const conflictWithRefusal = () => {
    const base = jsonError("Conflict", CONFLICT)
    return {
      description: base.description,
      content: {
        "application/json": {
          schema: base.content["application/json"].schema.extend({
            meta: z.object({ refusal: PurchaseReturnRefusalSchema }).optional(),
          }),
        },
      },
    }
  }

  const create = createRoute({
    ...base("create:purchase-return", "post", "/organizations/{orgId}/purchase-receipts/{id}/returns", "createPurchaseReturn", "Create a draft return against a posted receipt"),
    request: { params: ids, body: { content: { "application/json": { schema: CreatePurchaseReturnSchema } } } },
    responses: { 201: jsonOk("Return created", PurchaseReturnDtoSchema), ...common },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 201, await service.createForReceipt(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const list = createRoute({
    ...base("read:purchase-return", "get", "/organizations/{orgId}/purchase-receipts/{id}/returns", "listPurchaseReturns", "List returns of a receipt"),
    request: { params: ids },
    responses: { 200: jsonOk("Returns retrieved", PurchaseReturnListResponseSchema), ...common },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.listByReceipt(c.get("user").id, orgId, id))
  })

  const returnable = createRoute({
    ...base("read:purchase-return", "get", "/organizations/{orgId}/purchase-receipts/{id}/returnable", "getReturnableQuantities", "Quantities of a receipt that can still be returned"),
    request: { params: ids },
    responses: { 200: jsonOk("Returnable quantities", ReturnableResponseSchema), ...common },
  })
  router.use(honoPath(returnable.path), requireAuth)
  router.openapi(returnable, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.returnable(c.get("user").id, orgId, id))
  })

  const post = createRoute({
    ...base("post:purchase-return", "post", "/organizations/{orgId}/purchase-returns/{id}/post", "postPurchaseReturn", "Post a draft return"),
    request: { params: ids },
    responses: { 200: jsonOk("Return posted", PurchaseReturnDtoSchema), ...common, 409: conflictWithRefusal() },
  })
  router.use(honoPath(post.path), requireAuth)
  router.openapi(post, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.post(c.get("user").id, orgId, id))
  })

  const reverse = createRoute({
    ...base("reverse:purchase-return", "post", "/organizations/{orgId}/purchase-returns/{id}/reverse", "reversePurchaseReturn", "Reverse a posted return"),
    request: { params: ids, body: { content: { "application/json": { schema: ReversePurchaseReturnSchema } } } },
    responses: { 200: jsonOk("Return reversed", PurchaseReturnDtoSchema), ...common },
  })
  router.use(honoPath(reverse.path), requireAuth)
  router.openapi(reverse, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.reverse(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const get = createRoute({
    ...base("read:purchase-return", "get", "/organizations/{orgId}/purchase-returns/{id}", "getPurchaseReturn", "Get a return"),
    request: { params: ids },
    responses: { 200: jsonOk("Return retrieved", PurchaseReturnDtoSchema), ...common },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.get(c.get("user").id, orgId, id))
  })

  const update = createRoute({
    ...base("update:purchase-return", "patch", "/organizations/{orgId}/purchase-returns/{id}", "updatePurchaseReturn", "Update a draft return"),
    request: { params: ids, body: { content: { "application/json": { schema: UpdatePurchaseReturnSchema } } } },
    responses: { 200: jsonOk("Return updated", PurchaseReturnDtoSchema), ...common },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.update(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const del = createRoute({
    ...base("delete:purchase-return", "delete", "/organizations/{orgId}/purchase-returns/{id}", "deletePurchaseReturn", "Delete a draft return"),
    request: { params: ids },
    responses: { 200: jsonOk("Return deleted", z.object({ id: z.string().uuid() })), ...common },
  })
  router.use(honoPath(del.path), requireAuth)
  router.openapi(del, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.delete(c.get("user").id, orgId, id))
  })

  return router
}

export const purchaseReturnRoutes = createPurchaseReturnRoutes({ service: purchaseReturnService, requireAuth: defaultRequireAuth })
export default purchaseReturnRoutes
