import { swaggerUI } from "@hono/swagger-ui"
import { createOpenApiDocumentBody } from "./openapi-document.js"
import { onError } from "./onError.js"
import { dbTimingLog } from "./db-timing.js"

import {
  createOpenAPIRouter,
  requestLogger,
  resolveRequestLanguageMiddleware,
} from "@avuny/hono"
import { requestId } from "hono/request-id"

import healthRoute from "./health.route.js"
import { installRequestLanguage } from "./intl/i18next.js"
import { cors } from "hono/cors"
import { createMultiWarehouseGate } from "./feature-gates.js"
// [codegen:imports:start]
import { accountingRoutes } from "./modules/accounting/index.js"
import { activityRoutes } from "./modules/activity/index.js"
import { adminRoutes } from "./modules/admin/index.js"
import { assemblyCostTypeRoutes } from "./modules/assembly-cost-type/index.js"
import { assemblyOrderRoutes } from "./modules/assembly-order/index.js"
import { attachmentRoutes } from "./modules/attachment/index.js"
import { attendanceRoutes } from "./modules/attendance/index.js"
import { authRoutes } from "./modules/auth/index.js"
import { batchRoutes } from "./modules/batch/index.js"
import { billOfMaterialsRoutes } from "./modules/bill-of-materials/index.js"
import { billingRoutes } from "./modules/billing/index.js"
import { businessApplicationRoutes } from "./modules/business-applications/index.js"
import { campaignRoutes } from "./modules/campaign/index.js"
import { customerPaymentRoutes } from "./modules/customer-payment/index.js"
import { posSaleRoutes } from "./modules/pos-sale/index.js"
import { dashboardRoutes } from "./modules/dashboard/index.js"
import { dataExchangeRoutes } from "./modules/data-exchange/index.js"
import { employeeRoutes } from "./modules/employee/index.js"
import { expensesRoutes } from "./modules/expenses/index.js"
import { geoRoutes } from "./modules/geo/index.js"
import { inventoryAdjustmentRoutes } from "./modules/inventory-adjustment/index.js"
import { inventoryCostingRoutes } from "./modules/inventory-costing/index.js"
import { inventoryTransferRoutes } from "./modules/inventory-transfer/index.js"
import { itemRoutes } from "./modules/item/index.js"
import { itemCategoryRoutes } from "./modules/item-category/index.js"
import { leadRoutes } from "./modules/lead/index.js"
import { navigationRoutes } from "./modules/navigation/index.js"
import { workspaceRoutes } from "./modules/workspace/index.js"
import { leaveRoutes } from "./modules/leave/index.js"
import { onboardingRoutes } from "./modules/onboarding/index.js"
import { performanceRoutes } from "./modules/performance/index.js"
import { opportunityRoutes } from "./modules/opportunity/index.js"
import { orgStructureRoutes } from "./modules/org-structure/index.js"
import { organizationRoutes } from "./modules/organization/index.js"
import { organizationFeatureRoutes } from "./modules/organization-feature/index.js"
import { organizationModuleRoutes } from "./modules/organization-module/index.js"
import { organizationInvitationRoutes } from "./modules/organization-invitation/index.js"
import { organizationUserRoutes } from "./modules/organization-user/index.js"
import { otpRoutes } from "./modules/otp/index.js"
import { partyRoutes } from "./modules/party/index.js"
import { paymentAccountRoutes } from "./modules/payment-account/index.js"
import { paymentTermRoutes } from "./modules/payment-term/index.js"
import { taxRoutes } from "./modules/tax/index.js"
import { purchaseOrderRoutes } from "./modules/purchase-order/index.js"
import { purchaseReceiptRoutes } from "./modules/purchase-receipt/index.js"
import { purchaseReturnRoutes } from "./modules/purchase-return/index.js"
import { purchaseShipmentRoutes } from "./modules/purchase-shipment/index.js"
import { recruitmentRoutes } from "./modules/recruitment/index.js"
import { reportsRoutes } from "./modules/reports/index.js"
import { roleRoutes } from "./modules/role/index.js"
import { salesCreditNoteRoutes } from "./modules/sales-credit-note/index.js"
import { salesDeliveryRoutes } from "./modules/sales-delivery/index.js"
import { salesInvoiceRoutes } from "./modules/sales-invoice/index.js"
import { salesOrderRoutes } from "./modules/sales-order/index.js"
import { salesReturnRoutes } from "./modules/sales-return/index.js"
import { selfServiceRoutes } from "./modules/self-service/index.js"
import { sidebarRoutes } from "./modules/sidebar/index.js"
import { inventoryCostingReportRoutes } from "./modules/inventory-costing/index.js"
import { stockMovementRoutes } from "./modules/stock-movement/index.js"
import { supplierCreditNoteRoutes } from "./modules/supplier-credit-note/index.js"
import { syncRoutes } from "./modules/sync/index.js"
import { trainingRoutes } from "./modules/training/index.js"
import { unitRoutes } from "./modules/unit/index.js"
import { unitCollectionRoutes } from "./modules/unit-collection/index.js"
import { unitConversionRoutes } from "./modules/unit-conversion/index.js"
import { usersRoutes } from "./modules/users/index.js"
import { vendorBillRoutes } from "./modules/vendor-bill/index.js"
import { vendorPaymentRoutes } from "./modules/vendor-payment/index.js"
import { warehouseRoutes } from "./modules/warehouse/index.js"
import { warehouseLocationRoutes } from "./modules/warehouse-location/index.js"
// [codegen:imports:end]
import { config } from "./index.js"
import {
  MODULE_GATE_EXEMPTIONS,
  MODULE_ROUTE_GROUPS,
  createModuleGate,
} from "./module-gate.js"
import { createAccessGate } from "./access-gate.js"
import { registerStockMovementUsageProvider } from "./modules/stock-movement/deps.js"

const APP_NAME = "hono-worker-api"
const APP_VERSION = "1.0.0"
const API_BASE_PATH = "/api"

// Initialize server i18n once at startup. Must be called before any request
// uses trans(). Never call i18n.changeLanguage() after this — it is global and
// races between concurrent requests.
installRequestLanguage()

// The warehouse usage guard answers from the stock-movement provider. It is
// registered here — in the composition root that knows every module — so the
// guard's answers do not depend on an import side effect (#944, Bot-001
// review). The provider is built lazily on first use; registering touches
// no database.
registerStockMovementUsageProvider()

export const app = createOpenAPIRouter().basePath(API_BASE_PATH)

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(
  "*",
  cors({
    origin: (origin) => {
      // Allow any port on localhost during development only.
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

      // Production: require an exact match.
      return config.CORS_ORIGINS.includes(origin) ? origin : ""
    },
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Content-Type",
      "Authorization",
      "X-Organization-Id",
      "X-Requested-With",
      "X-Lang",
      "accept-language",
    ],
    maxAge: 600,
  })
)

app.use(resolveRequestLanguageMiddleware)
app.use(requestId())
app.use(requestLogger())
app.use(dbTimingLog()) // opt-in (DB_TIMING_LOG=1), off by default

// Module gate: one entry per route group in MODULE_ROUTE_GROUPS (module-gate.ts).
for (const [prefix, modules] of Object.entries(MODULE_ROUTE_GROUPS)) {
  const gate = createModuleGate(
    modules,
    undefined,
    MODULE_GATE_EXEMPTIONS[prefix]
  )
  // The switch is read per request, so this file stays free of config reads at load time.
  app.use(`/${prefix}/*`, (c, next) =>
    config.API_MODULE_GATE === "on" ? gate(c, next) : next()
  )
}

// Multi-warehouse (feature-gates.ts). Applies only to creating a physical warehouse.
const multiWarehouseGate = createMultiWarehouseGate()
app.use("/*", (c, next) =>
  config.API_MODULE_GATE === "on" ? multiWarehouseGate(c, next) : next()
)

// Access-state gate (#1087): a restricted (lapsed) organization is read-only — writes
// refuse, reads and export stay open. Not behind the module-gate switch: read-only is
// the subscription state itself, not a rollout flag.
app.use("/*", createAccessGate())

// ── Routes ────────────────────────────────────────────────────────────────────
app.route("/", healthRoute)
// [codegen:routes:start]
app.route("/accounting", accountingRoutes)
app.route("/activity", activityRoutes)
app.route("/admin", adminRoutes)
app.route("/assemblyCostType", assemblyCostTypeRoutes)
app.route("/assemblyOrder", assemblyOrderRoutes)
app.route("/attachment", attachmentRoutes)
app.route("/attendance", attendanceRoutes)
app.route("/auth", authRoutes)
app.route("/batch", batchRoutes)
app.route("/billOfMaterials", billOfMaterialsRoutes)
app.route("/billing", billingRoutes)
app.route("/businessApplications", businessApplicationRoutes)
app.route("/customerPayment", customerPaymentRoutes)
app.route("/dashboard", dashboardRoutes)
app.route("/dataExchange", dataExchangeRoutes)
app.route("/employee", employeeRoutes)
app.route("/expenses", expensesRoutes)
app.route("/geo", geoRoutes)
app.route("/posSale", posSaleRoutes)
app.route("/inventoryAdjustment", inventoryAdjustmentRoutes)
app.route("/inventoryCosting", inventoryCostingRoutes)
app.route("/inventoryTransfer", inventoryTransferRoutes)
app.route("/item", itemRoutes)
app.route("/itemCategory", itemCategoryRoutes)
app.route("/lead", leadRoutes)
app.route("/organizations", navigationRoutes)
// The workspace screen calls GET /api/organizations/{orgId}/workspace. That path is this mount
// plus the route's own "/{orgId}/workspace" (get-workspace.route.ts); nothing is mounted at
// "/workspace", so /api/workspace/{orgId}/workspace answers 404 (#1142). The mount is not the
// generator's default for this module, so scripts/routes.config.json carries the override —
// without it the build-time generator rewrites this mount to /workspace, the OpenAPI document
// and generated client follow, and a server started from committed source 404s the client
// (#1684, guarded by routes-mounts.test.ts).
app.route("/organizations", workspaceRoutes)
app.route("/leave", leaveRoutes)
app.route("/onboarding", onboardingRoutes)
app.route("/performance", performanceRoutes)
app.route("/opportunity", opportunityRoutes)
app.route("/campaign", campaignRoutes)
app.route("/orgStructure", orgStructureRoutes)
app.route("/organizations", organizationRoutes)
app.route("/organizationFeature", organizationFeatureRoutes)
app.route("/organizationModule", organizationModuleRoutes)
app.route("/organization-invitations", organizationInvitationRoutes)
app.route("/organization-users", organizationUserRoutes)
app.route("/otp", otpRoutes)
app.route("/party", partyRoutes)
app.route("/paymentAccount", paymentAccountRoutes)
app.route("/paymentTerm", paymentTermRoutes)
app.route("/tax", taxRoutes)
app.route("/purchaseOrder", purchaseOrderRoutes)
app.route("/purchaseReceipt", purchaseReceiptRoutes)
app.route("/purchaseReturn", purchaseReturnRoutes)
app.route("/purchaseShipment", purchaseShipmentRoutes)
app.route("/recruitment", recruitmentRoutes)
app.route("/reports", reportsRoutes)
app.route("/roles", roleRoutes)
app.route("/salesCreditNote", salesCreditNoteRoutes)
app.route("/salesDelivery", salesDeliveryRoutes)
app.route("/salesInvoice", salesInvoiceRoutes)
app.route("/salesOrder", salesOrderRoutes)
app.route("/salesReturn", salesReturnRoutes)
app.route("/self-service", selfServiceRoutes)
app.route("/sidebar", sidebarRoutes)
app.route("/inventoryCosting", inventoryCostingReportRoutes)
app.route("/stockMovement", stockMovementRoutes)
app.route("/supplierCreditNote", supplierCreditNoteRoutes)
app.route("/sync", syncRoutes)
app.route("/training", trainingRoutes)
app.route("/unit", unitRoutes)
app.route("/unitCollection", unitCollectionRoutes)
app.route("/unitConversion", unitConversionRoutes)
app.route("/users", usersRoutes)
app.route("/vendorBill", vendorBillRoutes)
app.route("/vendorPayment", vendorPaymentRoutes)
app.route("/warehouse", warehouseRoutes)
app.route("/warehouseLocation", warehouseLocationRoutes)
// [codegen:routes:end]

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
// Built once per isolate, not per request (#1641): the document walks 530 paths and serializes
// about 2.4 MB, which cost more CPU than a request is allowed and answered 503 with Cloudflare
// 1102 on v0.8.0. See `openapi-document.ts` for what this does and does not fix.
const openApiDocumentBody = createOpenApiDocumentBody(() =>
  app.getOpenAPIDocument({
    openapi: "3.0.0",
    info: { title: APP_NAME, version: APP_VERSION },
  })
)

app.get("/openapi.json", (c) =>
  c.body(openApiDocumentBody(), 200, { "content-type": "application/json" })
)

app.get("/docs", swaggerUI({ url: `${API_BASE_PATH}/openapi.json` }))
