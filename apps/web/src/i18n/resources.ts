import {
  accountingTranslationsAr,
  accountingTranslationsEn,
} from "@avuny/contracts/accounting"
import {
  activityTranslationsAr,
  activityTranslationsEn,
} from "@avuny/contracts/activity"
import {
  assemblyCostTypeTranslationsAr,
  assemblyCostTypeTranslationsEn,
} from "@avuny/contracts/assembly-cost-type"
import {
  assemblyOrderTranslationsAr,
  assemblyOrderTranslationsEn,
} from "@avuny/contracts/assembly-order"
import {
  attachmentTranslationsAr,
  attachmentTranslationsEn,
} from "@avuny/contracts/attachment"
import {
  attendanceTranslationsAr,
  attendanceTranslationsEn,
} from "@avuny/contracts/attendance"
import {
  batchTranslationsAr,
  batchTranslationsEn,
} from "@avuny/contracts/batch"
import {
  billOfMaterialsTranslationsAr,
  billOfMaterialsTranslationsEn,
} from "@avuny/contracts/bill-of-materials"
import {
  campaignTranslationsAr,
  campaignTranslationsEn,
} from "@avuny/contracts/campaign"
import {
  commonTranslationsAr,
  commonTranslationsEn,
} from "@avuny/contracts/common"
import { leadTranslationsAr, leadTranslationsEn } from "@avuny/contracts/lead"
import {
  customerPaymentTranslationsAr,
  customerPaymentTranslationsEn,
} from "@avuny/contracts/customer-payment"
import {
  dashboardTranslationsAr,
  dashboardTranslationsEn,
} from "@avuny/contracts/dashboard"
import {
  dataExchangeTranslationsAr,
  dataExchangeTranslationsEn,
} from "@avuny/contracts/data-exchange"
import {
  emailTranslationsAr,
  emailTranslationsEn,
} from "@avuny/contracts/email"
import {
  employeeTranslationsAr,
  employeeTranslationsEn,
} from "@avuny/contracts/employee"
import {
  expensesTranslationsAr,
  expensesTranslationsEn,
} from "@avuny/contracts/expenses"
import {
  inventoryAdjustmentTranslationsAr,
  inventoryAdjustmentTranslationsEn,
} from "@avuny/contracts/inventory-adjustment"
import {
  inventoryCostingTranslationsAr,
  inventoryCostingTranslationsEn,
} from "@avuny/contracts/inventory-costing"
import {
  inventoryTransferTranslationsAr,
  inventoryTransferTranslationsEn,
} from "@avuny/contracts/inventory-transfer"
import { itemTranslationsAr, itemTranslationsEn } from "@avuny/contracts/item"
import {
  itemCategoryTranslationsAr,
  itemCategoryTranslationsEn,
} from "@avuny/contracts/item-category"
import {
  leaveTranslationsAr,
  leaveTranslationsEn,
} from "@avuny/contracts/leave"
import {
  onboardingTranslationsAr,
  onboardingTranslationsEn,
} from "@avuny/contracts/onboarding"
import {
  opportunityTranslationsAr,
  opportunityTranslationsEn,
} from "@avuny/contracts/opportunity"
import {
  orgStructureTranslationsAr,
  orgStructureTranslationsEn,
} from "@avuny/contracts/org-structure"
import {
  organizationTranslationsAr,
  organizationTranslationsEn,
} from "@avuny/contracts/organization"
import {
  organizationInvitationTranslationsAr,
  organizationInvitationTranslationsEn,
} from "@avuny/contracts/organization-invitation"
import {
  organizationUserTranslationsAr,
  organizationUserTranslationsEn,
} from "@avuny/contracts/organization-user"
import {
  partyTranslationsAr,
  partyTranslationsEn,
} from "@avuny/contracts/party"
import {
  paymentTermTranslationsAr,
  paymentTermTranslationsEn,
} from "@avuny/contracts/payment-term"
import {
  performanceTranslationsAr,
  performanceTranslationsEn,
} from "@avuny/contracts/performance"
import {
  posSaleTranslationsAr,
  posSaleTranslationsEn,
} from "@avuny/contracts/pos-sale"
import {
  purchaseOrderTranslationsAr,
  purchaseOrderTranslationsEn,
} from "@avuny/contracts/purchase-order"
import {
  purchaseReceiptTranslationsAr,
  purchaseReceiptTranslationsEn,
} from "@avuny/contracts/purchase-receipt"
import {
  purchaseReturnTranslationsAr,
  purchaseReturnTranslationsEn,
} from "@avuny/contracts/purchase-return"
import {
  purchaseShipmentTranslationsAr,
  purchaseShipmentTranslationsEn,
} from "@avuny/contracts/purchase-shipment"
import {
  recruitmentTranslationsAr,
  recruitmentTranslationsEn,
} from "@avuny/contracts/recruitment"
import {
  reportsTranslationsAr,
  reportsTranslationsEn,
} from "@avuny/contracts/reports"
import { roleTranslationsAr, roleTranslationsEn } from "@avuny/contracts/role"
import {
  salesCreditNoteTranslationsAr,
  salesCreditNoteTranslationsEn,
} from "@avuny/contracts/sales-credit-note"
import {
  salesDeliveryTranslationsAr,
  salesDeliveryTranslationsEn,
} from "@avuny/contracts/sales-delivery"
import {
  salesInvoiceTranslationsAr,
  salesInvoiceTranslationsEn,
} from "@avuny/contracts/sales-invoice"
import {
  salesOrderTranslationsAr,
  salesOrderTranslationsEn,
} from "@avuny/contracts/sales-order"
import {
  salesReturnTranslationsAr,
  salesReturnTranslationsEn,
} from "@avuny/contracts/sales-return"
import {
  selfServiceTranslationsAr,
  selfServiceTranslationsEn,
} from "@avuny/contracts/self-service"
import {
  stockMovementTranslationsAr,
  stockMovementTranslationsEn,
} from "@avuny/contracts/stock-movement"
import {
  supplierCreditNoteTranslationsAr,
  supplierCreditNoteTranslationsEn,
} from "@avuny/contracts/supplier-credit-note"
import { syncTranslationsAr, syncTranslationsEn } from "@avuny/contracts/sync"
import { taxTranslationsAr, taxTranslationsEn } from "@avuny/contracts/tax"
import {
  trainingTranslationsAr,
  trainingTranslationsEn,
} from "@avuny/contracts/training"
import { unitTranslationsAr, unitTranslationsEn } from "@avuny/contracts/unit"
import {
  unitCollectionTranslationsAr,
  unitCollectionTranslationsEn,
} from "@avuny/contracts/unit-collection"
import {
  unitConversionTranslationsAr,
  unitConversionTranslationsEn,
} from "@avuny/contracts/unit-conversion"
import { userTranslationsAr, userTranslationsEn } from "@avuny/contracts/user"
import {
  vendorBillTranslationsAr,
  vendorBillTranslationsEn,
} from "@avuny/contracts/vendor-bill"
import {
  vendorPaymentTranslationsAr,
  vendorPaymentTranslationsEn,
} from "@avuny/contracts/vendor-payment"
import {
  warehouseTranslationsAr,
  warehouseTranslationsEn,
} from "@avuny/contracts/warehouse"
import {
  warehouseLocationTranslationsAr,
  warehouseLocationTranslationsEn,
} from "@avuny/contracts/warehouse-location"
import {
  workspaceTranslationsAr,
  workspaceTranslationsEn,
} from "@avuny/contracts/navigation"
import {
  operationalBranchTranslationsAr,
  operationalBranchTranslationsEn,
} from "@avuny/contracts/operational-branch"

export const resources = {
  en: {
    accounting: accountingTranslationsEn,
    activity: activityTranslationsEn,
    "assembly-cost-type": assemblyCostTypeTranslationsEn,
    "assembly-order": assemblyOrderTranslationsEn,
    attachment: attachmentTranslationsEn,
    attendance: attendanceTranslationsEn,
    batch: batchTranslationsEn,
    "bill-of-materials": billOfMaterialsTranslationsEn,
    campaign: campaignTranslationsEn,
    common: commonTranslationsEn,
    crm: leadTranslationsEn,
    "customer-payment": customerPaymentTranslationsEn,
    dashboard: dashboardTranslationsEn,
    "data-exchange": dataExchangeTranslationsEn,
    email: emailTranslationsEn,
    employee: employeeTranslationsEn,
    expenses: expensesTranslationsEn,
    "inventory-adjustment": inventoryAdjustmentTranslationsEn,
    "inventory-costing": inventoryCostingTranslationsEn,
    "inventory-transfer": inventoryTransferTranslationsEn,
    item: itemTranslationsEn,
    "item-category": itemCategoryTranslationsEn,
    lead: leadTranslationsEn,
    leave: leaveTranslationsEn,
    onboarding: onboardingTranslationsEn,
    opportunity: opportunityTranslationsEn,
    "org-structure": orgStructureTranslationsEn,
    organization: organizationTranslationsEn,
    "organization-invitation": organizationInvitationTranslationsEn,
    "organization-user": organizationUserTranslationsEn,
    party: partyTranslationsEn,
    "payment-term": paymentTermTranslationsEn,
    performance: performanceTranslationsEn,
    "pos-sale": posSaleTranslationsEn,
    "purchase-order": purchaseOrderTranslationsEn,
    "purchase-receipt": purchaseReceiptTranslationsEn,
    "purchase-return": purchaseReturnTranslationsEn,
    "purchase-shipment": purchaseShipmentTranslationsEn,
    recruitment: recruitmentTranslationsEn,
    reports: reportsTranslationsEn,
    role: roleTranslationsEn,
    "sales-credit-note": salesCreditNoteTranslationsEn,
    "sales-delivery": salesDeliveryTranslationsEn,
    "sales-invoice": salesInvoiceTranslationsEn,
    "sales-order": salesOrderTranslationsEn,
    "sales-return": salesReturnTranslationsEn,
    "self-service": selfServiceTranslationsEn,
    "stock-movement": stockMovementTranslationsEn,
    "supplier-credit-note": supplierCreditNoteTranslationsEn,
    sync: syncTranslationsEn,
    tax: taxTranslationsEn,
    training: trainingTranslationsEn,
    unit: unitTranslationsEn,
    "unit-collection": unitCollectionTranslationsEn,
    "unit-conversion": unitConversionTranslationsEn,
    user: userTranslationsEn,
    "vendor-bill": vendorBillTranslationsEn,
    "vendor-payment": vendorPaymentTranslationsEn,
    warehouse: warehouseTranslationsEn,
    "warehouse-location": warehouseLocationTranslationsEn,
    "operational-branch": operationalBranchTranslationsEn,
    workspace: workspaceTranslationsEn,
  },
  ar: {
    accounting: accountingTranslationsAr,
    activity: activityTranslationsAr,
    "assembly-cost-type": assemblyCostTypeTranslationsAr,
    "assembly-order": assemblyOrderTranslationsAr,
    attachment: attachmentTranslationsAr,
    attendance: attendanceTranslationsAr,
    batch: batchTranslationsAr,
    "bill-of-materials": billOfMaterialsTranslationsAr,
    campaign: campaignTranslationsAr,
    common: commonTranslationsAr,
    crm: leadTranslationsAr,
    "customer-payment": customerPaymentTranslationsAr,
    dashboard: dashboardTranslationsAr,
    "data-exchange": dataExchangeTranslationsAr,
    email: emailTranslationsAr,
    employee: employeeTranslationsAr,
    expenses: expensesTranslationsAr,
    "inventory-adjustment": inventoryAdjustmentTranslationsAr,
    "inventory-costing": inventoryCostingTranslationsAr,
    "inventory-transfer": inventoryTransferTranslationsAr,
    item: itemTranslationsAr,
    "item-category": itemCategoryTranslationsAr,
    lead: leadTranslationsAr,
    leave: leaveTranslationsAr,
    onboarding: onboardingTranslationsAr,
    opportunity: opportunityTranslationsAr,
    "org-structure": orgStructureTranslationsAr,
    organization: organizationTranslationsAr,
    "organization-invitation": organizationInvitationTranslationsAr,
    "organization-user": organizationUserTranslationsAr,
    party: partyTranslationsAr,
    "payment-term": paymentTermTranslationsAr,
    performance: performanceTranslationsAr,
    "pos-sale": posSaleTranslationsAr,
    "purchase-order": purchaseOrderTranslationsAr,
    "purchase-receipt": purchaseReceiptTranslationsAr,
    "purchase-return": purchaseReturnTranslationsAr,
    "purchase-shipment": purchaseShipmentTranslationsAr,
    recruitment: recruitmentTranslationsAr,
    reports: reportsTranslationsAr,
    role: roleTranslationsAr,
    "sales-credit-note": salesCreditNoteTranslationsAr,
    "sales-delivery": salesDeliveryTranslationsAr,
    "sales-invoice": salesInvoiceTranslationsAr,
    "sales-order": salesOrderTranslationsAr,
    "sales-return": salesReturnTranslationsAr,
    "self-service": selfServiceTranslationsAr,
    "stock-movement": stockMovementTranslationsAr,
    "supplier-credit-note": supplierCreditNoteTranslationsAr,
    sync: syncTranslationsAr,
    tax: taxTranslationsAr,
    training: trainingTranslationsAr,
    unit: unitTranslationsAr,
    "unit-collection": unitCollectionTranslationsAr,
    "unit-conversion": unitConversionTranslationsAr,
    user: userTranslationsAr,
    "vendor-bill": vendorBillTranslationsAr,
    "vendor-payment": vendorPaymentTranslationsAr,
    warehouse: warehouseTranslationsAr,
    "warehouse-location": warehouseLocationTranslationsAr,
    "operational-branch": operationalBranchTranslationsAr,
    workspace: workspaceTranslationsAr,
  },
}

export type Messages = (typeof resources)["en"]
export type Locale = keyof typeof resources
