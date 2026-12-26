import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  PlatformTaxCodeListSchema,
  PlatformTaxErrorCode as Code,
  PlatformTaxRateListSchema,
} from "@avuny/contracts/platform-admin"
import {
  createRequirePlatformAuth,
  createRequirePlatformPermission,
} from "../../platform-auth/platform-auth.middleware.js"
import {
  honoPath,
  jsonError,
  jsonOk,
  type PlatformAuthRouteDeps,
} from "../../platform-auth/hono-routes/_shared.js"
import { db as defaultDb } from "../../../db.js"
import { platformTaxErrorsHttpMap } from "../platform-tax.errors.js"
import { listTaxCodes, listTaxRates } from "../platform-tax.service.js"

const errorMap = { ...platformTaxErrorsHttpMap }
const codes = Object.values(Code) as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED, ...codes]),
  ...globalErrorResponses,
}

const orgParam = z.object({ orgId: z.string().uuid() })
const codeParam = z.object({
  orgId: z.string().uuid(),
  codeId: z.string().uuid(),
})

/** Back-office tax view, read only (#1266 S1). No write route exists in this module. */
export const createPlatformTaxRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const need = [
    requireAuth,
    createRequirePlatformPermission(db, "read:platform-tax"),
  ] as [typeof requireAuth, ReturnType<typeof createRequirePlatformPermission>]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-tax",
  }

  const listCodes = createRoute({
    method: "get",
    path: "/platform-tax/organizations/{orgId}/codes",
    operationId: "platformListTaxCodes",
    tags: ["platform-tax"],
    summary: "Tax codes of one organisation with their rate counts",
    middleware: need,
    request: { params: orgParam },
    responses: {
      ...base,
      200: jsonOk("Tax codes", PlatformTaxCodeListSchema),
    },
  })
  router.use(honoPath(listCodes.path), requireAuth)
  router.openapi(listCodes, async (c) =>
    handleResult({
      c,
      result: await listTaxCodes(db, c.req.valid("param").orgId),
      ...opts,
    })
  )

  const listRates = createRoute({
    method: "get",
    path: "/platform-tax/organizations/{orgId}/codes/{codeId}/rates",
    operationId: "platformListTaxRates",
    tags: ["platform-tax"],
    summary: "The rate history of one tax code, oldest first",
    middleware: need,
    request: { params: codeParam },
    responses: {
      ...base,
      200: jsonOk("Tax rates", PlatformTaxRateListSchema),
    },
  })
  router.use(honoPath(listRates.path), requireAuth)
  router.openapi(listRates, async (c) => {
    const { orgId, codeId } = c.req.valid("param")
    return handleResult({
      c,
      result: await listTaxRates(db, orgId, codeId),
      ...opts,
    })
  })

  return router
}

export const platformTaxRoutes = createPlatformTaxRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
