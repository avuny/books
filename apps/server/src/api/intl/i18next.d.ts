import type accountingEn from "./locales/accounting/en.json"
import type activityEn from "./locales/activity/en.json"
import type adminEn from "./locales/admin/en.json"
import type assemblyCostTypeEn from "./locales/assembly-cost-type/en.json"
import type assemblyOrderEn from "./locales/assembly-order/en.json"
import type attendanceEn from "./locales/attendance/en.json"
import type authEn from "./locales/auth/en.json"
import type batchEn from "./locales/batch/en.json"
import type billOfMaterialsEn from "./locales/bill-of-materials/en.json"
import type campaignEn from "./locales/campaign/en.json"
import type customerPaymentEn from "./locales/customer-payment/en.json"
import type dashboardEn from "./locales/dashboard/en.json"
import type employeeEn from "./locales/employee/en.json"
import type entitlementEn from "./locales/entitlement/en.json"
import type expensesEn from "./locales/expenses/en.json"
import type geoEn from "./locales/geo/en.json"
import type inventoryAdjustmentEn from "./locales/inventory-adjustment/en.json"
import type inventoryCostingEn from "./locales/inventory-costing/en.json"
import type inventoryTransferEn from "./locales/inventory-transfer/en.json"
import type itemEn from "./locales/item/en.json"
import type itemCategoryEn from "./locales/item-category/en.json"
import type leadEn from "./locales/lead/en.json"
import type leaveEn from "./locales/leave/en.json"
import type onboardingEn from "./locales/onboarding/en.json"
import type operationalBranchEn from "./locales/operational-branch/en.json"
import type opportunityEn from "./locales/opportunity/en.json"
import type orgStructureEn from "./locales/org-structure/en.json"
import type organizationEn from "./locales/organization/en.json"
import type organizationInvitationEn from "./locales/organization-invitation/en.json"
import type organizationUserEn from "./locales/organization-user/en.json"
import type otpEn from "./locales/otp/en.json"
import type partyEn from "./locales/party/en.json"
import type paymentTermEn from "./locales/payment-term/en.json"
import type performanceEn from "./locales/performance/en.json"
import type purchaseOrderEn from "./locales/purchase-order/en.json"
import type purchaseReceiptEn from "./locales/purchase-receipt/en.json"
import type purchaseReturnEn from "./locales/purchase-return/en.json"
import type purchaseShipmentEn from "./locales/purchase-shipment/en.json"
import type recruitmentEn from "./locales/recruitment/en.json"
import type reportsEn from "./locales/reports/en.json"
import type roleEn from "./locales/role/en.json"
import type salesCreditNoteEn from "./locales/sales-credit-note/en.json"
import type salesDeliveryEn from "./locales/sales-delivery/en.json"
import type salesInvoiceEn from "./locales/sales-invoice/en.json"
import type salesOrderEn from "./locales/sales-order/en.json"
import type sidebarEn from "./locales/sidebar/en.json"
import type supplierCreditNoteEn from "./locales/supplier-credit-note/en.json"
import type syncEn from "./locales/sync/en.json"
import type taxEn from "./locales/tax/en.json"
import type trainingEn from "./locales/training/en.json"
import type unitEn from "./locales/unit/en.json"
import type unitCollectionEn from "./locales/unit-collection/en.json"
import type unitConversionEn from "./locales/unit-conversion/en.json"
import type usersEn from "./locales/users/en.json"
import type vendorBillEn from "./locales/vendor-bill/en.json"
import type vendorPaymentEn from "./locales/vendor-payment/en.json"
import type warehouseEn from "./locales/warehouse/en.json"
import type warehouseLocationEn from "./locales/warehouse-location/en.json"

type AccountingMessages = typeof accountingEn
type ActivityMessages = typeof activityEn
type AdminMessages = typeof adminEn
type AssemblyCostTypeMessages = typeof assemblyCostTypeEn
type AssemblyOrderMessages = typeof assemblyOrderEn
type AttendanceMessages = typeof attendanceEn
type AuthMessages = typeof authEn
type BatchMessages = typeof batchEn
type BillOfMaterialsMessages = typeof billOfMaterialsEn
type CampaignMessages = typeof campaignEn
type CustomerPaymentMessages = typeof customerPaymentEn
type DashboardMessages = typeof dashboardEn
type EmployeeMessages = typeof employeeEn
type EntitlementMessages = typeof entitlementEn
type ExpensesMessages = typeof expensesEn
type GeoMessages = typeof geoEn
type InventoryAdjustmentMessages = typeof inventoryAdjustmentEn
type InventoryCostingMessages = typeof inventoryCostingEn
type InventoryTransferMessages = typeof inventoryTransferEn
type ItemMessages = typeof itemEn
type ItemCategoryMessages = typeof itemCategoryEn
type LeadMessages = typeof leadEn
type LeaveMessages = typeof leaveEn
type OnboardingMessages = typeof onboardingEn
type OperationalBranchMessages = typeof operationalBranchEn
type OpportunityMessages = typeof opportunityEn
type OrgStructureMessages = typeof orgStructureEn
type OrganizationMessages = typeof organizationEn
type OrganizationInvitationMessages = typeof organizationInvitationEn
type OrganizationUserMessages = typeof organizationUserEn
type OtpMessages = typeof otpEn
type PartyMessages = typeof partyEn
type PaymentTermMessages = typeof paymentTermEn
type PerformanceMessages = typeof performanceEn
type PurchaseOrderMessages = typeof purchaseOrderEn
type PurchaseReceiptMessages = typeof purchaseReceiptEn
type PurchaseReturnMessages = typeof purchaseReturnEn
type PurchaseShipmentMessages = typeof purchaseShipmentEn
type RecruitmentMessages = typeof recruitmentEn
type ReportsMessages = typeof reportsEn
type RoleMessages = typeof roleEn
type SalesCreditNoteMessages = typeof salesCreditNoteEn
type SalesDeliveryMessages = typeof salesDeliveryEn
type SalesInvoiceMessages = typeof salesInvoiceEn
type SalesOrderMessages = typeof salesOrderEn
type SidebarMessages = typeof sidebarEn
type SupplierCreditNoteMessages = typeof supplierCreditNoteEn
type SyncMessages = typeof syncEn
type TaxMessages = typeof taxEn
type TrainingMessages = typeof trainingEn
type UnitMessages = typeof unitEn
type UnitCollectionMessages = typeof unitCollectionEn
type UnitConversionMessages = typeof unitConversionEn
type UsersMessages = typeof usersEn
type VendorBillMessages = typeof vendorBillEn
type VendorPaymentMessages = typeof vendorPaymentEn
type WarehouseMessages = typeof warehouseEn
type WarehouseLocationMessages = typeof warehouseLocationEn

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "otp"
    resources: {
      accounting: AccountingMessages
      activity: ActivityMessages
      admin: AdminMessages
      "assembly-cost-type": AssemblyCostTypeMessages
      assemblyCostType: AssemblyCostTypeMessages
      "assembly-order": AssemblyOrderMessages
      assemblyOrder: AssemblyOrderMessages
      attendance: AttendanceMessages
      auth: AuthMessages
      batch: BatchMessages
      "bill-of-materials": BillOfMaterialsMessages
      billOfMaterials: BillOfMaterialsMessages
      campaign: CampaignMessages
      "customer-payment": CustomerPaymentMessages
      customerPayment: CustomerPaymentMessages
      dashboard: DashboardMessages
      employee: EmployeeMessages
      entitlement: EntitlementMessages
      expenses: ExpensesMessages
      geo: GeoMessages
      "inventory-adjustment": InventoryAdjustmentMessages
      inventoryAdjustment: InventoryAdjustmentMessages
      "inventory-costing": InventoryCostingMessages
      inventoryCosting: InventoryCostingMessages
      "inventory-transfer": InventoryTransferMessages
      inventoryTransfer: InventoryTransferMessages
      item: ItemMessages
      "item-category": ItemCategoryMessages
      itemCategory: ItemCategoryMessages
      lead: LeadMessages
      leave: LeaveMessages
      onboarding: OnboardingMessages
      "operational-branch": OperationalBranchMessages
      operationalBranch: OperationalBranchMessages
      opportunity: OpportunityMessages
      "org-structure": OrgStructureMessages
      orgStructure: OrgStructureMessages
      organization: OrganizationMessages
      "organization-invitation": OrganizationInvitationMessages
      organizationInvitation: OrganizationInvitationMessages
      "organization-user": OrganizationUserMessages
      organizationUser: OrganizationUserMessages
      otp: OtpMessages
      party: PartyMessages
      "payment-term": PaymentTermMessages
      paymentTerm: PaymentTermMessages
      performance: PerformanceMessages
      "purchase-order": PurchaseOrderMessages
      purchaseOrder: PurchaseOrderMessages
      "purchase-receipt": PurchaseReceiptMessages
      purchaseReceipt: PurchaseReceiptMessages
      "purchase-return": PurchaseReturnMessages
      purchaseReturn: PurchaseReturnMessages
      "purchase-shipment": PurchaseShipmentMessages
      purchaseShipment: PurchaseShipmentMessages
      recruitment: RecruitmentMessages
      reports: ReportsMessages
      role: RoleMessages
      "sales-credit-note": SalesCreditNoteMessages
      salesCreditNote: SalesCreditNoteMessages
      "sales-delivery": SalesDeliveryMessages
      salesDelivery: SalesDeliveryMessages
      "sales-invoice": SalesInvoiceMessages
      salesInvoice: SalesInvoiceMessages
      "sales-order": SalesOrderMessages
      salesOrder: SalesOrderMessages
      sidebar: SidebarMessages
      "supplier-credit-note": SupplierCreditNoteMessages
      supplierCreditNote: SupplierCreditNoteMessages
      sync: SyncMessages
      tax: TaxMessages
      training: TrainingMessages
      unit: UnitMessages
      "unit-collection": UnitCollectionMessages
      unitCollection: UnitCollectionMessages
      "unit-conversion": UnitConversionMessages
      unitConversion: UnitConversionMessages
      users: UsersMessages
      "vendor-bill": VendorBillMessages
      vendorBill: VendorBillMessages
      "vendor-payment": VendorPaymentMessages
      vendorPayment: VendorPaymentMessages
      warehouse: WarehouseMessages
      "warehouse-location": WarehouseLocationMessages
      warehouseLocation: WarehouseLocationMessages
    }
  }
}
