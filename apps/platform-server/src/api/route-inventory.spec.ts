import { beforeAll, describe, expect, it } from "vitest"
import { PLATFORM_AUTH_ROUTE_ACCESS } from "./modules/platform-auth/platform-auth.permissions.js"
import { PLATFORM_ADMIN_ROUTE_ACCESS } from "./modules/platform-admin/platform-admin.permissions.js"
import { PLATFORM_REGISTRY_ROUTE_ACCESS } from "./modules/platform-registry/platform-registry.permissions.js"
import { PLATFORM_ORGANIZATION_ROUTE_ACCESS } from "./modules/platform-organization/platform-organization.permissions.js"
import { PAYMENT_PROVIDER_ROUTE_ACCESS } from "./modules/payment-provider/payment-provider.permissions.js"
import { PLATFORM_JOB_ROUTE_ACCESS } from "./modules/platform-job/platform-job.permissions.js"
import { PLATFORM_NOTIFICATION_ROUTE_ACCESS } from "./modules/platform-notification/platform-notification.permissions.js"
import { PLATFORM_SUBSCRIPTION_ROUTE_ACCESS } from "./modules/platform-subscription/platform-subscription.permissions.js"
import { PLATFORM_PAYMENT_ROUTE_ACCESS } from "./modules/platform-payment/platform-payment.permissions.js"
import { PLATFORM_AUDIT_ROUTE_ACCESS } from "./modules/platform-audit/platform-audit.permissions.js"
import { PLATFORM_DASHBOARD_ROUTE_ACCESS } from "./modules/platform-dashboard/platform-dashboard.permissions.js"
import { PLATFORM_USER_ROUTE_ACCESS } from "./modules/platform-user/platform-user.permissions.js"
import { PLATFORM_SETTINGS_ROUTE_ACCESS } from "./modules/platform-settings/index.js"
import { PLATFORM_SEED_CHANGE_ROUTE_ACCESS } from "./modules/platform-seed-change/platform-seed-change.permissions.js"
import { PLATFORM_PLAN_ROUTE_ACCESS } from "./modules/platform-plan/platform-plan.permissions.js"
import { PLATFORM_SITE_ROUTE_ACCESS } from "./modules/platform-site/platform-site.permissions.js"
import { PLATFORM_PLAN_MARKETING_ROUTE_ACCESS } from "./modules/platform-plan-marketing/platform-plan-marketing.permissions.js"
import { PLATFORM_SITE_PUBLIC_ROUTE_ACCESS } from "./modules/platform-site/platform-site.public.permissions.js"
import { PLATFORM_BUSINESS_APPLICATION_ROUTE_ACCESS } from "./modules/platform-business-application/platform-business-application.permissions.js"
import { PLATFORM_ROLE_ROUTE_ACCESS } from "./modules/platform-role/platform-role.permissions.js"
import { PLATFORM_APP_TYPE_ROUTE_ACCESS } from "./modules/platform-app-type/platform-app-type.permissions.js"
import { PLATFORM_TAX_ROUTE_ACCESS } from "./modules/platform-tax/platform-tax.permissions.js"

/**
 * Route inventory tests (A1-04: PAC1, PA-R7).
 * The inventory comes from the app's own OpenAPI document, so a route can never
 * sneak past the declarations: every route must declare its access level, no
 * route may be a public registration endpoint, and no route may create a
 * platform admin outside invite acceptance or the bootstrap CLI.
 */

/** Platform infra routes that are not module routes (health probe). */
const INFRA_ROUTES = new Set(["GET /health"])

/** Access declarations from every module, merged as modules land (A1-05+). */
const ROUTE_ACCESS: Record<string, string> = {
  ...PLATFORM_AUTH_ROUTE_ACCESS,
  ...PLATFORM_ADMIN_ROUTE_ACCESS,
  ...PLATFORM_ROLE_ROUTE_ACCESS,
  ...PLATFORM_PLAN_ROUTE_ACCESS,
  ...PLATFORM_SITE_ROUTE_ACCESS,
  ...PLATFORM_SETTINGS_ROUTE_ACCESS,
  ...PLATFORM_PLAN_MARKETING_ROUTE_ACCESS,
  ...PLATFORM_SITE_PUBLIC_ROUTE_ACCESS,
  ...PLATFORM_BUSINESS_APPLICATION_ROUTE_ACCESS,
  ...PLATFORM_REGISTRY_ROUTE_ACCESS,
  ...PLATFORM_SEED_CHANGE_ROUTE_ACCESS,
  ...PLATFORM_ORGANIZATION_ROUTE_ACCESS,
  ...PLATFORM_USER_ROUTE_ACCESS,
  ...PAYMENT_PROVIDER_ROUTE_ACCESS,
  ...PLATFORM_JOB_ROUTE_ACCESS,
  ...PLATFORM_NOTIFICATION_ROUTE_ACCESS,
  ...PLATFORM_SUBSCRIPTION_ROUTE_ACCESS,
  ...PLATFORM_PAYMENT_ROUTE_ACCESS,
  ...PLATFORM_AUDIT_ROUTE_ACCESS,
  ...PLATFORM_DASHBOARD_ROUTE_ACCESS,
  ...PLATFORM_APP_TYPE_ROUTE_ACCESS,
  ...PLATFORM_TAX_ROUTE_ACCESS,
}

type OpenApiDoc = { paths: Record<string, Record<string, unknown>> }

let inventory: string[]

beforeAll(async () => {
  process.env.PLATFORM_AUTH_TICKET_SECRET ??=
    "unit-ticket-secret-0123456789abcdef0123456789abcdef"
  process.env.PLATFORM_TOTP_ENC_KEY ??=
    "unit-totp-enc-key-0123456789abcdef0123456789abcdef"
  const { app } = await import("./routes.js")
  const res = await app.request("/api/openapi.json")
  expect(res.status).toBe(200)
  const doc = (await res.json()) as OpenApiDoc
  // The OpenAPI doc carries the /api base path; declarations are base-relative.
  inventory = Object.entries(doc.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map(
      (method) => `${method.toUpperCase()} ${path.replace(/^\/api/, "")}`
    )
  )
  expect(inventory.length).toBeGreaterThan(0)
})

describe("route inventory (PAC1, PA-R7)", () => {
  it("has no registration or sign-up route of any kind (PAC1)", () => {
    const registration = inventory.filter((route) =>
      /register|sign[-_]?up/i.test(route)
    )
    expect(registration).toEqual([])
  })

  it("creates admins only through invite acceptance (PAC1)", () => {
    // A violation is a direct collection-level create (POST /platform-admins);
    // action endpoints under it (invite, disable) do not create admins.
    const adminCreating = inventory.filter((route) =>
      /^POST \/(platform-)?admins\/?$/i.test(route)
    )
    expect(adminCreating).toEqual([])
  })

  it("declares an access level for every route (PA-R7)", () => {
    const undeclared = inventory.filter(
      (route) => !(route in ROUTE_ACCESS) && !INFRA_ROUTES.has(route)
    )
    expect(undeclared).toEqual([])
  })

  it("keeps the declarations in sync with the inventory", () => {
    const known = new Set([...inventory, ...INFRA_ROUTES])
    const stale = Object.keys(ROUTE_ACCESS).filter((route) => !known.has(route))
    expect(stale).toEqual([])
  })
})
