import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  OrganizationFeatureBlockedResponseSchema,
  OrganizationFeatureErrorCode as Code,
  OrganizationFeatureListResponseSchema,
  RoleErrorCode,
  SetOrganizationFeatureBodySchema,
} from "@avuny/contracts"
import {
  getEntitlementSnapshot,
  setOrganizationFeature,
} from "@avuny/entitlements"
import { requireAuth } from "../../auth/index.js"
import { requirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { db } from "../../../db.js"
import { featureFactsProvider } from "../feature-facts.js"

const listRoute = createRoute({
  method: "get",
  path: "/organizations/{orgId}/features",
  operationId: "listOrganizationFeatures",
  tags: ["organization-feature"],
  summary:
    "State of every feature for the organization (enabled, off, locked, frozen)",
  middleware: [requireAuth, requirePermission("read:organization")] as const,
  request: { params: z.object({ orgId: z.string().uuid() }) },
  responses: {
    200: jsonOk("Feature states", OrganizationFeatureListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    ...globalErrorResponses,
  },
})

const setRoute = createRoute({
  method: "put",
  path: "/organizations/{orgId}/features/{key}",
  operationId: "setOrganizationFeature",
  tags: ["organization-feature"],
  summary:
    "Switch a feature on or off. Switching off returns the blockers as data when refused",
  middleware: [requireAuth, requirePermission("update:organization")] as const,
  request: {
    params: z.object({
      orgId: z.string().uuid(),
      key: z.string().regex(/^feature\.[a-z0-9_]+$/),
    }),
    body: {
      content: {
        "application/json": { schema: SetOrganizationFeatureBodySchema },
      },
      required: true,
    },
  },
  responses: {
    200: jsonOk("Feature switched", OrganizationFeatureListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    409: {
      description:
        "Not in plan, frozen, or blocked from switching off (blockers listed)",
      content: {
        "application/json": {
          schema: OrganizationFeatureBlockedResponseSchema,
        },
      },
    },
    ...globalErrorResponses,
  },
})

const listStates = async (orgId: string) => {
  const snap = await getEntitlementSnapshot(db, orgId)
  return Object.entries(snap.featureStates ?? {})
    .map(([key, state]) => ({ key, state }))
    .sort((a, b) => a.key.localeCompare(b.key))
}

export const createOrganizationFeatureRoutes = () => {
  const router = createOpenAPIRouter()
  router.use(honoPath(listRoute.path), requireAuth)
  router.use(honoPath(setRoute.path), requireAuth)

  router.openapi(listRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    return c.json(
      { success: true as const, data: { features: await listStates(orgId) } },
      200
    )
  })

  router.openapi(setRoute, async (c) => {
    const user = c.get("user")
    const { orgId, key } = c.req.valid("param")
    const { enabled } = c.req.valid("json")
    const result = await db.transaction((tx) =>
      setOrganizationFeature(tx, featureFactsProvider, {
        orgId,
        key,
        enabled,
        actorId: user.id,
      })
    )
    if (!result.ok) {
      const blockers =
        result.code === Code.FEATURE_CANNOT_DISABLE
          ? result.blockers
          : undefined
      const missing =
        result.code === Code.FEATURE_NEEDS_SETUP ? result.missing : undefined
      return c.json(
        {
          success: false as const,
          type: "domain",
          code: result.code,
          message:
            result.code === Code.FEATURE_NOT_IN_PLAN
              ? "This feature is not part of the organization's plan."
              : result.code === Code.FEATURE_FROZEN
                ? "This feature is frozen because the plan no longer includes it."
                : result.code === Code.FEATURE_NEEDS_SETUP
                  ? "This feature needs setup before it can be switched on."
                  : "This feature cannot be switched off yet.",
          blockers,
          missing,
        },
        409
      )
    }
    return c.json(
      { success: true as const, data: { features: await listStates(orgId) } },
      200
    )
  })

  return router
}

export const organizationFeatureRoutes = createOrganizationFeatureRoutes()
export default organizationFeatureRoutes
