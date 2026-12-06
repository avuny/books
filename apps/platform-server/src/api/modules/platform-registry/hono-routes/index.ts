import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses, ok } from "@avuny/utils"
import {
  applyModuleOverrides,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as Code,
  PlatformRegistryViewSchema,
} from "@avuny/contracts/platform-admin"
import { platformManagementErrorsHttpMap as errors } from "../../platform-admin/platform-management.errors.js"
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
import { createPlatformSidebarOverrideRoutes } from "./sidebar-overrides.js"
import { createPlatformModuleOverrideRoutes } from "./module-overrides.js"
import { getRegistryView } from "../platform-registry.service.js"
import { listModuleOverrides } from "../platform-module-override.service.js"

/** Registry viewer (A3-01): read only. */
export const createPlatformRegistryRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const route = createRoute({
    method: "get",
    path: "/platform-registry",
    operationId: "platformGetRegistry",
    tags: ["platform-registry"],
    summary: "Tenant modules, actions, sidebar tree and platform permissions",
    middleware: [
      requireAuth,
      createRequirePlatformPermission(db, "read:platform-permission-catalog"),
    ] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ],
    responses: {
      200: jsonOk("Registry view", PlatformRegistryViewSchema),
      401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
      403: jsonError("Permission denied", [Code.PERMISSION_DENIED]),
      ...globalErrorResponses,
    },
  })
  router.use(honoPath(route.path), requireAuth)
  router.openapi(route, async (c) =>
    handleResult({
      c,
      // Registry values, replaced by stored module overrides (section 6 resolution order).
      result: ok({
        data: applyModuleOverrides(
          getRegistryView(),
          (await listModuleOverrides(db)).overrides
        ),
      }),
      successStatus: 200,
      errorMap: { [Code.PERMISSION_DENIED]: errors.PERMISSION_DENIED },
      moduleName: "platform-registry",
    })
  )
  router.route("/", createPlatformSidebarOverrideRoutes({ db, requireAuth }))
  router.route("/", createPlatformModuleOverrideRoutes({ db, requireAuth }))
  return router
}

export const platformRegistryRoutes = createPlatformRegistryRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
