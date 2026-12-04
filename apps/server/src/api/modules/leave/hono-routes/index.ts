import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { leaveService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createLeaveTypeRoute } from "./create-leave-type.route.js"
import { listLeaveTypesRoute } from "./list-leave-types.route.js"
import { getLeaveTypeRoute } from "./get-leave-type.route.js"
import { updateLeaveTypeRoute } from "./update-leave-type.route.js"
import { deleteLeaveTypeRoute } from "./delete-leave-type.route.js"
import { createLeavePolicyRoute } from "./create-leave-policy.route.js"
import { listLeavePoliciesRoute } from "./list-leave-policies.route.js"
import { getLeavePolicyRoute } from "./get-leave-policy.route.js"
import { updateLeavePolicyRoute } from "./update-leave-policy.route.js"
import { deleteLeavePolicyRoute } from "./delete-leave-policy.route.js"
import { createLeaveRequestRoute } from "./create-leave-request.route.js"
import { listLeaveRequestsRoute } from "./list-leave-requests.route.js"
import { getLeaveRequestRoute } from "./get-leave-request.route.js"
import { updateLeaveRequestRoute } from "./update-leave-request.route.js"
import { submitLeaveRequestRoute } from "./submit-leave-request.route.js"
import { decideLeaveRequestRoute } from "./decide-leave-request.route.js"
import { cancelLeaveRequestRoute } from "./cancel-leave-request.route.js"
import { previewLeaveDayCountRoute } from "./preview-leave-day-count.route.js"
import { listLeaveLedgerRoute } from "./list-leave-ledger.route.js"
import { adjustLeaveLedgerRoute } from "./adjust-leave-ledger.route.js"
import { listLeaveBalancesRoute } from "./list-leave-balances.route.js"
import { runLeaveAccrualRoute } from "./run-leave-accrual.route.js"

export const createLeaveRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", createLeaveTypeRoute(deps))
  router.route("/", listLeaveTypesRoute(deps))
  router.route("/", getLeaveTypeRoute(deps))
  router.route("/", updateLeaveTypeRoute(deps))
  router.route("/", deleteLeaveTypeRoute(deps))
  router.route("/", createLeavePolicyRoute(deps))
  router.route("/", listLeavePoliciesRoute(deps))
  router.route("/", getLeavePolicyRoute(deps))
  router.route("/", updateLeavePolicyRoute(deps))
  router.route("/", deleteLeavePolicyRoute(deps))
  router.route("/", createLeaveRequestRoute(deps))
  router.route("/", listLeaveRequestsRoute(deps))
  router.route("/", getLeaveRequestRoute(deps))
  router.route("/", updateLeaveRequestRoute(deps))
  router.route("/", submitLeaveRequestRoute(deps))
  router.route("/", decideLeaveRequestRoute(deps))
  router.route("/", cancelLeaveRequestRoute(deps))
  router.route("/", previewLeaveDayCountRoute(deps))
  router.route("/", listLeaveLedgerRoute(deps))
  router.route("/", adjustLeaveLedgerRoute(deps))
  router.route("/", listLeaveBalancesRoute(deps))
  router.route("/", runLeaveAccrualRoute(deps))

  return router
}

export const leaveRoutes = createLeaveRoutes({
  service: leaveService,
  requireAuth,
})

export default leaveRoutes
