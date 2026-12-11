import {
  attachmentTranslationsAr,
  attachmentTranslationsEn,
} from "@avuny/contracts/attachment"
import {
  accountingTranslationsAr,
  accountingTranslationsEn,
} from "@avuny/contracts/accounting"
import {
  activityTranslationsAr,
  activityTranslationsEn,
} from "@avuny/contracts/activity"
import {
  assemblyOrderTranslationsAr,
  assemblyOrderTranslationsEn,
} from "@avuny/contracts/assembly-order"
import {
  billOfMaterialsTranslationsAr,
  billOfMaterialsTranslationsEn,
} from "@avuny/contracts/bill-of-materials"
import {
  batchTranslationsAr,
  batchTranslationsEn,
} from "@avuny/contracts/batch"
import {
  campaignTranslationsAr,
  campaignTranslationsEn,
} from "@avuny/contracts/campaign"
import {
  commonTranslationsAr,
  commonTranslationsEn,
} from "@avuny/contracts/common"
import {
  customerPaymentTranslationsAr,
  customerPaymentTranslationsEn,
} from "@avuny/contracts/customer-payment"
import {
  dashboardTranslationsAr,
  dashboardTranslationsEn,
} from "@avuny/contracts/dashboard"
import {
  workspaceTranslationsAr,
  workspaceTranslationsEn,
} from "@avuny/contracts/navigation"
import {
  dataExchangeTranslationsAr,
  dataExchangeTranslationsEn,
} from "@avuny/contracts/data-exchange"
import {
  attendanceTranslationsAr,
  attendanceTranslationsEn,
} from "@avuny/contracts/attendance"
import {
  taxTranslationsAr,
  taxTranslationsEn,
} from "@avuny/contracts/tax"
import {
  employeeTranslationsAr,
  employeeTranslationsEn,
} from "@avuny/contracts/employee"
import {
  expensesTranslationsAr,
  expensesTranslationsEn,
} from "@avuny/contracts/expenses"
import {
  orgStructureTranslationsAr,
  orgStructureTranslationsEn,
} from "@avuny/contracts/org-structure"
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
import {
  assemblyCostTypeTranslationsAr,
  assemblyCostTypeTranslationsEn,
} from "@avuny/contracts/assembly-cost-type"
import { itemTranslationsAr, itemTranslationsEn } from "@avuny/contracts/item"
import {
  itemCategoryTranslationsAr,
  itemCategoryTranslationsEn,
} from "@avuny/contracts/item-category"
import { leadTranslationsAr, leadTranslationsEn } from "@avuny/contracts/lead"
import { leaveTranslationsAr, leaveTranslationsEn } from "@avuny/contracts/leave"
import {
  recruitmentTranslationsAr,
  recruitmentTranslationsEn,
} from "@avuny/contracts/recruitment"
import {
  onboardingTranslationsAr,
  onboardingTranslationsEn,
} from "@avuny/contracts/onboarding"
import {
  performanceTranslationsAr,
  performanceTranslationsEn,
} from "@avuny/contracts/performance"
import {
  trainingTranslationsAr,
  trainingTranslationsEn,
} from "@avuny/contracts/training"
import {
  selfServiceTranslationsAr,
  selfServiceTranslationsEn,
} from "@avuny/contracts/self-service"
import {
  opportunityTranslationsAr,
  opportunityTranslationsEn,
} from "@avuny/contracts/opportunity"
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
  purchaseOrderTranslationsAr,
  purchaseOrderTranslationsEn,
} from "@avuny/contracts/purchase-order"
import {
  purchaseReceiptTranslationsAr,
  purchaseReceiptTranslationsEn,
} from "@avuny/contracts/purchase-receipt"
import {
  purchaseShipmentTranslationsAr,
  purchaseShipmentTranslationsEn,
} from "@avuny/contracts/purchase-shipment"
import {
  purchaseReturnTranslationsAr,
  purchaseReturnTranslationsEn,
} from "@avuny/contracts/purchase-return"
import { roleTranslationsAr, roleTranslationsEn } from "@avuny/contracts/role"
import {
  supplierCreditNoteTranslationsAr,
  supplierCreditNoteTranslationsEn,
} from "@avuny/contracts/supplier-credit-note"
import { posSaleTranslationsAr, posSaleTranslationsEn } from "@avuny/contracts/pos-sale"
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
  stockMovementTranslationsAr,
  stockMovementTranslationsEn,
} from "@avuny/contracts/stock-movement"
import { unitTranslationsAr, unitTranslationsEn } from "@avuny/contracts/unit"
import {
  unitCollectionTranslationsAr,
  unitCollectionTranslationsEn,
} from "@avuny/contracts/unit-collection"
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

export const resources = {
  en: {
    accounting: accountingTranslationsEn,
    activity: activityTranslationsEn,
    batch: batchTranslationsEn,
    campaign: campaignTranslationsEn,
    common: commonTranslationsEn,
    "assembly-cost-type": assemblyCostTypeTranslationsEn,
    "assembly-order": assemblyOrderTranslationsEn,
    "bill-of-materials": billOfMaterialsTranslationsEn,
    "customer-payment": customerPaymentTranslationsEn,
    crm: leadTranslationsEn,
    dashboard: dashboardTranslationsEn,
    workspace: workspaceTranslationsEn,
    "data-exchange": dataExchangeTranslationsEn,
    employee: employeeTranslationsEn,
    expenses: expensesTranslationsEn,
    "org-structure": orgStructureTranslationsEn,
    attendance: attendanceTranslationsEn,
    "inventory-adjustment": inventoryAdjustmentTranslationsEn,
    "inventory-costing": inventoryCostingTranslationsEn,
    "inventory-transfer": inventoryTransferTranslationsEn,
    item: itemTranslationsEn,
    "item-category": itemCategoryTranslationsEn,
    lead: leadTranslationsEn,
    leave: leaveTranslationsEn,
    recruitment: recruitmentTranslationsEn,
    onboarding: onboardingTranslationsEn,
    performance: performanceTranslationsEn,
    training: trainingTranslationsEn,
    "self-service": selfServiceTranslationsEn,
    opportunity: opportunityTranslationsEn,
    organization: organizationTranslationsEn,
    "organization-invitation": organizationInvitationTranslationsEn,
    "organization-user": organizationUserTranslationsEn,
    party: partyTranslationsEn,
    "payment-term": paymentTermTranslationsEn,
    "purchase-order": purchaseOrderTranslationsEn,
    tax: taxTranslationsEn,
    "purchase-receipt": purchaseReceiptTranslationsEn,
    "purchase-return": purchaseReturnTranslationsEn,
    "purchase-shipment": purchaseShipmentTranslationsEn,
    role: roleTranslationsEn,
    "sales-credit-note": salesCreditNoteTranslationsEn,
    "pos-sale": posSaleTranslationsEn,
    "sales-delivery": salesDeliveryTranslationsEn,
    attachment: attachmentTranslationsEn,
    "sales-invoice": salesInvoiceTranslationsEn,
    "sales-order": salesOrderTranslationsEn,
    "stock-movement": stockMovementTranslationsEn,
    "supplier-credit-note": supplierCreditNoteTranslationsEn,
    unit: unitTranslationsEn,
    "unit-collection": unitCollectionTranslationsEn,
    user: userTranslationsEn,
    "vendor-bill": vendorBillTranslationsEn,
    "vendor-payment": vendorPaymentTranslationsEn,
    warehouse: warehouseTranslationsEn,
    "warehouse-location": warehouseLocationTranslationsEn,
  },
  ar: {
    accounting: accountingTranslationsAr,
    activity: activityTranslationsAr,
    batch: batchTranslationsAr,
    campaign: campaignTranslationsAr,
    common: commonTranslationsAr,
    "assembly-cost-type": assemblyCostTypeTranslationsAr,
    "assembly-order": assemblyOrderTranslationsAr,
    "bill-of-materials": billOfMaterialsTranslationsAr,
    "customer-payment": customerPaymentTranslationsAr,
    crm: leadTranslationsAr,
    dashboard: dashboardTranslationsAr,
    workspace: workspaceTranslationsAr,
    "data-exchange": dataExchangeTranslationsAr,
    employee: employeeTranslationsAr,
    expenses: expensesTranslationsAr,
    "org-structure": orgStructureTranslationsAr,
    attendance: attendanceTranslationsAr,
    "inventory-adjustment": inventoryAdjustmentTranslationsAr,
    "inventory-costing": inventoryCostingTranslationsAr,
    "inventory-transfer": inventoryTransferTranslationsAr,
    item: itemTranslationsAr,
    "item-category": itemCategoryTranslationsAr,
    lead: leadTranslationsAr,
    leave: leaveTranslationsAr,
    recruitment: recruitmentTranslationsAr,
    onboarding: onboardingTranslationsAr,
    performance: performanceTranslationsAr,
    training: trainingTranslationsAr,
    "self-service": selfServiceTranslationsAr,
    opportunity: opportunityTranslationsAr,
    organization: organizationTranslationsAr,
    "organization-invitation": organizationInvitationTranslationsAr,
    "organization-user": organizationUserTranslationsAr,
    party: partyTranslationsAr,
    "payment-term": paymentTermTranslationsAr,
    "purchase-order": purchaseOrderTranslationsAr,
    tax: taxTranslationsAr,
    "purchase-receipt": purchaseReceiptTranslationsAr,
    "purchase-return": purchaseReturnTranslationsAr,
    "purchase-shipment": purchaseShipmentTranslationsAr,
    role: roleTranslationsAr,
    "sales-credit-note": salesCreditNoteTranslationsAr,
    "pos-sale": posSaleTranslationsAr,
    "sales-delivery": salesDeliveryTranslationsAr,
    attachment: attachmentTranslationsAr,
    "sales-invoice": salesInvoiceTranslationsAr,
    "sales-order": salesOrderTranslationsAr,
    "stock-movement": stockMovementTranslationsAr,
    "supplier-credit-note": supplierCreditNoteTranslationsAr,
    unit: unitTranslationsAr,
    "unit-collection": unitCollectionTranslationsAr,
    user: userTranslationsAr,
    "vendor-bill": vendorBillTranslationsAr,
    "vendor-payment": vendorPaymentTranslationsAr,
    warehouse: warehouseTranslationsAr,
    "warehouse-location": warehouseLocationTranslationsAr,
  },
}

export type Messages = (typeof resources)["en"]
export type Locale = keyof typeof resources
