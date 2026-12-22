import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  OrganizationModuleBlockedResponseSchema,
  OrganizationModuleErrorCode as Code,
  OrganizationModuleListResponseSchema,
  RoleErrorCode,
  SetOrganizationModuleBodySchema,
} from "@avuny/contracts"
import {
  listOrganizationModules,
  organizationPlanEnded,
  setOrganizationModuleSwitch,
  type ModuleFactsProvider,
} from "@avuny/entitlements"
import { requireAuth } from "../../auth/index.js"
import { requirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { db } from "../../../db.js"
import { moduleFactsProvider } from "../module-facts.js"
import { moduleRefusalBody } from "../module-refusal.js"

const listRoute = createRoute({
  method: "get",
  path: "/organizations/{orgId}/modules",
  operationId: "listOrganizationModules",
  tags: ["organization-module"],
  summary:
    "Every product module with its resolved state, whether the plan entitles it and the owner's switch",
  middleware: [requireAuth, requirePermission("read:organization")] as const,
  request: { params: z.object({ orgId: z.string().uuid() }) },
  responses: {
    200: jsonOk("Module states", OrganizationModuleListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    ...globalErrorResponses,
  },
})

const setRoute = createRoute({
  method: "put",
  path: "/organizations/{orgId}/modules/{key}",
  operationId: "setOrganizationModule",
  tags: ["organization-module"],
  summary:
    "Switch a module on or off. A refused switch returns its reason as data",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: {
    params: z.object({
      orgId: z.string().uuid(),
      key: z.string().regex(/^(module\.)?[a-z0-9_]+$/),
    }),
    body: {
      content: {
        "application/json": { schema: SetOrganizationModuleBodySchema },
      },
      required: true,
    },
  },
  responses: {
    200: jsonOk("Module switched", OrganizationModuleListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    409: {
      description:
        "Not switchable, not in the plan, or blocked by a dependency (named in the body)",
      content: {
        "application/json": {
          schema: OrganizationModuleBlockedResponseSchema,
        },
      },
    },
    ...globalErrorResponses,
  },
})

const listModules = async (orgId: string) => ({
  planEnded: await organizationPlanEnded(db, orgId),
  modules: (await listOrganizationModules(db, orgId)).map((m) => ({
    key: m.key,
    state: m.state,
    entitled: m.entitled,
    switchedOn: m.switchedOn,
    switchable: m.switchable,
    dependsOn: [...m.dependsOn],
  })),
})

export const createOrganizationModuleRoutes = (
  provider: ModuleFactsProvider = moduleFactsProvider
) => {
  const router = createOpenAPIRouter()
  router.use(honoPath(listRoute.path), requireAuth)
  router.use(honoPath(setRoute.path), requireAuth)

  router.openapi(listRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    return c.json(
      { success: true as const, data: await listModules(orgId) },
      200
    )
  })

  router.openapi(setRoute, async (c) => {
    const user = c.get("user")
    const { orgId, key } = c.req.valid("param")
    const { enabled } = c.req.valid("json")
    const result = await db.transaction((tx) =>
      setOrganizationModuleSwitch(tx, provider, {
        orgId,
        moduleKey: key,
        enabled,
        actorId: user.id,
      })
    )
    if (!result.ok) {
      return c.json(moduleRefusalBody(result), 409)
    }
    return c.json(
      { success: true as const, data: await listModules(orgId) },
      200
    )
  })

  return router
}

export const organizationModuleRoutes = createOrganizationModuleRoutes()
