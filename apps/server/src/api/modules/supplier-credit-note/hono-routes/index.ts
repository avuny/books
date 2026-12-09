import { createRoute } from "@hono/zod-openapi"
import type { MiddlewareHandler } from "hono"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  ApplySupplierCreditNoteSchema,
  CreateSupplierCreditNoteSchema,
  RefundSupplierCreditNoteSchema,
  SupplierCreditNoteDtoSchema,
  SupplierCreditNoteErrorCode as Code,
  SupplierCreditNoteListResponseSchema,
  PendingSupplierCreditListResponseSchema,
  ReverseSupplierCreditNoteSchema,
  RoleErrorCode,
  UpdateSupplierCreditNoteSchema,
  type PermissionKey,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { requireAuth as defaultRequireAuth } from "../../auth/index.js"
import { supplierCreditNoteErrorMap } from "../supplier-credit-note.error-map.js"
import { supplierCreditNoteService } from "../deps.js"
import type { SupplierCreditNoteService } from "../supplier-credit-note.service.js"

export interface RouteDeps {
  service: SupplierCreditNoteService
  requireAuth: MiddlewareHandler
  requirePermission?: (permission: PermissionKey) => MiddlewareHandler
}

const errorMap = supplierCreditNoteErrorMap as any

const NOT_FOUND: [string, ...string[]] = [Code.SUPPLIER_CREDIT_NOTE_NOT_FOUND, Code.SUPPLIER_CREDIT_NOTE_RETURN_NOT_FOUND]
const CONFLICT: [string, ...string[]] = [
  Code.SUPPLIER_CREDIT_NOTE_NOT_EDITABLE,
  Code.SUPPLIER_CREDIT_NOTE_NOT_DELETABLE,
  Code.SUPPLIER_CREDIT_NOTE_ALREADY_POSTED,
  Code.SUPPLIER_CREDIT_NOTE_NOT_POSTED,
  Code.SUPPLIER_CREDIT_NOTE_RETURN_NOT_POSTED,
  Code.SUPPLIER_CREDIT_NOTE_EXCEEDS_RETURNED,
  Code.SUPPLIER_CREDIT_NOTE_EXCEEDS_BILLED_VALUE,
  Code.SUPPLIER_CREDIT_NOTE_REFERENCE_TAKEN,
  Code.SUPPLIER_CREDIT_NOTE_POSTING_FAILED,
  Code.SUPPLIER_CREDIT_NOTE_NUMBER_TAKEN,
  Code.SUPPLIER_CREDIT_NOTE_NO_UNAPPLIED,
  Code.SUPPLIER_CREDIT_NOTE_EXCEEDS_UNAPPLIED,
  Code.SUPPLIER_CREDIT_NOTE_EXCEEDS_BILL_OUTSTANDING,
  Code.SUPPLIER_CREDIT_NOTE_SETTLED,
]
const INVALID: [string, ...string[]] = [
  Code.SUPPLIER_CREDIT_NOTE_NO_LINES,
  Code.SUPPLIER_CREDIT_NOTE_RETURN_NOT_BILLED,
  Code.SUPPLIER_CREDIT_NOTE_BILL_LINE_INVALID,
  Code.SUPPLIER_CREDIT_NOTE_MIXED_RECEIPTS,
  Code.SUPPLIER_CREDIT_NOTE_DUPLICATE_LINES,
  Code.SUPPLIER_CREDIT_NOTE_QUANTITY_NOT_POSITIVE,
  Code.SUPPLIER_CREDIT_NOTE_VALUE_NOT_POSITIVE,
  Code.SUPPLIER_CREDIT_NOTE_DATE_BEFORE_RETURN,
  Code.SUPPLIER_CREDIT_NOTE_APPLY_BILL_INVALID,
]

const org = z.object({ orgId: z.string().uuid() })
const ids = z.object({ orgId: z.string().uuid(), id: z.string().uuid() })
const listQuery = z.object({ partyId: z.string().uuid().optional(), receiptId: z.string().uuid().optional() })

export const createSupplierCreditNoteRoutes = ({ service, requireAuth, requirePermission = defaultRequirePermission }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const base = (permission: PermissionKey, method: "get" | "post" | "patch" | "delete", path: string, operationId: string, summary: string) =>
    ({ method, path, operationId, tags: ["supplier-credit-note"] as string[], summary, middleware: [requireAuth, requirePermission(permission)] as MiddlewareHandler[] })
  const common = {
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: jsonError("Not found", NOT_FOUND),
    409: jsonError("Conflict", CONFLICT),
    422: jsonError("Invalid request", INVALID),
    ...globalErrorResponses,
  }
  const run = async (c: any, status: 200 | 201, result: any): Promise<any> =>
    handleResult({ c, result, successStatus: status, errorMap, errorTrans: trans({ lang: getRequestLocale() }), moduleName: "supplier-credit-note" })

  const create = createRoute({
    ...base("create:supplier-credit-note", "post", "/organizations/{orgId}/supplier-credit-notes", "createSupplierCreditNote", "Create a draft supplier credit note for returned billed goods"),
    request: { params: org, body: { content: { "application/json": { schema: CreateSupplierCreditNoteSchema } } } },
    responses: { 201: jsonOk("Credit note created", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 201, await service.create(c.get("user").id, orgId, c.req.valid("json")))
  })

  const list = createRoute({
    ...base("read:supplier-credit-note", "get", "/organizations/{orgId}/supplier-credit-notes", "listSupplierCreditNotes", "List supplier credit notes"),
    request: { params: org, query: listQuery },
    responses: { 200: jsonOk("Credit notes retrieved", SupplierCreditNoteListResponseSchema), ...common },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 200, await service.list(c.get("user").id, orgId, c.req.valid("query")))
  })

  const pending = createRoute({
    ...base("read:supplier-credit-note", "get", "/organizations/{orgId}/supplier-credit-notes/pending", "listPendingSupplierCredits", "Returned billed goods still awaiting a supplier credit note, per supplier and return"),
    request: { params: org, query: z.object({ partyId: z.string().uuid().optional() }) },
    responses: { 200: jsonOk("Pending supplier credits", PendingSupplierCreditListResponseSchema), ...common },
  })
  router.use(honoPath(pending.path), requireAuth)
  router.openapi(pending, async (c) => {
    const { orgId } = c.req.valid("param")
    return run(c, 200, await service.pending(c.get("user").id, orgId, c.req.valid("query")))
  })

  const post = createRoute({
    ...base("post:supplier-credit-note", "post", "/organizations/{orgId}/supplier-credit-notes/{id}/post", "postSupplierCreditNote", "Post a draft supplier credit note"),
    request: { params: ids },
    responses: { 200: jsonOk("Credit note posted", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(post.path), requireAuth)
  router.openapi(post, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.post(c.get("user").id, orgId, id))
  })

  const apply = createRoute({
    ...base("post:supplier-credit-note", "post", "/organizations/{orgId}/supplier-credit-notes/{id}/apply", "applySupplierCreditNote", "Apply unapplied supplier credit to another open bill of the same supplier"),
    request: { params: ids, body: { content: { "application/json": { schema: ApplySupplierCreditNoteSchema } } } },
    responses: { 200: jsonOk("Supplier credit applied", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(apply.path), requireAuth)
  router.openapi(apply, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.apply(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const refund = createRoute({
    ...base("post:supplier-credit-note", "post", "/organizations/{orgId}/supplier-credit-notes/{id}/refund", "refundSupplierCreditNote", "Record the supplier paying back unapplied credit"),
    request: { params: ids, body: { content: { "application/json": { schema: RefundSupplierCreditNoteSchema } } } },
    responses: { 200: jsonOk("Supplier credit refunded", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(refund.path), requireAuth)
  router.openapi(refund, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.refund(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const reverse = createRoute({
    ...base("reverse:supplier-credit-note", "post", "/organizations/{orgId}/supplier-credit-notes/{id}/reverse", "reverseSupplierCreditNote", "Reverse a posted supplier credit note"),
    request: { params: ids, body: { content: { "application/json": { schema: ReverseSupplierCreditNoteSchema } } } },
    responses: { 200: jsonOk("Credit note reversed", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(reverse.path), requireAuth)
  router.openapi(reverse, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.reverse(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const get = createRoute({
    ...base("read:supplier-credit-note", "get", "/organizations/{orgId}/supplier-credit-notes/{id}", "getSupplierCreditNote", "Get a supplier credit note"),
    request: { params: ids },
    responses: { 200: jsonOk("Credit note retrieved", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.get(c.get("user").id, orgId, id))
  })

  const update = createRoute({
    ...base("update:supplier-credit-note", "patch", "/organizations/{orgId}/supplier-credit-notes/{id}", "updateSupplierCreditNote", "Update a draft supplier credit note"),
    request: { params: ids, body: { content: { "application/json": { schema: UpdateSupplierCreditNoteSchema } } } },
    responses: { 200: jsonOk("Credit note updated", SupplierCreditNoteDtoSchema), ...common },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.update(c.get("user").id, orgId, id, c.req.valid("json")))
  })

  const del = createRoute({
    ...base("delete:supplier-credit-note", "delete", "/organizations/{orgId}/supplier-credit-notes/{id}", "deleteSupplierCreditNote", "Delete a draft supplier credit note"),
    request: { params: ids },
    responses: { 200: jsonOk("Credit note deleted", z.object({ id: z.string().uuid() })), ...common },
  })
  router.use(honoPath(del.path), requireAuth)
  router.openapi(del, async (c) => {
    const { orgId, id } = c.req.valid("param")
    return run(c, 200, await service.delete(c.get("user").id, orgId, id))
  })

  return router
}

export const supplierCreditNoteRoutes = createSupplierCreditNoteRoutes({ service: supplierCreditNoteService, requireAuth: defaultRequireAuth })
export default supplierCreditNoteRoutes
