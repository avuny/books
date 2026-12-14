import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  BillingErrorCode as Code,
  BillingInvoiceParamsSchema,
  BillingInvoiceSchema,
  BillingOrgParamsSchema,
  BillingReceiptSchema,
  BillingOverviewSchema,
  BillingPlanListSchema,
  GatewayCheckoutBodySchema,
  GatewayCheckoutResultSchema,
  SubmitTransferBodySchema,
  TransferCheckoutBodySchema,
  TransferCheckoutResultSchema,
} from "@avuny/contracts/entitlement"
import { RoleErrorCode } from "@avuny/contracts"
import { requireAuth } from "../../auth/index.js"
import { requirePermission } from "../../role/role.middleware.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { db } from "../../../db.js"
import { config } from "../../../config.js"
import {
  changeCancellation,
  getBillingOverview,
  getBillingReceipt,
  listBuyerPlans,
  startGatewayCheckout,
  startTransferCheckout,
  submitTransfer,
} from "../billing.service.js"

const errorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  [Code.PLAN_NOT_FOUND]: { statusCode: 404, responseMessage: "Plan not found" },
  [Code.INVOICE_NOT_FOUND]: {
    statusCode: 404,
    responseMessage: "Invoice not found",
  },
  [Code.PRICE_NOT_FOUND]: {
    statusCode: 422,
    responseMessage: "This plan has no price in that currency and interval",
  },
  [Code.PLAN_NOT_PURCHASABLE]: {
    statusCode: 422,
    responseMessage: "This plan cannot be bought online",
  },
  [Code.INVOICE_NOT_OPEN]: {
    statusCode: 409,
    responseMessage: "The invoice is not open",
  },
  [Code.GATEWAY_UNAVAILABLE]: {
    statusCode: 422,
    responseMessage: "That payment method is not available",
  },
  [Code.TRANSFER_ALREADY_SUBMITTED]: {
    statusCode: 409,
    responseMessage: "A transfer is already waiting for review on this invoice",
  },
  [Code.NO_LIVE_SUBSCRIPTION]: {
    statusCode: 404,
    responseMessage: "There is no active subscription",
  },
  [Code.INVALID_TRANSITION]: {
    statusCode: 409,
    responseMessage:
      "That is not possible for the subscription in its current state",
  },
} as const
const codes = Object.values(Code) as [string, ...string[]]
const base = {
  403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", codes),
  ...globalErrorResponses,
}
const opts = {
  successStatus: 200 as const,
  errorMap,
  moduleName: "billing",
}

/** Buyer-side billing for manual bank transfer. Owners, or members allowed to update the organization. */
export const billingRoutes = createOpenAPIRouter()

const overview = createRoute({
  method: "get",
  path: "/organizations/{orgId}",
  operationId: "getBillingOverview",
  tags: ["billing"],
  summary: "Current plan, invoices and bank details",
  middleware: [requireAuth, requirePermission("read:organization")] as const,
  request: { params: BillingOrgParamsSchema },
  responses: {
    ...base,
    200: jsonOk("Billing overview", BillingOverviewSchema),
  },
})
billingRoutes.use(honoPath(overview.path), requireAuth)
billingRoutes.openapi(overview, async (c) => {
  c.header("Cache-Control", "private, no-store")
  return handleResult({
    c,
    result: await getBillingOverview(db, c.req.valid("param").orgId),
    ...opts,
  })
})

const receipt = createRoute({
  method: "get",
  path: "/organizations/{orgId}/invoices/{invoiceId}/receipt",
  operationId: "getBillingReceipt",
  tags: ["billing"],
  summary: "Receipt for a paid invoice",
  middleware: [requireAuth, requirePermission("read:organization")] as const,
  request: { params: BillingInvoiceParamsSchema },
  responses: {
    ...base,
    200: jsonOk("Receipt", BillingReceiptSchema),
  },
})
billingRoutes.use(honoPath(receipt.path), requireAuth)
billingRoutes.openapi(receipt, async (c) => {
  c.header("Cache-Control", "private, no-store")
  const { orgId, invoiceId } = c.req.valid("param")
  return handleResult({
    c,
    result: await getBillingReceipt(db, orgId, invoiceId),
    ...opts,
  })
})

const checkout = createRoute({
  method: "post",
  path: "/organizations/{orgId}/transfer-checkout",
  operationId: "startTransferCheckout",
  tags: ["billing"],
  summary: "Issue an invoice for a plan, to pay by bank transfer",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: {
    params: BillingOrgParamsSchema,
    body: {
      content: { "application/json": { schema: TransferCheckoutBodySchema } },
    },
  },
  responses: { ...base, 200: jsonOk("Invoice", TransferCheckoutResultSchema) },
})
billingRoutes.use(honoPath(checkout.path), requireAuth)
billingRoutes.openapi(checkout, async (c) =>
  handleResult({
    c,
    result: await startTransferCheckout(
      db,
      c.req.valid("param").orgId,
      c.req.valid("json")
    ),
    ...opts,
  })
)

const transfer = createRoute({
  method: "post",
  path: "/organizations/{orgId}/invoices/{invoiceId}/transfer",
  operationId: "submitBillingTransfer",
  tags: ["billing"],
  summary: "Tell us the transfer was sent, with its reference",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: {
    params: BillingInvoiceParamsSchema,
    body: {
      content: { "application/json": { schema: SubmitTransferBodySchema } },
    },
  },
  responses: { ...base, 200: jsonOk("Invoice", BillingInvoiceSchema) },
})
billingRoutes.use(honoPath(transfer.path), requireAuth)
billingRoutes.openapi(transfer, async (c) => {
  const { orgId, invoiceId } = c.req.valid("param")
  return handleResult({
    c,
    result: await submitTransfer(
      db,
      c.get("user").id,
      orgId,
      invoiceId,
      c.req.valid("json")
    ),
    ...opts,
  })
})

const gatewayCheckout = createRoute({
  method: "post",
  path: "/organizations/{orgId}/checkout",
  operationId: "startGatewayCheckout",
  tags: ["billing"],
  summary: "Open a hosted checkout at an enabled payment gateway",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: {
    params: BillingOrgParamsSchema,
    body: {
      content: { "application/json": { schema: GatewayCheckoutBodySchema } },
    },
  },
  responses: {
    ...base,
    200: jsonOk("Invoice and redirect", GatewayCheckoutResultSchema),
  },
})
billingRoutes.use(honoPath(gatewayCheckout.path), requireAuth)
billingRoutes.openapi(gatewayCheckout, async (c) =>
  handleResult({
    c,
    result: await startGatewayCheckout(
      db,
      c.req.valid("param").orgId,
      c.req.valid("json"),
      config.WEB_APP_URL
    ),
    ...opts,
  })
)

const planList = createRoute({
  method: "get",
  path: "/plans",
  operationId: "listBillingPlans",
  tags: ["billing"],
  summary: "Plans a buyer can pick, with prices",
  middleware: [requireAuth] as const,
  responses: { ...base, 200: jsonOk("Plans", BillingPlanListSchema) },
})
billingRoutes.use(honoPath(planList.path), requireAuth)
billingRoutes.openapi(planList, async (c) => {
  c.header("Cache-Control", "private, max-age=60")
  return handleResult({ c, result: await listBuyerPlans(db), ...opts })
})

const cancelRoute = createRoute({
  method: "post",
  path: "/organizations/{orgId}/cancel",
  operationId: "cancelBillingSubscription",
  tags: ["billing"],
  summary: "Cancel at the end of the paid period",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: { params: BillingOrgParamsSchema },
  responses: {
    ...base,
    200: jsonOk("Billing overview", BillingOverviewSchema),
  },
})
billingRoutes.use(honoPath(cancelRoute.path), requireAuth)
billingRoutes.openapi(cancelRoute, async (c) =>
  handleResult({
    c,
    result: await changeCancellation(db, c.req.valid("param").orgId, "cancel"),
    ...opts,
  })
)

const resumeRoute = createRoute({
  method: "post",
  path: "/organizations/{orgId}/resume",
  operationId: "resumeBillingSubscription",
  tags: ["billing"],
  summary: "Take back a cancellation before the period ends",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: { params: BillingOrgParamsSchema },
  responses: {
    ...base,
    200: jsonOk("Billing overview", BillingOverviewSchema),
  },
})
billingRoutes.use(honoPath(resumeRoute.path), requireAuth)
billingRoutes.openapi(resumeRoute, async (c) =>
  handleResult({
    c,
    result: await changeCancellation(db, c.req.valid("param").orgId, "resume"),
    ...opts,
  })
)
