import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, getRequestLocale, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreateTaxRuleSchema,
  TaxErrorCode as Code,
  TaxDirectionSchema,
  TaxRuleCoverageSchema,
  TaxRuleDtoSchema,
  TaxRuleListResponseSchema,
  RoleErrorCode,
  UpdateTaxRuleSchema,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { requirePermission as defaultRequirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { pickTaxErrors } from "../tax.error-map.js"
import { toTaxRuleDto } from "../tax.mapper.js"
import { TAX_PERMISSIONS as P } from "../tax.permissions.js"
import type { RouteDeps } from "./module-routes.types.js"

const orgParam = z.object({ orgId: z.string().uuid() })
const idParam = z.object({ orgId: z.string().uuid(), ruleId: z.string().uuid() })

export const taxRuleRoutes = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const listRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/rules",
    operationId: "listTaxRules",
    tags: ["tax"],
    summary: "List tax rules by priority",
    middleware: [requireAuth, requirePermission(P.RULE_LIST)] as const,
    request: { params: orgParam },
    responses: {
      200: jsonOk("Tax rules retrieved", TaxRuleListResponseSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(listRoute.path), requireAuth)
  router.openapi(listRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const { orgId } = c.req.valid("param")
    const rows = await service.listRules(orgId)
    return handleResult({
      c,
      result: { success: true, data: { items: rows.map(toTaxRuleDto) } },
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const coverageRoute = createRoute({
    method: "get",
    path: "/organizations/{orgId}/tax/rules/coverage",
    operationId: "getTaxRuleCoverage",
    tags: ["tax"],
    summary: "Whether any rule can match a line for a direction, and why not (#1816)",
    middleware: [requireAuth, requirePermission(P.RULE_LIST)] as const,
    request: {
      params: orgParam,
      query: z.object({
        direction: TaxDirectionSchema,
        // The date the classifier would use. Defaults to today on the server; a screen asks about today.
        taxDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }),
    },
    responses: {
      200: jsonOk("Rule coverage computed", TaxRuleCoverageSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(coverageRoute.path), requireAuth)
  router.openapi(coverageRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const { direction, taxDate } = c.req.valid("query")
    const on = taxDate ?? new Date().toISOString().slice(0, 10)
    const result = await service.ruleCoverage(user.id, orgId, direction, on)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap: pickTaxErrors(),
      errorTrans,
      moduleName: "tax",
    })
  })

  const createRoute_ = createRoute({
    method: "post",
    path: "/organizations/{orgId}/tax/rules",
    operationId: "createTaxRule",
    tags: ["tax"],
    summary: "Create a tax rule (exactly one result code or group)",
    middleware: [requireAuth, requirePermission(P.RULE_CREATE)] as const,
    request: {
      params: orgParam,
      body: { content: { "application/json": { schema: CreateTaxRuleSchema } } },
    },
    responses: {
      201: jsonOk("Tax rule created", TaxRuleDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_CODE_NOT_FOUND, Code.TAX_GROUP_NOT_FOUND, Code.TAX_CLASS_NOT_FOUND]),
      422: jsonError("Invalid rule", [Code.TAX_RULE_INVALID, Code.TAX_REGION_NOT_USABLE]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(createRoute_.path), requireAuth)
  router.openapi(createRoute_, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.createRule(user.id, orgId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxRuleDto(result.data) } : result,
      successStatus: 201,
      errorMap: pickTaxErrors("TAX_CODE_NOT_FOUND", "TAX_GROUP_NOT_FOUND", "TAX_CLASS_NOT_FOUND", "TAX_RULE_INVALID", "TAX_REGION_NOT_USABLE"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const updateRoute = createRoute({
    method: "patch",
    path: "/organizations/{orgId}/tax/rules/{ruleId}",
    operationId: "updateTaxRule",
    tags: ["tax"],
    summary: "Update a tax rule",
    middleware: [requireAuth, requirePermission(P.RULE_UPDATE)] as const,
    request: {
      params: idParam,
      body: { content: { "application/json": { schema: UpdateTaxRuleSchema } } },
    },
    responses: {
      200: jsonOk("Tax rule updated", TaxRuleDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [
        Code.TAX_RULE_NOT_FOUND,
        Code.TAX_CODE_NOT_FOUND,
        Code.TAX_GROUP_NOT_FOUND,
        Code.TAX_CLASS_NOT_FOUND,
      ]),
      422: jsonError("Invalid rule", [Code.TAX_RULE_INVALID, Code.TAX_REGION_NOT_USABLE]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(updateRoute.path), requireAuth)
  router.openapi(updateRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, ruleId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.updateRule(user.id, orgId, ruleId, body)
    return handleResult({
      c,
      result: result.success ? { success: true, data: toTaxRuleDto(result.data) } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_RULE_NOT_FOUND", "TAX_CODE_NOT_FOUND", "TAX_GROUP_NOT_FOUND", "TAX_CLASS_NOT_FOUND", "TAX_RULE_INVALID", "TAX_REGION_NOT_USABLE"),
      errorTrans,
      moduleName: "tax",
    })
  })

  const deleteRoute = createRoute({
    method: "delete",
    path: "/organizations/{orgId}/tax/rules/{ruleId}",
    operationId: "deleteTaxRule",
    tags: ["tax"],
    summary: "Delete a tax rule",
    middleware: [requireAuth, requirePermission(P.RULE_DELETE)] as const,
    request: { params: idParam },
    responses: {
      200: jsonOk("Tax rule deleted", z.object({ deleted: z.boolean() })),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      404: jsonError("Not found", [Code.TAX_RULE_NOT_FOUND]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(deleteRoute.path), requireAuth)
  router.openapi(deleteRoute, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, ruleId } = c.req.valid("param")
    const result = await service.deleteRule(user.id, orgId, ruleId)
    return handleResult({
      c,
      result: result.success ? { success: true, data: { deleted: true } } : result,
      successStatus: 200,
      errorMap: pickTaxErrors("TAX_RULE_NOT_FOUND"),
      errorTrans,
      moduleName: "tax",
    })
  })

  return router
}
