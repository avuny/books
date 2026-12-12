import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreateOperationalBranchSchema,
  OperationalBranchDtoSchema,
  OperationalBranchErrorCode as Code,
  RoleErrorCode,
} from "@avuny/contracts"
import { trans } from "../../../intl/i18next.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { operationalBranchErrorsHttpMap as errors } from "../operational-branch.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  OPERATIONAL_BRANCH_CODE_TAKEN: errors.OPERATIONAL_BRANCH_CODE_TAKEN,
  OPERATIONAL_BRANCH_CODE_RESERVED: errors.OPERATIONAL_BRANCH_CODE_RESERVED,
  OPERATIONAL_BRANCH_DEFAULT_TAKEN: errors.OPERATIONAL_BRANCH_DEFAULT_TAKEN,
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
} as const

const errorMap = rawErrorMap as Record<Code | RoleErrorCode, (typeof rawErrorMap)[keyof typeof rawErrorMap]>

export const createOperationalBranchRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/operational-branches",
    operationId: "createOperationalBranch",
    tags: ["operational-branch"],
    summary: "Create an operational branch",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid() }),
      body: { content: { "application/json": { schema: CreateOperationalBranchSchema } } },
    },
    responses: {
      201: jsonOk("Branch created", OperationalBranchDtoSchema),
      403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
      409: jsonError("Conflict", [Code.OPERATIONAL_BRANCH_CODE_TAKEN, Code.OPERATIONAL_BRANCH_DEFAULT_TAKEN]),
      422: jsonError("Unprocessable", [Code.OPERATIONAL_BRANCH_CODE_RESERVED]),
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

    return handleResult({ c, result, successStatus: 201, errorMap, errorTrans, moduleName: "operational-branch" })
  })

  return router
}

export default createOperationalBranchRoute
