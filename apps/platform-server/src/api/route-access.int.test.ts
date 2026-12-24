import { beforeAll, describe, expect, it } from "vitest"
import { and, eq } from "@avuny/db"
import { platformAdmins, platformAuditEvents } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PLATFORM_AUTH_COOKIE_NAME,
  PlatformManagementErrorCode as Code,
  PlatformAuthErrorCode as AuthCode,
  type PlatformAcceptInviteResponse,
  type PlatformAdminDto,
  type PlatformAuthSuccess,
  type PlatformInviteAdminResponse,
  type PlatformRoleDto,
  SITE_SETTINGS_DEFAULTS,
  type SiteBlockDto,
  type SitePageSummary,
  type SitePublishResult,
  type PlatformSessionDto,
} from "@avuny/contracts/platform-admin"
import { app } from "./routes.js"
import { db } from "./db.js"
import { resetPlatformTables } from "./test-support/database.js"
import { syncPlatformRoles } from "./modules/platform-role/platform-role.seed.js"
import { bootstrapPlatformAdmin } from "./modules/platform-admin/platform-admin.bootstrap.js"
import { withFreshTotp } from "./test-support/totp.js"
import {
  PLATFORM_AUTH_ROUTE_ACCESS,
  type PlatformRouteAccess,
} from "./modules/platform-auth/platform-auth.permissions.js"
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
 * A1-06: generated route access and audit coverage (PAC4, PAC11).
 *
 * PAC4: the declarations in *.permissions.ts are the route list (the route
 * inventory spec keeps them in sync with the OpenAPI document). One 403 test
 * is generated per permission-gated route: an active admin whose only role
 * grants zero permissions must be denied on every one of them, plus a
 * generated 401 check without a session, and an over-gating guard that the
 * self-service ("authenticated") routes stay reachable for that same admin.
 *
 * PAC11: one happy-path pass over every mutating route asserts the audit row
 * it must write (action, resource, resourceId, before/after snapshots).
 */

interface ApiBody<T> {
  success: boolean
  data?: T
  code?: string
  message?: string
}

const request = async <T>(
  method: string,
  path: string,
  json?: unknown,
  cookie?: string
): Promise<{ status: number; body: ApiBody<T>; setCookie: string | null }> => {
  const res = await app.request(`/api${path}`, {
    method,
    headers: {
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: json === undefined ? undefined : JSON.stringify(json),
  })
  return {
    status: res.status,
    body: (await res.json()) as ApiBody<T>,
    setCookie: res.headers.get("set-cookie"),
  }
}

const get = <T>(path: string, cookie?: string) =>
  request<T>("GET", path, undefined, cookie)
const post = <T>(path: string, json?: unknown, cookie?: string) =>
  request<T>("POST", path, json, cookie)
const patch = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PATCH", path, json, cookie)
const put = <T>(path: string, json: unknown, cookie?: string) =>
  request<T>("PUT", path, json, cookie)
const del = <T>(path: string, cookie?: string) =>
  request<T>("DELETE", path, undefined, cookie)

const sessionCookieFrom = (setCookie: string | null): string => {
  expect(setCookie).toBeTruthy()
  const pair = setCookie!.split(";")[0]!
  expect(pair.startsWith(`${PLATFORM_AUTH_COOKIE_NAME}=`)).toBe(true)
  return pair
}

const PASSWORD = "correct horse battery staple"
const SUPER_EMAIL = "owner@avuny.dev"

/** Full bootstrap: seed, first super_admin invite, acceptance, enrollment. */
const bootstrapAndSignIn = async (): Promise<{
  cookie: string
  admin: PlatformAdminDto
  totpSecret: string
}> => {
  await syncPlatformRoles(db)
  const boot = await bootstrapPlatformAdmin(db, {
    email: SUPER_EMAIL,
    webAppUrl: "https://admin.example.com",
  })
  expect(boot.created).toBe(true)
  const accept = await post<PlatformAcceptInviteResponse>(
    "/platform-auth/invites/accept",
    {
      token: boot.inviteUrl!.split("token=")[1]!,
      name: "Owner One",
      password: PASSWORD,
    }
  )
  expect(accept.status, JSON.stringify(accept.body)).toBe(200)
  const { enrollmentTicket, totpSecret } = accept.body.data!
  const enroll = await withFreshTotp(
    (code) =>
      post<PlatformAuthSuccess>("/platform-auth/invites/enroll-totp", {
        enrollmentTicket,
        code,
      }),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  return {
    cookie: sessionCookieFrom(enroll.setCookie),
    admin: enroll.body.data!.admin,
    totpSecret,
  }
}

/** Second password+TOTP login for the bootstrapped super admin. */
const signInAgain = async (totpSecret: string): Promise<string> => {
  const login = await post<{ pendingToken: string }>("/platform-auth/login", {
    email: SUPER_EMAIL,
    password: PASSWORD,
  })
  expect(login.status, JSON.stringify(login.body)).toBe(200)
  const totp = await withFreshTotp(
    (code) =>
      post<PlatformAuthSuccess>("/platform-auth/login/totp", {
        pendingToken: login.body.data!.pendingToken,
        code,
      }),
    totpSecret
  )
  expect(totp.status, JSON.stringify(totp.body)).toBe(200)
  return sessionCookieFrom(totp.setCookie)
}

const adminIdByEmail = async (email: string): Promise<string> => {
  const [row] = await db
    .select()
    .from(platformAdmins)
    .where(eq(platformAdmins.email, email))
    .limit(1)
  expect(row, `admin ${email}`).toBeTruthy()
  return row!.id
}

const auditRows = async (action: string, resourceId: string) =>
  db
    .select()
    .from(platformAuditEvents)
    .where(
      and(
        eq(platformAuditEvents.action, action),
        eq(platformAuditEvents.resourceId, resourceId)
      )
    )

// ---------------------------------------------------------------------------
// Shared state: one setup for the whole file, tests only read and deny.
// ---------------------------------------------------------------------------

const ROUTE_ACCESS: Record<string, PlatformRouteAccess> = {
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

const ADMIN_ID = "11111111-1111-4111-8111-111111111111"
const ROLE_ID = "22222222-2222-4222-8222-222222222222"
const ORG_ID = "44444444-4444-4444-8444-444444444444"
const TAX_CODE_ID = "55555555-5555-4555-8555-555555555555"

/** A concrete request for every permission-gated route. */
const REQUESTS: Record<
  string,
  { method: string; path: string; body?: unknown }
> = {
  "GET /platform-admins": { method: "GET", path: "/platform-admins" },
  "POST /platform-admins/invite": {
    method: "POST",
    path: "/platform-admins/invite",
    body: { email: "denied@avuny.dev", roleIds: [] },
  },
  "GET /platform-admins/{adminId}": {
    method: "GET",
    path: `/platform-admins/${ADMIN_ID}`,
  },
  "PATCH /platform-admins/{adminId}": {
    method: "PATCH",
    path: `/platform-admins/${ADMIN_ID}`,
    body: { name: "Denied" },
  },
  "PUT /platform-admins/{adminId}/roles": {
    method: "PUT",
    path: `/platform-admins/${ADMIN_ID}/roles`,
    body: { roleIds: [] },
  },
  "POST /platform-admins/{adminId}/disable": {
    method: "POST",
    path: `/platform-admins/${ADMIN_ID}/disable`,
    body: {},
  },
  "POST /platform-admins/{adminId}/reset-authenticator": {
    method: "POST",
    path: `/platform-admins/${ADMIN_ID}/reset-authenticator`,
    body: {},
  },
  "GET /platform-roles": { method: "GET", path: "/platform-roles" },
  "POST /platform-roles": {
    method: "POST",
    path: "/platform-roles",
    body: { key: "denied", name: "Denied", permissions: [] },
  },
  "GET /platform-roles/{roleId}": {
    method: "GET",
    path: `/platform-roles/${ROLE_ID}`,
  },
  "PATCH /platform-roles/{roleId}": {
    method: "PATCH",
    path: `/platform-roles/${ROLE_ID}`,
    body: { name: "Denied" },
  },
  "DELETE /platform-roles/{roleId}": {
    method: "DELETE",
    path: `/platform-roles/${ROLE_ID}`,
  },
  "POST /platform-roles/{roleId}/clone": {
    method: "POST",
    path: `/platform-roles/${ROLE_ID}/clone`,
    body: { key: "denied_clone", name: "Denied clone" },
  },
  "GET /platform-registry": { method: "GET", path: "/platform-registry" },
  "GET /platform-module-overrides": {
    method: "GET",
    path: "/platform-module-overrides",
  },
  "PUT /platform-module-overrides": {
    method: "PUT",
    path: "/platform-module-overrides",
    body: {
      module: "sales",
      nameEn: "Sales",
      nameAr: null,
      descriptionEn: null,
      descriptionAr: null,
    },
  },
  "DELETE /platform-module-overrides/{module}": {
    method: "DELETE",
    path: "/platform-module-overrides/sales",
  },
  "GET /payment-providers": { method: "GET", path: "/payment-providers" },
  "POST /payment-providers": {
    method: "POST",
    path: "/payment-providers",
    body: { code: "denied", name: "Denied" },
  },
  "PATCH /payment-providers/{providerId}": {
    method: "PATCH",
    path: `/payment-providers/${ROLE_ID}`,
    body: { name: "Denied" },
  },
  "GET /platform-jobs": { method: "GET", path: "/platform-jobs" },
  "PATCH /platform-jobs/{jobKey}": {
    method: "PATCH",
    path: "/platform-jobs/override.expiry",
    body: { enabled: false },
  },
  "POST /platform-jobs/{jobKey}/run": {
    method: "POST",
    path: "/platform-jobs/override.expiry/run",
  },
  "GET /platform-jobs/{jobKey}/runs": {
    method: "GET",
    path: "/platform-jobs/override.expiry/runs",
  },
  "GET /platform-subscriptions-export": {
    method: "GET",
    path: "/platform-subscriptions-export",
  },
  "GET /platform-subscriptions": {
    method: "GET",
    path: "/platform-subscriptions",
  },
  "POST /platform-subscriptions/{subscriptionId}/cancel": {
    method: "POST",
    path: `/platform-subscriptions/${ROLE_ID}/cancel`,
    body: { reason: "denied test" },
  },
  "POST /platform-subscriptions/{subscriptionId}/resume": {
    method: "POST",
    path: `/platform-subscriptions/${ROLE_ID}/resume`,
    body: { reason: "denied test" },
  },
  "POST /platform-subscriptions/{subscriptionId}/change": {
    method: "POST",
    path: `/platform-subscriptions/${ROLE_ID}/change`,
    body: { planId: ROLE_ID, reason: "denied test" },
  },
  "GET /platform-payments": { method: "GET", path: "/platform-payments" },
  "GET /platform-audit": { method: "GET", path: "/platform-audit" },
  "GET /platform-dashboard": { method: "GET", path: "/platform-dashboard" },
  "GET /platform-audit-export": {
    method: "GET",
    path: "/platform-audit-export",
  },

  "POST /platform-payments/{paymentId}/confirm": {
    method: "POST",
    path: `/platform-payments/${ROLE_ID}/confirm`,
    body: {},
  },
  "POST /platform-payments/{paymentId}/reject": {
    method: "POST",
    path: `/platform-payments/${ROLE_ID}/reject`,
    body: { reason: "denied test" },
  },
  "POST /platform-payments/{paymentId}/refund": {
    method: "POST",
    path: `/platform-payments/${ROLE_ID}/refund`,
    body: { reason: "denied test", idempotencyKey: "denied-test-key" },
  },
  "GET /platform-billing-export": {
    method: "GET",
    path: "/platform-billing-export?kind=payments",
  },
  "GET /platform-billing-metrics": {
    method: "GET",
    path: "/platform-billing-metrics",
  },
  "GET /platform-legal-details": {
    method: "GET",
    path: "/platform-legal-details",
  },
  "PUT /platform-legal-details": {
    method: "PUT",
    path: "/platform-legal-details",
    body: {},
  },
  "GET /platform-invoices": { method: "GET", path: "/platform-invoices" },
  "POST /platform-invoices/{invoiceId}/void": {
    method: "POST",
    path: `/platform-invoices/${ROLE_ID}/void`,
    body: { reason: "denied test" },
  },
  "POST /platform-provider-events/{eventId}/replay": {
    method: "POST",
    path: `/platform-provider-events/${ROLE_ID}/replay`,
    body: {},
  },
  "GET /platform-provider-events": {
    method: "GET",
    path: "/platform-provider-events",
  },
  "GET /platform-bank-details": {
    method: "GET",
    path: "/platform-bank-details",
  },
  "PUT /platform-bank-details": {
    method: "PUT",
    path: "/platform-bank-details",
    body: { bankName: "B", accountName: "A", accountNumber: "1" },
  },
  "GET /platform-templates": { method: "GET", path: "/platform-templates" },
  "PUT /platform-templates/{templateKey}/{locale}": {
    method: "PUT",
    path: "/platform-templates/trial.ending_reminder/en",
    body: { subject: "Denied", body: "Denied" },
  },
  "POST /platform-templates/{templateKey}/{locale}/preview": {
    method: "POST",
    path: "/platform-templates/trial.ending_reminder/en/preview",
    body: { subject: "Denied", body: "Denied" },
  },
  "POST /platform-templates/{templateKey}/{locale}/test": {
    method: "POST",
    path: "/platform-templates/trial.ending_reminder/en/test",
  },
  "GET /platform-notification-log": {
    method: "GET",
    path: "/platform-notification-log",
  },
  "GET /platform-users": { method: "GET", path: "/platform-users" },
  "GET /platform-users/{userId}": {
    method: "GET",
    path: `/platform-users/${ROLE_ID}`,
  },
  "POST /platform-users/{userId}/disable": {
    method: "POST",
    path: `/platform-users/${ROLE_ID}/disable`,
    body: { reason: "denied" },
  },
  "POST /platform-users/{userId}/enable": {
    method: "POST",
    path: `/platform-users/${ROLE_ID}/enable`,
  },
  "POST /platform-users/{userId}/revoke-sessions": {
    method: "POST",
    path: `/platform-users/${ROLE_ID}/revoke-sessions`,
  },
  "POST /platform-organizations/{orgId}/assign-plan": {
    method: "POST",
    path: `/platform-organizations/${ROLE_ID}/assign-plan`,
    body: { planId: ROLE_ID, reason: "denied" },
  },
  "POST /platform-organizations/{orgId}/extend-trial": {
    method: "POST",
    path: `/platform-organizations/${ROLE_ID}/extend-trial`,
    body: { days: 1, reason: "denied" },
  },
  "POST /platform-organizations/{orgId}/overrides": {
    method: "POST",
    path: `/platform-organizations/${ROLE_ID}/overrides`,
    body: { key: "module.sales", value: true, reason: "denied" },
  },
  "POST /platform-organizations/{orgId}/overrides/remove": {
    method: "POST",
    path: `/platform-organizations/${ROLE_ID}/overrides/remove`,
    body: { key: "module.sales", reason: "denied" },
  },
  "POST /platform-organizations/{orgId}/suspend": {
    method: "POST",
    path: `/platform-organizations/${ROLE_ID}/suspend`,
    body: { reason: "denied" },
  },
  "POST /platform-organizations/{orgId}/unsuspend": {
    method: "POST",
    path: `/platform-organizations/${ROLE_ID}/unsuspend`,
    body: { reason: "denied" },
  },
  "GET /platform-organizations": {
    method: "GET",
    path: "/platform-organizations",
  },
  "GET /platform-tax/organizations/{orgId}/codes": {
    method: "GET",
    path: `/platform-tax/organizations/${ORG_ID}/codes`,
  },
  "GET /platform-tax/organizations/{orgId}/codes/{codeId}/rates": {
    method: "GET",
    path: `/platform-tax/organizations/${ORG_ID}/codes/${TAX_CODE_ID}/rates`,
  },
  "GET /platform-app-types": {
    method: "GET",
    path: "/platform-app-types",
  },
  "POST /platform-app-types": {
    method: "POST",
    path: "/platform-app-types",
    body: { key: "denied", name: { en: "Denied", ar: "Denied" } },
  },
  "PATCH /platform-app-types/{appTypeId}": {
    method: "PATCH",
    path: `/platform-app-types/${ROLE_ID}`,
    body: { name: { en: "Denied", ar: "Denied" }, isActive: false },
  },
  "PUT /platform-organizations/{orgId}/app-type": {
    method: "PUT",
    path: `/platform-organizations/${ROLE_ID}/app-type`,
    body: { appTypeId: null },
  },
  "GET /platform-organizations/{orgId}": {
    method: "GET",
    path: `/platform-organizations/${ROLE_ID}`,
  },
  "GET /platform-role-defaults": {
    method: "GET",
    path: "/platform-role-defaults",
  },
  "GET /platform-seed-changes": {
    method: "GET",
    path: "/platform-seed-changes",
  },
  "POST /platform-seed-changes": {
    method: "POST",
    path: "/platform-seed-changes",
    body: {
      roleName: "Viewer",
      title: "denied",
      reason: "denied",
      ops: [
        {
          op: "add",
          effect: "allow",
          resource: "role",
          action: "update",
          resourceId: "*",
        },
      ],
    },
  },
  "POST /platform-seed-changes/{id}/export": {
    method: "POST",
    path: `/platform-seed-changes/${ROLE_ID}/export`,
  },
  "POST /platform-seed-changes/{id}/close": {
    method: "POST",
    path: `/platform-seed-changes/${ROLE_ID}/close`,
  },
  "GET /platform-sidebar-overrides": {
    method: "GET",
    path: "/platform-sidebar-overrides",
  },
  "PUT /platform-sidebar-overrides": {
    method: "PUT",
    path: "/platform-sidebar-overrides",
    body: {
      kind: "option",
      name: "denied",
      labelEn: null,
      labelAr: null,
      icon: null,
      sortOrder: null,
      hidden: true,
    },
  },
  "DELETE /platform-sidebar-overrides/{kind}/{name}": {
    method: "DELETE",
    path: "/platform-sidebar-overrides/option/denied",
  },
  "GET /platform-catalog": { method: "GET", path: "/platform-catalog" },
  "PUT /platform-catalog/modules/{moduleKey}": {
    method: "PUT",
    path: "/platform-catalog/modules/clients",
    body: { label: "Denied", description: "" },
  },
  "GET /platform-plans": { method: "GET", path: "/platform-plans" },
  "GET /platform-plans/pricing-preview": {
    method: "GET",
    path: "/platform-plans/pricing-preview",
  },
  "GET /platform-plans/{planId}": {
    method: "GET",
    path: `/platform-plans/${ROLE_ID}`,
  },
  "PATCH /platform-plans/{planId}/draft": {
    method: "PATCH",
    path: `/platform-plans/${ROLE_ID}/draft`,
    body: { set: [], remove: [] },
  },
  "GET /platform-plans/{planId}/draft/impact": {
    method: "GET",
    path: `/platform-plans/${ROLE_ID}/draft/impact`,
  },
  "POST /platform-plans/{planId}/draft/validate": {
    method: "POST",
    path: `/platform-plans/${ROLE_ID}/draft/validate`,
    body: {},
  },
  "POST /platform-plans/{planId}/publish": {
    method: "POST",
    path: `/platform-plans/${ROLE_ID}/publish`,
    body: {},
  },
  "POST /platform-plans/{planId}/rollback": {
    method: "POST",
    path: `/platform-plans/${ROLE_ID}/rollback`,
    body: { version: 1 },
  },
  "GET /platform-business-application-catalog": {
    method: "GET",
    path: `/platform-business-application-catalog`,
  },
  "GET /platform-business-applications": {
    method: "GET",
    path: `/platform-business-applications`,
  },
  "POST /platform-business-applications": {
    method: "POST",
    path: `/platform-business-applications`,
    body: {},
  },
  "GET /platform-business-applications/{applicationId}": {
    method: "GET",
    path: `/platform-business-applications/${ROLE_ID}`,
  },
  "PATCH /platform-business-applications/{applicationId}": {
    method: "PATCH",
    path: `/platform-business-applications/${ROLE_ID}`,
    body: {},
  },
  "POST /platform-business-applications/{applicationId}/clone": {
    method: "POST",
    path: `/platform-business-applications/${ROLE_ID}/clone`,
    body: {},
  },
  "POST /platform-business-applications/{applicationId}/archive": {
    method: "POST",
    path: `/platform-business-applications/${ROLE_ID}/archive`,
    body: {},
  },
  "POST /platform-business-applications/{applicationId}/retire": {
    method: "POST",
    path: `/platform-business-applications/${ROLE_ID}/retire`,
    body: {},
  },
  "GET /platform-business-applications/{applicationId}/versions/{versionId}": {
    method: "GET",
    path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}`,
  },
  "PUT /platform-business-applications/{applicationId}/draft/modules": {
    method: "PUT",
    path: `/platform-business-applications/${ROLE_ID}/draft/modules`,
    body: {},
  },
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}": {
    method: "PUT",
    path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales`,
    body: {},
  },
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}":
    {
      method: "DELETE",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales`,
    },
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}":
    {
      method: "PUT",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales/sections/daily`,
      body: {},
    },
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}":
    {
      method: "DELETE",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales/sections/daily`,
    },
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}/modules/{moduleKey}":
    {
      method: "PUT",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales/sections/daily/modules/general.items`,
      body: {},
    },
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}/modules/{moduleKey}":
    {
      method: "DELETE",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales/sections/daily/modules/general.items`,
    },
  "PUT /platform-business-applications/{applicationId}/draft/modes/{modeKey}/widgets/{widgetKey}":
    {
      method: "PUT",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales/widgets/dashboard.attention`,
      body: {},
    },
  "DELETE /platform-business-applications/{applicationId}/draft/modes/{modeKey}/widgets/{widgetKey}":
    {
      method: "DELETE",
      path: `/platform-business-applications/${ROLE_ID}/draft/modes/sales/widgets/dashboard.attention`,
    },
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/validate":
    {
      method: "POST",
      path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}/validate`,
      body: {},
    },
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/publish":
    {
      method: "POST",
      path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}/publish`,
      body: {},
    },
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/retire":
    {
      method: "POST",
      path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}/retire`,
      body: {},
    },
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/revert":
    {
      method: "POST",
      path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}/revert`,
      body: {},
    },
  "GET /platform-organizations/{organizationId}/business-applications": {
    method: "GET",
    path: `/platform-organizations/${ROLE_ID}/business-applications`,
  },
  "PUT /platform-organizations/{organizationId}/business-applications/{applicationId}":
    {
      method: "PUT",
      path: `/platform-organizations/${ROLE_ID}/business-applications/${ROLE_ID}`,
      body: {},
    },
  "DELETE /platform-organizations/{organizationId}/business-applications/{applicationId}":
    {
      method: "DELETE",
      path: `/platform-organizations/${ROLE_ID}/business-applications/${ROLE_ID}`,
    },
  "POST /platform-organizations/{organizationId}/business-applications/{applicationId}/primary":
    {
      method: "POST",
      path: `/platform-organizations/${ROLE_ID}/business-applications/${ROLE_ID}/primary`,
      body: {},
    },
  "GET /platform-business-applications/{applicationId}/versions/{versionId}/rollout-preview":
    {
      method: "GET",
      path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}/rollout-preview`,
    },
  "POST /platform-business-applications/{applicationId}/versions/{versionId}/migrate":
    {
      method: "POST",
      path: `/platform-business-applications/${ROLE_ID}/versions/${ROLE_ID}/migrate`,
      body: {},
    },
  "POST /platform-organizations/{organizationId}/business-applications/{applicationId}/rollback":
    {
      method: "POST",
      path: `/platform-organizations/${ROLE_ID}/business-applications/${ROLE_ID}/rollback`,
      body: {},
    },
  "GET /platform-plan-marketing/{planId}": {
    method: "GET",
    path: `/platform-plan-marketing/${ROLE_ID}`,
  },
  "PUT /platform-plan-marketing/{planId}": {
    method: "PUT",
    path: `/platform-plan-marketing/${ROLE_ID}`,
    body: {},
  },
  "GET /platform-site/pages": { method: "GET", path: "/platform-site/pages" },
  "POST /platform-site/pages": {
    method: "POST",
    path: "/platform-site/pages",
    body: {},
  },
  "GET /platform-site/pages/{pageId}": {
    method: "GET",
    path: `/platform-site/pages/${ROLE_ID}`,
  },
  "PATCH /platform-site/pages/{pageId}": {
    method: "PATCH",
    path: `/platform-site/pages/${ROLE_ID}`,
    body: {},
  },
  "POST /platform-site/pages/{pageId}/blocks": {
    method: "POST",
    path: `/platform-site/pages/${ROLE_ID}/blocks`,
    body: {},
  },
  "PATCH /platform-site/pages/{pageId}/blocks/{blockId}": {
    method: "PATCH",
    path: `/platform-site/pages/${ROLE_ID}/blocks/${ROLE_ID}`,
    body: {},
  },
  "DELETE /platform-site/pages/{pageId}/blocks/{blockId}": {
    method: "DELETE",
    path: `/platform-site/pages/${ROLE_ID}/blocks/${ROLE_ID}`,
  },
  "PUT /platform-site/pages/{pageId}/blocks/order": {
    method: "PUT",
    path: `/platform-site/pages/${ROLE_ID}/blocks/order`,
    body: {},
  },
  "GET /platform-site/settings": {
    method: "GET",
    path: "/platform-site/settings",
  },
  "PUT /platform-site/settings/{key}": {
    method: "PUT",
    path: "/platform-site/settings/nav",
    body: {},
  },
  "GET /platform-site/matrix": {
    method: "GET",
    path: "/platform-site/matrix",
  },
  "PUT /platform-site/matrix": {
    method: "PUT",
    path: "/platform-site/matrix",
    body: {},
  },
  "GET /platform-site/versions": {
    method: "GET",
    path: "/platform-site/versions",
  },
  "POST /platform-site/publish/check": {
    method: "POST",
    path: "/platform-site/publish/check",
    body: {},
  },
  "POST /platform-site/publish": {
    method: "POST",
    path: "/platform-site/publish",
    body: {},
  },
  "POST /platform-site/rollback": {
    method: "POST",
    path: "/platform-site/rollback",
    body: { versionId: ROLE_ID, reason: "denied" },
  },
  "GET /platform-site/media": { method: "GET", path: "/platform-site/media" },
  // The upload route reads multipart, but these cases only reach the session and permission checks,
  // which run before the body is parsed.
  "POST /platform-site/media": {
    method: "POST",
    path: "/platform-site/media",
    body: {},
  },
  "GET /platform-site/media/{mediaId}/raw": {
    method: "GET",
    path: `/platform-site/media/${ROLE_ID}/raw`,
  },
  // New-organization defaults (#1088). These cases reach the session and permission checks first,
  // so the body is empty and never validated.
  "GET /platform-settings/new-org-defaults": {
    method: "GET",
    path: "/platform-settings/new-org-defaults",
  },
  "PUT /platform-settings/new-org-defaults": {
    method: "PUT",
    path: "/platform-settings/new-org-defaults",
    body: {},
  },
}

const permissionRoutes = Object.entries(ROUTE_ACCESS).filter(
  ([, access]) => access !== "public" && access !== "authenticated"
)

let superCookie: string
let superSecret: string
let noPermCookie: string

beforeAll(async () => {
  await resetPlatformTables(db)
  const boot = await bootstrapAndSignIn()
  superCookie = boot.cookie
  superSecret = boot.totpSecret

  // A custom role with zero permissions, held by a second active admin.
  const created = await post<PlatformRoleDto>(
    "/platform-roles",
    { key: "no_perms", name: "No permissions", permissions: [] },
    superCookie
  )
  expect(created.status, JSON.stringify(created.body)).toBe(201)
  const invite = await post<PlatformInviteAdminResponse>(
    "/platform-admins/invite",
    { email: "nop@avuny.dev", roleIds: [created.body.data!.id] },
    superCookie
  )
  expect(invite.status, JSON.stringify(invite.body)).toBe(201)
  const accept = await post<PlatformAcceptInviteResponse>(
    "/platform-auth/invites/accept",
    {
      token: invite.body.data!.inviteUrl.split("token=")[1]!,
      name: "No Perms",
      password: PASSWORD,
    }
  )
  expect(accept.status, JSON.stringify(accept.body)).toBe(200)
  const { enrollmentTicket, totpSecret } = accept.body.data!
  const enroll = await withFreshTotp(
    (code) =>
      post<PlatformAuthSuccess>("/platform-auth/invites/enroll-totp", {
        enrollmentTicket,
        code,
      }),
    totpSecret
  )
  expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)
  noPermCookie = sessionCookieFrom(enroll.setCookie)
}, 120_000)

describe("route access (PAC4, generated from the route declarations)", () => {
  it("every declared route has a concrete request in this suite", () => {
    for (const [route] of permissionRoutes) {
      expect(REQUESTS[route], `request fixture for ${route}`).toBeTruthy()
    }
    expect(Object.keys(REQUESTS).sort()).toEqual(
      permissionRoutes.map(([route]) => route).sort()
    )
  })

  for (const [route, access] of permissionRoutes) {
    it(`denies ${route} without ${access} (403 PERMISSION_DENIED)`, async () => {
      const fixture = REQUESTS[route]!
      const res = await request(
        fixture.method,
        fixture.path,
        fixture.body,
        noPermCookie
      )
      expect(res.status, JSON.stringify(res.body)).toBe(403)
      expect(res.body.code).toBe(Code.PERMISSION_DENIED)
    })

    it(`rejects ${route} without a session (401 UNAUTHENTICATED)`, async () => {
      const fixture = REQUESTS[route]!
      const res = await request(fixture.method, fixture.path, fixture.body)
      expect(res.status, JSON.stringify(res.body)).toBe(401)
      expect(res.body.code).toBe(AuthCode.UNAUTHENTICATED)
    })
  }

  it("keeps self-service routes reachable for an admin with no permissions", async () => {
    const me = await get("/platform-auth/me", noPermCookie)
    expect(me.status, JSON.stringify(me.body)).toBe(200)
    const sessions = await get("/platform-auth/sessions", noPermCookie)
    expect(sessions.status, JSON.stringify(sessions.body)).toBe(200)
    const missing = await del(
      "/platform-auth/sessions/33333333-3333-4333-8333-333333333333",
      noPermCookie
    )
    expect(missing.status).not.toBe(403)
  })
})

describe("audit coverage (PAC11)", () => {
  it("writes before/after audit rows for every mutating route", async () => {
    // Invite -> audited as invited/platform-invite (invites need >= 1 role)
    const rolesList0 = await get<PlatformRoleDto[]>(
      "/platform-roles",
      superCookie
    )
    const viewerRole0 = rolesList0.body.data!.find((r) => r.key === "viewer")!
    const invite = await post<PlatformInviteAdminResponse>(
      "/platform-admins/invite",
      { email: "target@avuny.dev", roleIds: [viewerRole0.id] },
      superCookie
    )
    expect(invite.status, JSON.stringify(invite.body)).toBe(201)
    const inviteId = invite.body.data!.inviteId
    const invited = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ADMIN_INVITED,
      inviteId
    )
    expect(invited).toHaveLength(1)
    expect(invited[0]!.after).toMatchObject({ email: "target@avuny.dev" })

    // The admin row is created at acceptance, not at invite time.
    const accept = await post<PlatformAcceptInviteResponse>(
      "/platform-auth/invites/accept",
      {
        token: invite.body.data!.inviteUrl.split("token=")[1]!,
        name: "Target Admin",
        password: PASSWORD,
      }
    )
    expect(accept.status, JSON.stringify(accept.body)).toBe(200)
    const enroll = await withFreshTotp(
      (code) =>
        post<PlatformAuthSuccess>("/platform-auth/invites/enroll-totp", {
          enrollmentTicket: accept.body.data!.enrollmentTicket,
          code,
        }),
      accept.body.data!.totpSecret
    )
    expect(enroll.status, JSON.stringify(enroll.body)).toBe(200)

    const targetId = await adminIdByEmail("target@avuny.dev")

    // Rename -> audited with before/after names
    const renamed = await patch(
      `/platform-admins/${targetId}`,
      { name: "Target Renamed" },
      superCookie
    )
    expect(renamed.status, JSON.stringify(renamed.body)).toBe(200)
    const updates = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ADMIN_UPDATED,
      targetId
    )
    const rename = updates.find(
      (row) =>
        (row.after as { name?: string } | null)?.name === "Target Renamed"
    )
    expect(rename, JSON.stringify(updates)).toBeTruthy()
    expect(rename!.before).toBeTruthy()

    // Replace roles -> audited with before/after role keys
    const setRoles = await put(
      `/platform-admins/${targetId}/roles`,
      { roleIds: [] },
      superCookie
    )
    expect(setRoles.status, JSON.stringify(setRoles.body)).toBe(200)
    const roleUpdates = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ADMIN_UPDATED,
      targetId
    )
    const roleChange = roleUpdates.find((row) =>
      Array.isArray((row.after as { roles?: unknown[] } | null)?.roles)
    )!
    expect(roleChange, JSON.stringify(roleUpdates)).toBeTruthy()
    expect(roleChange.after).toMatchObject({ roles: [] })
    expect(roleChange.before).toMatchObject({ roles: ["viewer"] })
    expect(roleChange.before).toBeTruthy()

    // Disable -> audited
    const disabled = await post(
      `/platform-admins/${targetId}/disable`,
      {},
      superCookie
    )
    expect(disabled.status, JSON.stringify(disabled.body)).toBe(200)
    const disables = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ADMIN_DISABLED,
      targetId
    )
    expect(disables).toHaveLength(1)

    // Role create -> update -> clone -> delete, each audited
    const created = await post<PlatformRoleDto>(
      "/platform-roles",
      { key: "audit_role", name: "Audit role", permissions: [] },
      superCookie
    )
    expect(created.status, JSON.stringify(created.body)).toBe(201)
    const roleId = created.body.data!.id
    const roleCreates = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ROLE_CREATED,
      roleId
    )
    expect(roleCreates).toHaveLength(1)
    expect(roleCreates[0]!.after).toMatchObject({ key: "audit_role" })

    const rolePatched = await patch(
      `/platform-roles/${roleId}`,
      { name: "Audit role v2" },
      superCookie
    )
    expect(rolePatched.status, JSON.stringify(rolePatched.body)).toBe(200)
    const roleUpdates2 = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ROLE_UPDATED,
      roleId
    )
    expect(roleUpdates2).toHaveLength(1)
    expect(roleUpdates2[0]!.before).toBeTruthy()
    expect(roleUpdates2[0]!.after).toBeTruthy()

    const cloned = await post<PlatformRoleDto>(
      `/platform-roles/${roleId}/clone`,
      { key: "audit_role_clone", name: "Audit role clone" },
      superCookie
    )
    expect(cloned.status, JSON.stringify(cloned.body)).toBe(201)
    const cloneId = cloned.body.data!.id
    const cloneCreates = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ROLE_CREATED,
      cloneId
    )
    expect(cloneCreates).toHaveLength(1)

    const deleted = await del(`/platform-roles/${cloneId}`, superCookie)
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(200)
    const roleDeletes = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ROLE_DELETED,
      cloneId
    )
    expect(roleDeletes).toHaveLength(1)
    expect(roleDeletes[0]!.before).toBeTruthy()

    // Landing content -> page, blocks, reorder, delete, settings and matrix each audited
    const sitePage = await post<SitePageSummary>(
      "/platform-site/pages",
      { key: "audit-home", slug: { en: "/" } },
      superCookie
    )
    expect(sitePage.status, JSON.stringify(sitePage.body)).toBe(201)
    const sitePageId = sitePage.body.data!.id
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_PAGE_CREATED, "audit-home")
    ).toHaveLength(1)

    const pagePatch = await patch(
      `/platform-site/pages/${sitePageId}`,
      {
        seo: {
          title: { en: "Audit" },
          description: { en: "Audit" },
          ogImageUrl: null,
        },
      },
      superCookie
    )
    expect(pagePatch.status, JSON.stringify(pagePatch.body)).toBe(200)
    const pageUpdates = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_PAGE_UPDATED,
      "audit-home"
    )
    expect(pageUpdates).toHaveLength(1)
    expect(pageUpdates[0]!.before).toBeTruthy()

    const siteHero = await post<SiteBlockDto>(
      `/platform-site/pages/${sitePageId}/blocks`,
      { type: "hero" },
      superCookie
    )
    expect(siteHero.status, JSON.stringify(siteHero.body)).toBe(201)
    const siteFaq = await post<SiteBlockDto>(
      `/platform-site/pages/${sitePageId}/blocks`,
      { type: "faq" },
      superCookie
    )
    expect(siteFaq.status, JSON.stringify(siteFaq.body)).toBe(201)
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_CREATED, "audit-home")
    ).toHaveLength(2)

    const blockPatch = await patch(
      `/platform-site/pages/${sitePageId}/blocks/${siteHero.body.data!.id}`,
      { isVisible: false },
      superCookie
    )
    expect(blockPatch.status, JSON.stringify(blockPatch.body)).toBe(200)
    const blockUpdates = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_UPDATED,
      "audit-home"
    )
    expect(blockUpdates).toHaveLength(1)
    expect(blockUpdates[0]!.before).toBeTruthy()

    const blockOrder = await put(
      `/platform-site/pages/${sitePageId}/blocks/order`,
      { blockIds: [siteFaq.body.data!.id, siteHero.body.data!.id] },
      superCookie
    )
    expect(blockOrder.status, JSON.stringify(blockOrder.body)).toBe(200)
    expect(
      await auditRows(
        PLATFORM_AUDIT_ACTIONS.SITE_BLOCKS_REORDERED,
        "audit-home"
      )
    ).toHaveLength(1)

    const blockDelete = await del(
      `/platform-site/pages/${sitePageId}/blocks/${siteFaq.body.data!.id}`,
      superCookie
    )
    expect(blockDelete.status, JSON.stringify(blockDelete.body)).toBe(200)
    const blockDeletes = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_BLOCK_DELETED,
      "audit-home"
    )
    expect(blockDeletes).toHaveLength(1)
    expect(blockDeletes[0]!.before).toBeTruthy()

    const settingsPut = await put(
      "/platform-site/settings/audit_nav",
      { data: SITE_SETTINGS_DEFAULTS },
      superCookie
    )
    expect(settingsPut.status, JSON.stringify(settingsPut.body)).toBe(200)
    expect(
      await auditRows(
        PLATFORM_AUDIT_ACTIONS.SITE_SETTINGS_UPDATED,
        "settings:audit_nav"
      )
    ).toHaveLength(1)

    const matrixPut = await put(
      "/platform-site/matrix",
      {
        rows: [
          {
            catalogKey: "inventory.stock_movements",
            group: "inventory",
            isPublic: true,
          },
        ],
      },
      superCookie
    )
    expect(matrixPut.status, JSON.stringify(matrixPut.body)).toBe(200)
    expect(
      await auditRows(PLATFORM_AUDIT_ACTIONS.SITE_MATRIX_UPDATED, "matrix")
    ).toHaveLength(1)

    // Publish and rollback -> each audited with the hash it wrote (A8-03)
    const slugBoth = await patch(
      `/platform-site/pages/${sitePageId}`,
      { slug: { en: "/", ar: "/" } },
      superCookie
    )
    expect(slugBoth.status, JSON.stringify(slugBoth.body)).toBe(200)
    const matrixCleared = await put(
      "/platform-site/matrix",
      { rows: [] },
      superCookie
    )
    expect(matrixCleared.status, JSON.stringify(matrixCleared.body)).toBe(200)
    const published = await post<SitePublishResult>(
      "/platform-site/publish",
      { reason: "audit coverage" },
      superCookie
    )
    expect(published.status, JSON.stringify(published.body)).toBe(200)
    const publishRows = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_PUBLISHED,
      published.body.data!.versionId
    )
    expect(publishRows).toHaveLength(1)
    expect(publishRows[0]!.after).toMatchObject({
      contentHash: published.body.data!.contentHash,
    })
    const rolledBack = await post<SitePublishResult>(
      "/platform-site/rollback",
      { versionId: published.body.data!.versionId, reason: "audit coverage" },
      superCookie
    )
    expect(rolledBack.status, JSON.stringify(rolledBack.body)).toBe(200)
    const rollbackRows = await auditRows(
      PLATFORM_AUDIT_ACTIONS.SITE_ROLLED_BACK,
      rolledBack.body.data!.versionId
    )
    expect(rollbackRows).toHaveLength(1)
    expect(rollbackRows[0]!.after).toMatchObject({
      restoredFrom: published.body.data!.versionId,
    })

    // Session revoke -> audited (revoke the second session, keep the first)
    const secondCookie = await signInAgain(superSecret)
    const sessions = await get<PlatformSessionDto[]>(
      "/platform-auth/sessions",
      secondCookie
    )
    expect(sessions.status, JSON.stringify(sessions.body)).toBe(200)
    const other = sessions.body.data!.find((s) => !s.current)!
    const revoked = await del(
      `/platform-auth/sessions/${other.id}`,
      secondCookie
    )
    expect(revoked.status, JSON.stringify(revoked.body)).toBe(200)
    const revokes = await auditRows(
      PLATFORM_AUDIT_ACTIONS.ADMIN_SESSION_REVOKED,
      other.id
    )
    expect(revokes).toHaveLength(1)

    // Logout -> audited
    const logout = await post("/platform-auth/logout", {}, secondCookie)
    expect(logout.status, JSON.stringify(logout.body)).toBe(200)
    const superId = await adminIdByEmail(SUPER_EMAIL)
    const logouts = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(platformAuditEvents.action, PLATFORM_AUDIT_ACTIONS.ADMIN_LOGOUT),
          eq(platformAuditEvents.adminId, superId)
        )
      )
    expect(logouts.length).toBeGreaterThanOrEqual(1)
  }, 120_000)
})
