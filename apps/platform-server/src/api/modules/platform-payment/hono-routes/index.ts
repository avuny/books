import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformBankDetailsSchema,
  PlatformLegalDetailsSchema,
  PlatformBillingExportQuerySchema,
  PlatformBillingExportSchema,
  PlatformBillingMetricsSchema,
  PlatformInvoiceListQuerySchema,
  PlatformInvoiceListSchema,
  PlatformInvoiceParamsSchema,
  PlatformInvoiceSchema,
  PlatformVoidInvoiceSchema,
  PlatformConfirmPaymentSchema,
  PlatformPaymentErrorCode as Code,
  PlatformPaymentListQuerySchema,
  PlatformPaymentListSchema,
  PlatformPaymentParamsSchema,
  PlatformPaymentSchema,
  PlatformProviderEventListQuerySchema,
  PlatformProviderEventListSchema,
  PlatformProviderEventParamsSchema,
  PlatformProviderEventSchema,
  PlatformRejectPaymentSchema,
  PlatformRefundPaymentSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
} from "@avuny/contracts/platform-admin"
import {
  platformPaymentErrorsHttpMap,
  platformManagementErrorsHttpMap,
} from "../../platform-admin/platform-management.errors.js"
import {
  BankTransferDetailsSchema,
  LegalDetailsSchema,
} from "@avuny/contracts/entitlement"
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
  confirmPlatformPayment,
  getBankDetails,
  getLegalDetails,
  setLegalDetails,
  setBankDetails,
  listPlatformInvoices,
  listPlatformPayments,
  voidPlatformInvoice,
  listProviderEvents,
  rejectPlatformPayment,
  refundPlatformPayment,
  replayPlatformProviderEvent,
} from "../platform-payment.service.js"
import { billingMetrics, exportBilling } from "../platform-payment.report.js"

const errorMap = {
  ...platformManagementErrorsHttpMap,
  ...platformPaymentErrorsHttpMap,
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

/** Payment review: list, confirm, reject (A5-02). Each decision is audited. */
export const createPlatformPaymentRoutes = ({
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
    moduleName: "platform-payment",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-payments",
    operationId: "platformListPayments",
    tags: ["platform-payment"],
    summary: "Payments, newest first",
    middleware: need("read:platform-payment"),
    request: { query: PlatformPaymentListQuerySchema },
    responses: {
      ...base,
      200: jsonOk("Payments", PlatformPaymentListSchema),
    },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({
      c,
      result: await listPlatformPayments(db, c.req.valid("query")),
      ...opts,
    })
  )

  const confirm = createRoute({
    method: "post",
    path: "/platform-payments/{paymentId}/confirm",
    operationId: "platformConfirmPayment",
    tags: ["platform-payment"],
    summary: "Confirm a manual transfer and activate the subscription",
    middleware: need("confirm_manual:platform-payment"),
    request: {
      params: PlatformPaymentParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformConfirmPaymentSchema },
        },
      },
    },
    responses: { ...base, 200: jsonOk("Payment", PlatformPaymentSchema) },
  })
  router.use(honoPath(confirm.path), requireAuth)
  router.openapi(confirm, async (c) =>
    handleResult({
      c,
      result: await confirmPlatformPayment(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").paymentId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const reject = createRoute({
    method: "post",
    path: "/platform-payments/{paymentId}/reject",
    operationId: "platformRejectPayment",
    tags: ["platform-payment"],
    summary: "Reject a manual transfer with a reason",
    middleware: need("confirm_manual:platform-payment"),
    request: {
      params: PlatformPaymentParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformRejectPaymentSchema },
        },
      },
    },
    responses: { ...base, 200: jsonOk("Payment", PlatformPaymentSchema) },
  })
  router.use(honoPath(reject.path), requireAuth)
  router.openapi(reject, async (c) =>
    handleResult({
      c,
      result: await rejectPlatformPayment(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").paymentId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const refund = createRoute({
    method: "post",
    path: "/platform-payments/{paymentId}/refund",
    operationId: "platformRefundPayment",
    tags: ["platform-payment"],
    summary: "Record a refund (ledger only) with a reason and idempotency key",
    middleware: need("refund:platform-payment"),
    request: {
      params: PlatformPaymentParamsSchema,
      body: {
        content: {
          "application/json": { schema: PlatformRefundPaymentSchema },
        },
      },
    },
    responses: { ...base, 200: jsonOk("Payment", PlatformPaymentSchema) },
  })
  router.use(honoPath(refund.path), requireAuth)
  router.openapi(refund, async (c) =>
    handleResult({
      c,
      result: await refundPlatformPayment(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").paymentId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const exportRoute = createRoute({
    method: "get",
    path: "/platform-billing-export",
    operationId: "platformExportBilling",
    tags: ["platform-payment"],
    summary: "CSV text of payments or invoices, newest first",
    middleware: need("read:platform-payment"),
    request: { query: PlatformBillingExportQuerySchema },
    responses: { ...base, 200: jsonOk("CSV", PlatformBillingExportSchema) },
  })
  router.use(honoPath(exportRoute.path), requireAuth)
  router.openapi(exportRoute, async (c) =>
    handleResult({
      c,
      result: await exportBilling(db, c.req.valid("query")),
      ...opts,
    })
  )

  const metricsRoute = createRoute({
    method: "get",
    path: "/platform-billing-metrics",
    operationId: "platformBillingMetrics",
    tags: ["platform-payment"],
    summary: "Money and subscription counts, per currency",
    middleware: need("read:platform-payment"),
    responses: {
      ...base,
      200: jsonOk("Metrics", PlatformBillingMetricsSchema),
    },
  })
  router.use(honoPath(metricsRoute.path), requireAuth)
  router.openapi(metricsRoute, async (c) =>
    handleResult({ c, result: await billingMetrics(db), ...opts })
  )

  const listInv = createRoute({
    method: "get",
    path: "/platform-invoices",
    operationId: "platformListInvoices",
    tags: ["platform-payment"],
    summary: "Invoices across organizations, newest first",
    middleware: need("read:platform-payment"),
    request: { query: PlatformInvoiceListQuerySchema },
    responses: { ...base, 200: jsonOk("Invoices", PlatformInvoiceListSchema) },
  })
  router.use(honoPath(listInv.path), requireAuth)
  router.openapi(listInv, async (c) =>
    handleResult({
      c,
      result: await listPlatformInvoices(db, c.req.valid("query")),
      ...opts,
    })
  )

  const voidInv = createRoute({
    method: "post",
    path: "/platform-invoices/{invoiceId}/void",
    operationId: "platformVoidInvoice",
    tags: ["platform-payment"],
    summary: "Void an open invoice that has no money against it",
    middleware: need("void_invoice:platform-payment"),
    request: {
      params: PlatformInvoiceParamsSchema,
      body: {
        content: { "application/json": { schema: PlatformVoidInvoiceSchema } },
      },
    },
    responses: { ...base, 200: jsonOk("Invoice", PlatformInvoiceSchema) },
  })
  router.use(honoPath(voidInv.path), requireAuth)
  router.openapi(voidInv, async (c) =>
    handleResult({
      c,
      result: await voidPlatformInvoice(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").invoiceId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const events = createRoute({
    method: "get",
    path: "/platform-provider-events",
    operationId: "platformListProviderEvents",
    tags: ["platform-payment"],
    summary: "Gateway event ledger, newest first, secrets redacted",
    middleware: need("read:platform-payment-provider"),
    request: { query: PlatformProviderEventListQuerySchema },
    responses: {
      ...base,
      200: jsonOk("Events", PlatformProviderEventListSchema),
    },
  })
  router.use(honoPath(events.path), requireAuth)
  router.openapi(events, async (c) =>
    handleResult({
      c,
      result: await listProviderEvents(db, c.req.valid("query")),
      ...opts,
    })
  )

  const replay = createRoute({
    method: "post",
    path: "/platform-provider-events/{eventId}/replay",
    operationId: "platformReplayProviderEvent",
    tags: ["platform-payment"],
    summary:
      "Replay a failed or unmatched gateway event through the normal handler",
    middleware: need("replay:platform-provider-event"),
    request: { params: PlatformProviderEventParamsSchema },
    responses: { ...base, 200: jsonOk("Event", PlatformProviderEventSchema) },
  })
  router.use(honoPath(replay.path), requireAuth)
  router.openapi(replay, async (c) =>
    handleResult({
      c,
      result: await replayPlatformProviderEvent(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").eventId,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const getBank = createRoute({
    method: "get",
    path: "/platform-bank-details",
    operationId: "platformGetBankDetails",
    tags: ["platform-payment"],
    summary: "Bank details buyers see for transfers",
    middleware: need("read:platform-payment-provider"),
    responses: {
      ...base,
      200: jsonOk("Bank details", PlatformBankDetailsSchema),
    },
  })
  router.use(honoPath(getBank.path), requireAuth)
  router.openapi(getBank, async (c) =>
    handleResult({ c, result: await getBankDetails(db), ...opts })
  )

  const putBank = createRoute({
    method: "put",
    path: "/platform-bank-details",
    operationId: "platformSetBankDetails",
    tags: ["platform-payment"],
    summary: "Set the bank details buyers see",
    middleware: need("update:platform-payment-provider"),
    request: {
      body: {
        content: { "application/json": { schema: BankTransferDetailsSchema } },
      },
    },
    responses: {
      ...base,
      200: jsonOk("Bank details", PlatformBankDetailsSchema),
    },
  })
  router.use(honoPath(putBank.path), requireAuth)
  router.openapi(putBank, async (c) =>
    handleResult({
      c,
      result: await setBankDetails(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const getLegal = createRoute({
    method: "get",
    path: "/platform-legal-details",
    operationId: "platformGetLegalDetails",
    tags: ["platform-payment"],
    summary: "Legal details printed on buyer receipts",
    middleware: need("read:platform-payment-provider"),
    responses: {
      ...base,
      200: jsonOk("Legal details", PlatformLegalDetailsSchema),
    },
  })
  router.use(honoPath(getLegal.path), requireAuth)
  router.openapi(getLegal, async (c) =>
    handleResult({ c, result: await getLegalDetails(db), ...opts })
  )

  const putLegal = createRoute({
    method: "put",
    path: "/platform-legal-details",
    operationId: "platformSetLegalDetails",
    tags: ["platform-payment"],
    summary: "Set the legal details printed on buyer receipts",
    middleware: need("update:platform-payment-provider"),
    request: {
      body: {
        content: { "application/json": { schema: LegalDetailsSchema } },
      },
    },
    responses: {
      ...base,
      200: jsonOk("Legal details", PlatformLegalDetailsSchema),
    },
  })
  router.use(honoPath(putLegal.path), requireAuth)
  router.openapi(putLegal, async (c) =>
    handleResult({
      c,
      result: await setLegalDetails(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const platformPaymentRoutes = createPlatformPaymentRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
