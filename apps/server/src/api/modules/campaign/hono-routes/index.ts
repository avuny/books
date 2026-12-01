import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { campaignService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createCampaignRoute } from "./create-campaign.route.js"
import { listCampaignsRoute } from "./list-campaigns.route.js"
import { getCampaignRoute } from "./get-campaign.route.js"
import { updateCampaignRoute } from "./update-campaign.route.js"
import { deleteCampaignRoute } from "./delete-campaign.route.js"
import { activateCampaignRoute } from "./activate-campaign.route.js"
import { completeCampaignRoute } from "./complete-campaign.route.js"
import { cancelCampaignRoute } from "./cancel-campaign.route.js"
import { listCampaignRecipientsRoute } from "./list-campaign-recipients.route.js"
import { addCampaignRecipientRoute } from "./add-campaign-recipient.route.js"
import { removeCampaignRecipientRoute } from "./remove-campaign-recipient.route.js"
import { getCampaignReportRoute } from "./get-campaign-report.route.js"

export const createCampaignRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", listCampaignsRoute(deps))
  router.route("/", createCampaignRoute(deps))
  router.route("/", getCampaignRoute(deps))
  router.route("/", updateCampaignRoute(deps))
  router.route("/", deleteCampaignRoute(deps))
  router.route("/", activateCampaignRoute(deps))
  router.route("/", completeCampaignRoute(deps))
  router.route("/", cancelCampaignRoute(deps))
  router.route("/", listCampaignRecipientsRoute(deps))
  router.route("/", addCampaignRecipientRoute(deps))
  router.route("/", removeCampaignRecipientRoute(deps))
  router.route("/", getCampaignReportRoute(deps))

  return router
}

export const campaignRoutes = createCampaignRoutes({
  service: campaignService,
  requireAuth,
})

export default campaignRoutes
