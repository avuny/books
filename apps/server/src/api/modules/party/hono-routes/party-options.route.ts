import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import {
  createOpenAPIRouter,
  handleResult,
  getRequestLocale,
} from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { partyErrorsHttpMap as errors } from "../party.errors.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  PartyOptionListQuerySchema,
  PartyErrorCode as Code,
} from "@avuny/contracts/party"
import { RoleErrorCode, OptionListResponseSchema } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  MODULE_NOT_ENABLED: errors.MODULE_NOT_ENABLED,
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
} as const

type RouteCode = Code | RoleErrorCode | "MODULE_NOT_ENABLED"

const errorMap = rawErrorMap as unknown as Record<
  RouteCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const partyOptionsRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "get",
    path: "/organizations/{orgId}/party-options",
    operationId: "listPartyOptions",
    tags: ["party"],
    summary: "List party options for select inputs (cursor-paginated)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      query: PartyOptionListQuerySchema,
    },
    responses: {
      200: jsonOk("Party options retrieved", OptionListResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        "MODULE_NOT_ENABLED",
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const query = c.req.valid("query")
    const result = await service.listOptions(user.id, orgId, query)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "party",
    })
  })

  return router
}

export default partyOptionsRoute
