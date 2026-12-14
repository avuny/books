import type { MiddlewareHandler } from "hono"
import type { CampaignService } from "../campaign.types.js"

export interface RouteDeps {
  service: CampaignService
  requireAuth: MiddlewareHandler
}
