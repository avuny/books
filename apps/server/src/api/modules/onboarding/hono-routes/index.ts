import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import {
  getChecklistInstanceService,
  getChecklistTemplateService,
  getFinalSettlementService,
} from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createChecklistTemplateRoute } from "./create-checklist-template.route.js"
import { listChecklistTemplatesRoute } from "./list-checklist-templates.route.js"
import { getChecklistTemplateRoute } from "./get-checklist-template.route.js"
import { updateChecklistTemplateRoute } from "./update-checklist-template.route.js"
import { deleteChecklistTemplateRoute } from "./delete-checklist-template.route.js"
import { createChecklistTemplateItemRoute } from "./create-checklist-template-item.route.js"
import { listChecklistTemplateItemsRoute } from "./list-checklist-template-items.route.js"
import { getChecklistTemplateItemRoute } from "./get-checklist-template-item.route.js"
import { updateChecklistTemplateItemRoute } from "./update-checklist-template-item.route.js"
import { deleteChecklistTemplateItemRoute } from "./delete-checklist-template-item.route.js"
import { createChecklistInstanceRoute } from "./create-checklist-instance.route.js"
import { listChecklistInstancesRoute } from "./list-checklist-instances.route.js"
import { listMyChecklistTasksRoute } from "./list-my-checklist-tasks.route.js"
import { getChecklistInstanceRoute } from "./get-checklist-instance.route.js"
import { updateChecklistInstanceRoute } from "./update-checklist-instance.route.js"
import { deleteChecklistInstanceRoute } from "./delete-checklist-instance.route.js"
import { cancelChecklistInstanceRoute } from "./cancel-checklist-instance.route.js"
import { listChecklistInstanceItemsRoute } from "./list-checklist-instance-items.route.js"
import { getChecklistInstanceItemRoute } from "./get-checklist-instance-item.route.js"
import { completeChecklistInstanceItemRoute } from "./complete-checklist-instance-item.route.js"
import { skipChecklistInstanceItemRoute } from "./skip-checklist-instance-item.route.js"
import { reopenChecklistInstanceItemRoute } from "./reopen-checklist-instance-item.route.js"
import { createAssetHandoverRoute } from "./create-asset-handover.route.js"
import { listAssetHandoversRoute } from "./list-asset-handovers.route.js"
import { getAssetHandoverRoute } from "./get-asset-handover.route.js"
import { completeAssetHandoverRoute } from "./complete-asset-handover.route.js"
import { createFinalSettlementRoute } from "./create-final-settlement.route.js"
import { listFinalSettlementsRoute } from "./list-final-settlements.route.js"
import { getFinalSettlementRoute } from "./get-final-settlement.route.js"
import { deleteFinalSettlementRoute } from "./delete-final-settlement.route.js"
import { reviewFinalSettlementRoute } from "./review-final-settlement.route.js"
import { approveFinalSettlementRoute } from "./approve-final-settlement.route.js"
import { postFinalSettlementRoute } from "./post-final-settlement.route.js"
import { createFinalSettlementLineRoute } from "./create-final-settlement-line.route.js"
import { listFinalSettlementLinesRoute } from "./list-final-settlement-lines.route.js"
import { getFinalSettlementLineRoute } from "./get-final-settlement-line.route.js"
import { updateFinalSettlementLineRoute } from "./update-final-settlement-line.route.js"
import { deleteFinalSettlementLineRoute } from "./delete-final-settlement-line.route.js"

export const createOnboardingRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", createChecklistTemplateRoute(deps))
  router.route("/", listChecklistTemplatesRoute(deps))
  router.route("/", getChecklistTemplateRoute(deps))
  router.route("/", updateChecklistTemplateRoute(deps))
  router.route("/", deleteChecklistTemplateRoute(deps))
  router.route("/", createChecklistTemplateItemRoute(deps))
  router.route("/", listChecklistTemplateItemsRoute(deps))
  router.route("/", getChecklistTemplateItemRoute(deps))
  router.route("/", updateChecklistTemplateItemRoute(deps))
  router.route("/", deleteChecklistTemplateItemRoute(deps))
  router.route("/", createChecklistInstanceRoute(deps))
  router.route("/", listChecklistInstancesRoute(deps))
  router.route("/", listMyChecklistTasksRoute(deps))
  router.route("/", getChecklistInstanceRoute(deps))
  router.route("/", updateChecklistInstanceRoute(deps))
  router.route("/", deleteChecklistInstanceRoute(deps))
  router.route("/", cancelChecklistInstanceRoute(deps))
  router.route("/", listChecklistInstanceItemsRoute(deps))
  router.route("/", getChecklistInstanceItemRoute(deps))
  router.route("/", completeChecklistInstanceItemRoute(deps))
  router.route("/", skipChecklistInstanceItemRoute(deps))
  router.route("/", reopenChecklistInstanceItemRoute(deps))
  router.route("/", createAssetHandoverRoute(deps))
  router.route("/", listAssetHandoversRoute(deps))
  router.route("/", getAssetHandoverRoute(deps))
  router.route("/", completeAssetHandoverRoute(deps))
  router.route("/", createFinalSettlementRoute(deps))
  router.route("/", listFinalSettlementsRoute(deps))
  router.route("/", getFinalSettlementRoute(deps))
  router.route("/", deleteFinalSettlementRoute(deps))
  router.route("/", reviewFinalSettlementRoute(deps))
  router.route("/", approveFinalSettlementRoute(deps))
  router.route("/", postFinalSettlementRoute(deps))
  router.route("/", createFinalSettlementLineRoute(deps))
  router.route("/", listFinalSettlementLinesRoute(deps))
  router.route("/", getFinalSettlementLineRoute(deps))
  router.route("/", updateFinalSettlementLineRoute(deps))
  router.route("/", deleteFinalSettlementLineRoute(deps))

  return router
}

export const onboardingRoutes = createOnboardingRoutes({
  templates: getChecklistTemplateService(),
  instances: getChecklistInstanceService(),
  settlements: getFinalSettlementService(),
  requireAuth,
})

export default onboardingRoutes
