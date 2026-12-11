import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { operationalBranchService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createOperationalBranchRoute } from "./create-operational-branch.route.js"
import { listOperationalBranchesRoute } from "./list-operational-branches.route.js"
import { operationalBranchOptionsRoute } from "./operational-branch-options.route.js"
import { getOperationalBranchRoute } from "./get-operational-branch.route.js"
import { updateOperationalBranchRoute } from "./update-operational-branch.route.js"
import { deactivateOperationalBranchRoute } from "./deactivate-operational-branch.route.js"
import { reactivateOperationalBranchRoute } from "./reactivate-operational-branch.route.js"
import { setDefaultOperationalBranchRoute } from "./set-default-operational-branch.route.js"
import { deleteOperationalBranchRoute } from "./delete-operational-branch.route.js"
import { operationalBranchBlockersRoute } from "./operational-branch-blockers.route.js"

export const createOperationalBranchRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // Static paths are registered before parametric ones that could shadow them.
  router.route("/", createOperationalBranchRoute(deps))
  router.route("/", listOperationalBranchesRoute(deps))
  router.route("/", operationalBranchOptionsRoute(deps))
  router.route("/", getOperationalBranchRoute(deps))
  router.route("/", updateOperationalBranchRoute(deps))
  router.route("/", deactivateOperationalBranchRoute(deps))
  router.route("/", reactivateOperationalBranchRoute(deps))
  router.route("/", setDefaultOperationalBranchRoute(deps))
  router.route("/", operationalBranchBlockersRoute(deps))
  router.route("/", deleteOperationalBranchRoute(deps))

  return router
}

export const operationalBranchRoutes = createOperationalBranchRoutes({
  service: operationalBranchService,
  requireAuth,
})

export default operationalBranchRoutes
