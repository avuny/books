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
  setOrganizationModuleSwitch,
} from "@avuny/entitlements"
import { requireAuth } from "../../auth/index.js"
import { requirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { db } from "../../../db.js"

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
  modules: (await listOrganizationModules(db, orgId)).map((m) => ({
    key: m.key,
    state: m.state,
    entitled: m.entitled,
    switchedOn: m.switchedOn,
    switchable: m.switchable,
    dependsOn: [...m.dependsOn],
  })),
})

const messageFor = (code: string, module: string | undefined): string => {
  switch (code) {
    case Code.MODULE_NOT_SWITCHABLE:
      return "This module is always on and cannot be switched."
    case Code.MODULE_NOT_IN_PLAN:
      return "This module is not part of the organization's plan."
    case Code.MODULE_BLOCKED_BY_DEPENDENCY:
      return `Switch ${module ?? "its dependency"} on first.`
    case Code.MODULE_HAS_ENABLED_DEPENDENT:
      return `Switch ${module ?? "the dependent module"} off first.`
    default:
      return "The module cannot be switched."
  }
}

export const createOrganizationModuleRoutes = () => {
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
      setOrganizationModuleSwitch(tx, {
        orgId,
        moduleKey: key,
        enabled,
        actorId: user.id,
      })
    )
    if (!result.ok) {
      return c.json(
        {
          success: false as const,
          type: "domain",
          code: result.code,
          message: messageFor(
            result.code,
            "module" in result ? result.module : undefined
          ),
          module: "module" in result ? result.module : undefined,
        },
        409
      )
    }
    return c.json(
      { success: true as const, data: await listModules(orgId) },
      200
    )
  })

  return router
}

export const organizationModuleRoutes = createOrganizationModuleRoutes()
