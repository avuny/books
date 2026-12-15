import type { SidebarOptionName } from "@avuny/contracts"

/**
 * An option is visible when the user holds AT LEAST ONE of these actions on its resource.
 * Ordered by how likely they are to be granted so the gate can short-circuit early.
 * Add actions here if your permission catalog has more (e.g. "export", "manage").
 */
export const SIDEBAR_VISIBILITY_ACTIONS = ["read", "create", "update", "delete"] as const

/**
 * Sidebar option -> permission resource (the part after the colon in `action:resource`).
 * NOTE: the sidebar enum is camelCase, permission resources are kebab-case
 * (e.g. `read:organization-user`). Adjust any entry that differs in your permission catalog.
 */
export const sidebarOptionResources = {

  role: "role",
  item: "item",
  itemCategory: "item-category",
  stockMovement: "stock-movement",
  unit: "unit",
  unitCollection: "unit-collection",
  // invoice: "invoice",
  customer: "customer",
  vendor: "vendor",
  purchaseOrder: "purchase-order",
  salesOrder: "sales-order",
  salesInvoice: "sales-invoice",
  vendorBill: "vendor-bill",
  vendorPayment: "vendor-payment",
  customerPayment: "customer-payment",
  salesCreditNote: "sales-credit-note",
  salesReturn: "sales-return",
  inventoryAdjustment: "inventory-adjustment",
  inventoryTransfer: "inventory-transfer",
  assemblyCostType: "assembly-cost-type",
  assemblyOrder: "assembly-order",
  billOfMaterials: "bill-of-materials",
  warehouse: "warehouse",
  accounting: "accounting",
  taxCode: "tax-code",
  organizationUser: "organization-user",
  // report: "report",
  // receipt: "receipt",
  organizationInvitation: "organization-invitation",
  lead: "lead",
  opportunity: "opportunity",
  crmActivity: "crm-activity",
  campaign: "campaign",
  employee: "employee",
  hrDepartment: "hr-department",
  hrPosition: "hr-position",
  hrAttendance: "hr-attendance",
  hrShift: "hr-shift",
  hrHoliday: "hr-holiday",
  hrLeaveRequest: "hr-leave-request",
  hrLeaveType: "hr-leave-type",
  hrExpenseClaim: "hr-expense-claim",
  hrLoan: "hr-loan",
  hrSelf: "hr-self",
  hrJobOpening: "hr-job-opening",
  hrApplicant: "hr-applicant",
  hrChecklistInstance: "hr-checklist-instance",
  hrFinalSettlement: "hr-final-settlement",
  hrReview: "hr-review",
  hrGoal: "hr-goal",
  hrCourse: "hr-course",
  hrCertification: "hr-certification",
  hrReport: "hr-report",
} as const satisfies Record<SidebarOptionName, string>

export interface SidebarPermissionMapper {
  /** Every `action:resource` key that makes this option visible. Unknown option -> [] (hidden). */
  keysFor(option: string): string[]
}

export function createSidebarPermissionMapper({
  resources = sidebarOptionResources as Record<string, string>,
  actions = SIDEBAR_VISIBILITY_ACTIONS as readonly string[],
}: {
  resources?: Record<string, string>
  actions?: readonly string[]
} = {}): SidebarPermissionMapper {
  return {
    keysFor(option) {
      const resource = resources[option]
      return resource ? actions.map((action) => `${action}:${resource}`) : []
    },
  }
}

export const sidebarPermissionMapper = createSidebarPermissionMapper()
