import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  RoleErrorCode,
  ReturnsWithoutCreditNoteQuerySchema,
  ReturnsWithoutCreditNoteReportSchema,
  TaxLinesReportSchema,
  TaxReconciliationReportSchema,
  TaxReportLinesQuerySchema,
  TaxReportPeriodQuerySchema,
  VatSummaryReportSchema,
  WithholdingReportSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors } from "../tax.error-map.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })

/** Tax reports (T7): VAT summary, withholding, tax lines and the journal reconciliation. Read only. */
export const taxReportRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const vatSummaryRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/reports/vat-summary",
    operationId: "getTaxVatSummaryReport",
    tags: ["tax"],
    summary: "VAT summary of posted documents by side and code",
    middleware: [requireAuth, requirePermission(P.REPORT_READ)] as const,
    request: { params: orgParam, query: TaxReportPeriodQuerySchema },
    responses: {
      200: jsonOk("VAT summary of posted documents by side and code", VatSummaryReportSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(vatSummaryRoute.path), requireAuth)
  router.openapi(vatSummaryRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const q = c.req.valid("query")
    return handleResult({
      c,
      result: await service.vatSummaryReport(user.id, orgId, q.from, q.to),
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const withholdingRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/reports/withholding",
    operationId: "getTaxWithholdingReport",
    tags: ["tax"],
    summary: "Withholding from us and by us, by code",
    middleware: [requireAuth, requirePermission(P.REPORT_READ)] as const,
    request: { params: orgParam, query: TaxReportPeriodQuerySchema },
    responses: {
      200: jsonOk("Withholding from us and by us, by code", WithholdingReportSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(withholdingRoute.path), requireAuth)
  router.openapi(withholdingRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const q = c.req.valid("query")
    return handleResult({
      c,
      result: await service.withholdingReport(user.id, orgId, q.from, q.to),
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const taxLinesRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/reports/tax-lines",
    operationId: "getTaxLinesReport",
    tags: ["tax"],
    summary: "Tax line snapshots of posted documents",
    middleware: [requireAuth, requirePermission(P.REPORT_READ)] as const,
    request: { params: orgParam, query: TaxReportLinesQuerySchema },
    responses: {
      200: jsonOk("Tax line snapshots of posted documents", TaxLinesReportSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(taxLinesRoute.path), requireAuth)
  router.openapi(taxLinesRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const q = c.req.valid("query")
    return handleResult({
      c,
      result: await service.taxLinesReport(user.id, orgId, q.from, q.to, q.limit),
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const reconciliationRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/reports/reconciliation",
    operationId: "getTaxReconciliationReport",
    tags: ["tax"],
    summary: "Tax lines against the journal, per tax key",
    middleware: [requireAuth, requirePermission(P.REPORT_READ)] as const,
    request: { params: orgParam, query: TaxReportPeriodQuerySchema },
    responses: {
      200: jsonOk("Tax lines against the journal, per tax key", TaxReconciliationReportSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(reconciliationRoute.path), requireAuth)
  router.openapi(reconciliationRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const q = c.req.valid("query")
    return handleResult({
      c,
      result: await service.reconciliationReport(user.id, orgId, q.from, q.to),
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const returnsWithoutCreditNoteRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/reports/returns-without-credit-note",
    operationId: "getReturnsWithoutCreditNoteReport",
    tags: ["tax"],
    summary: "Posted sales returns with no posted credit note (#2164)",
    middleware: [requireAuth, requirePermission(P.REPORT_READ)] as const,
    request: { params: orgParam, query: ReturnsWithoutCreditNoteQuerySchema },
    responses: {
      200: jsonOk("Posted sales returns with no posted credit note", ReturnsWithoutCreditNoteReportSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(returnsWithoutCreditNoteRoute.path), requireAuth)
  router.openapi(returnsWithoutCreditNoteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const q = c.req.valid("query")
    return handleResult({
      c,
      result: await service.returnsWithoutCreditNoteReport(user.id, orgId, q.from, q.to, q.limit),
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
