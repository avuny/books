import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  TaxCalculatePreviewSchema,
  TaxCalculateResponseSchema,
  TaxErrorCode as Code,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors } from "../tax.error-map.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const CALC_ERRORS = [
  Code.TAX_GROUP_NOT_FOUND,
  Code.TAX_GROUP_INVALID,
  Code.TAX_CODE_NOT_FOUND,
  Code.TAX_CODE_INACTIVE,
  Code.TAX_RATE_NOT_EFFECTIVE,
  Code.TAX_DIRECTION_MISMATCH,
  Code.TAX_CALC_NO_LINES,
  Code.TAX_CALC_TOO_MANY_LINES,
  Code.TAX_CALC_NO_COMPONENTS,
  Code.TAX_CALC_TOO_MANY_COMPONENTS,
  Code.TAX_CALC_INVALID_RATE,
  Code.TAX_CALC_MIXED_BEHAVIOR,
  Code.TAX_CALC_INVALID_BASE,
  Code.TAX_CALC_AMOUNT_OUT_OF_BOUNDS,
  Code.TAX_CALC_INVALID_BRACKETS,
  Code.TAX_CALC_INVALID_PERIOD_SCALE,
] as const

export const taxCalculateRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const previewRoute = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/calculate",
    operationId: "previewTaxCalculation",
    tags: ["tax"],
    summary: "Preview a document tax calculation (no write, SPEC: needs read:tax_code)",
    middleware: [requireAuth, requirePermission(P.CODE_READ)] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: TaxCalculatePreviewSchema } } },
    },
    responses: {
      200: jsonOk("Tax calculation preview", TaxCalculateResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND, Code.TAX_GROUP_NOT_FOUND]),
      422: jsonError("Calculation failed", CALC_ERRORS),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(previewRoute.path), requireAuth)
  router.openapi(previewRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.calculate(orgId, {
      taxDate: body.taxDate,
      direction: body.direction,
      roundingMode: body.roundingMode,
      lines: body.lines.map((l) => ({
        lineId: l.lineId,
        amountMinor: BigInt(l.amountMinor),
        ...(l.taxCodeId ? { taxCodeId: l.taxCodeId } : {}),
        ...(l.taxGroupId ? { taxGroupId: l.taxGroupId } : {}),
      })),
    })
    return handleResult({
      c,
      result: result.success
        ? {
            success: true,
            data: {
              roundingMode: result.data.roundingMode,
              lines: result.data.output.lines.map((l) => ({
                lineId: l.lineId,
                netMinor: l.netMinor.toString(),
                taxMinor: l.taxMinor.toString(),
                grossMinor: l.grossMinor.toString(),
                withheldMinor: l.withheldMinor.toString(),
                components: l.components.map((comp) => ({
                  taxCodeId: comp.taxCodeId,
                  behavior: comp.behavior,
                  rateBps: comp.rateBps,
                  baseMinor: comp.baseMinor.toString(),
                  taxMinor: comp.taxMinor.toString(),
                })),
              })),
              totals: {
                netMinor: result.data.output.totals.netMinor.toString(),
                taxMinor: result.data.output.totals.taxMinor.toString(),
                grossMinor: result.data.output.totals.grossMinor.toString(),
                withheldMinor: result.data.output.totals.withheldMinor.toString(),
                netDueMinor: result.data.output.totals.netDueMinor.toString(),
              },
              byCode: result.data.output.byCode.map((t) => ({
                taxCodeId: t.taxCodeId,
                behavior: t.behavior,
                baseMinor: t.baseMinor.toString(),
                taxMinor: t.taxMinor.toString(),
              })),
            },
          }
        : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_GROUP_NOT_FOUND", "TAX_GROUP_INVALID", "TAX_CODE_NOT_FOUND", "TAX_CODE_INACTIVE", "TAX_RATE_NOT_EFFECTIVE", "TAX_DIRECTION_MISMATCH", "TAX_CALC_NO_LINES", "TAX_CALC_TOO_MANY_LINES", "TAX_CALC_NO_COMPONENTS", "TAX_CALC_TOO_MANY_COMPONENTS", "TAX_CALC_INVALID_RATE", "TAX_CALC_MIXED_BEHAVIOR", "TAX_CALC_INVALID_BASE", "TAX_CALC_AMOUNT_OUT_OF_BOUNDS", "TAX_CALC_INVALID_BRACKETS", "TAX_CALC_INVALID_PERIOD_SCALE"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
