import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { roleErrorsHttpMap as errors } from "../role.errors.js"
import { requirePermission as defaultRequirePermission } from "../role.middleware.js"
import { honoPath, jsonError, jsonOk } from "./_shared.js"
import { CreateRoleSchema, RoleDtoSchema, RoleErrorCode as Code } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_FEATURE_NOT_AVAILABLE: errors.ROLE_FEATURE_NOT_AVAILABLE,
  ROLE_INVALID_PERMISSION: errors.ROLE_INVALID_PERMISSION,
  ROLE_NAME_TAKEN: errors.ROLE_NAME_TAKEN,
  // #2155: the escalation guard (#2148) refuses here, and an unmapped code falls through to a 500 whose body
  // names a domain code - a refusal the caller cannot read as a refusal.
  ROLE_ESCALATION_NOT_ALLOWED: errors.ROLE_ESCALATION_NOT_ALLOWED,
  // Declared on the 403 and answered by the permission middleware on the ordinary path, but `mintViolation`
  // returns it too (role.service.ts:222) when the actor resolves to no membership. Documented is not mapped.
  ROLE_PERMISSION_DENIED: errors.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<Code, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const createRoleRoute = ({
  service,
  requireAuth,
  requirePermission = defaultRequirePermission,
}: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/roles",
    operationId: "createRole",
    tags: ["role"],
    summary: "Create a custom role from catalog permissions",
    middleware: [requireAuth, requirePermission("create:role")] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateRoleSchema } } },
    },
    responses: {
      201: jsonOk("Role created", RoleDtoSchema),
      403: jsonError("Forbidden", [
        Code.ROLE_PERMISSION_DENIED,
        Code.ROLE_FEATURE_NOT_AVAILABLE,
        Code.ROLE_ESCALATION_NOT_ALLOWED,
      ]),
      409: jsonError("Name taken", [Code.ROLE_NAME_TAKEN]),
      422: jsonError("Invalid permission", [Code.ROLE_INVALID_PERMISSION]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")

    const result = await service.create(user.id, orgId, body)
    return handleResult({
      c,
      result,
      successStatus: 201,
      errorMap,
      errorTrans,
      moduleName: "role",
    })
  })

  return router
}

export default createRoleRoute
