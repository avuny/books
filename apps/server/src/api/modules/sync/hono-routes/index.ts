import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { syncService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { postMutationsRoute } from "./post-mutations.route.js"
import { pullRoute } from "./pull.route.js"
import { getSyncStatusRoute } from "./get-sync-status.route.js"
import { getBootstrapRoute } from "./get-bootstrap.route.js"
import { getConflictRoute } from "./get-conflict.route.js"
import { postResolveConflictRoute } from "./post-resolve-conflict.route.js"
import { postPromoteCaptureRoute } from "./post-promote-capture.route.js"
import { postPresignAttachmentRoute } from "./post-presign-attachment.route.js"
import { postConfirmAttachmentRoute } from "./post-confirm-attachment.route.js"
import { postRecoverCaptureRoute } from "./post-recover-capture.route.js"
import { getSyncHealthRoute } from "./get-sync-health.route.js"
import { postRunReconciliationRoute } from "./post-run-reconciliation.route.js"
import { getPowerSyncTokenRoute } from "./get-powersync-token.route.js"

export const createSyncRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", postMutationsRoute(deps))
  router.route("/", pullRoute(deps))
  router.route("/", getSyncStatusRoute(deps))
  router.route("/", getBootstrapRoute(deps))
  router.route("/", getConflictRoute(deps))
  router.route("/", postResolveConflictRoute(deps))
  router.route("/", postPromoteCaptureRoute(deps))
  router.route("/", postPresignAttachmentRoute(deps))
  router.route("/", postConfirmAttachmentRoute(deps))
  router.route("/", postRecoverCaptureRoute(deps))
  router.route("/", getSyncHealthRoute(deps))
  router.route("/", postRunReconciliationRoute(deps))
  router.route("/", getPowerSyncTokenRoute(deps))

  return router
}

export const syncRoutes = createSyncRoutes({
  service: syncService,
  requireAuth,
})

export default syncRoutes
