import { swaggerUI } from "@hono/swagger-ui"
import { createOpenAPIRouter, requestLogger } from "@avuny/hono"
import { cors } from "hono/cors"
import { requestId } from "hono/request-id"

import { config } from "./index.js"
import healthRoute from "./health.route.js"
import { platformAuthRoutes } from "./modules/platform-auth/index.js"
import { platformAdminRoutes } from "./modules/platform-admin/index.js"
import { platformRoleRoutes } from "./modules/platform-role/index.js"
import { platformRegistryRoutes } from "./modules/platform-registry/index.js"
import { platformOrganizationRoutes } from "./modules/platform-organization/index.js"
import { paymentProviderRoutes } from "./modules/payment-provider/index.js"
import { platformJobRoutes } from "./modules/platform-job/index.js"
import { platformNotificationRoutes } from "./modules/platform-notification/index.js"
import { platformSubscriptionRoutes } from "./modules/platform-subscription/index.js"
import { platformPaymentRoutes } from "./modules/platform-payment/index.js"
import { platformAuditRoutes } from "./modules/platform-audit/index.js"
import { platformDashboardRoutes } from "./modules/platform-dashboard/index.js"
import { platformTaxRoutes } from "./modules/platform-tax/index.js"
import { platformUserRoutes } from "./modules/platform-user/index.js"
import { platformSeedChangeRoutes } from "./modules/platform-seed-change/index.js"
import { platformSettingsRoutes } from "./modules/platform-settings/index.js"
import { platformPlanRoutes } from "./modules/platform-plan/index.js"
import {
  platformSiteRoutes,
  publicSiteRoutes,
} from "./modules/platform-site/index.js"
import { platformPlanMarketingRoutes } from "./modules/platform-plan-marketing/index.js"
import { platformBusinessApplicationRoutes } from "./modules/platform-business-application/index.js"
import { platformAppTypeRoutes } from "./modules/platform-app-type/index.js"
import { paymentWebhookRoutes } from "./modules/payment-webhook/index.js"
import { onError } from "./onError.js"

const APP_NAME = "avuny-platform-api"
const APP_VERSION = "0.1.0"
const API_BASE_PATH = "/api"

export const app = createOpenAPIRouter().basePath(API_BASE_PATH)

// ── Middleware ────────────────────────────────────────────────────────────────
// CORS: the admin web app origin only. The tenant web app is never allowed.
app.use(
  "*",
  cors({
    origin: (origin) => {
      if (config.NODE_ENV === "development") {
        try {
          const url = new URL(origin)
          if (
            url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
          ) {
            return origin
          }
        } catch {
          // Invalid origin: continue to the configured allowlist.
        }
      }
      return config.CORS_ORIGINS.includes(origin) ? origin : ""
    },
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "X-Requested-With"],
    maxAge: 600,
  })
)

app.use(requestId())
app.use(requestLogger())

// ── Routes ────────────────────────────────────────────────────────────────────
// Feature modules are mounted here (src/api/modules/<name>), same pattern as apps/server.
// Every platform route must declare its required permission (PLATFORM-ADMIN-SPEC PA-R7).
app.route("/", healthRoute)
app.route("/", platformAuthRoutes)
app.route("/", platformAdminRoutes)
app.route("/", platformRoleRoutes)
app.route("/", platformPlanRoutes)
app.route("/", platformSiteRoutes)
// Public landing read API (A8-03): unauthenticated by design, published snapshot only. Its origin
// and media base are read per request, so importing this module never needs the environment.
app.route("/", publicSiteRoutes)
app.route("/", platformPlanMarketingRoutes)
app.route("/", platformBusinessApplicationRoutes)
app.route("/", platformAppTypeRoutes)
app.route("/", platformRegistryRoutes)
app.route("/", platformSeedChangeRoutes)
app.route("/", platformSettingsRoutes)
app.route("/", platformOrganizationRoutes)
app.route("/", platformUserRoutes)
app.route("/", paymentProviderRoutes)
app.route("/", platformJobRoutes)
app.route("/", platformNotificationRoutes)
app.route("/", platformSubscriptionRoutes)
app.route("/", platformPaymentRoutes)
app.route("/", platformAuditRoutes)
app.route("/", platformDashboardRoutes)
app.route("/", platformTaxRoutes)
app.route("/", paymentWebhookRoutes)

app.notFound((c) =>
  c.json(
    {
      success: false,
      type: "not_found",
      code: "NOT_FOUND",
      message: "Route not found",
    },
    404
  )
)

app.onError(onError)

// ── OpenAPI docs ──────────────────────────────────────────────────────────────
app.doc("/openapi.json", {
  openapi: "3.0.0",
  info: { title: APP_NAME, version: APP_VERSION },
})

app.get("/docs", swaggerUI({ url: `${API_BASE_PATH}/openapi.json` }))
