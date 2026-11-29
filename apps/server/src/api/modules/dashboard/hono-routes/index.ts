import { createOpenAPIRouter } from "@avuny/hono"
import getDashboardLayoutRoute from "./get-dashboard-layout.route.js"
import getDashboardWidgetRoute from "./get-dashboard-widget.route.js"

export const dashboardRoutes = createOpenAPIRouter()

dashboardRoutes.route("/", getDashboardLayoutRoute)
dashboardRoutes.route("/", getDashboardWidgetRoute)
