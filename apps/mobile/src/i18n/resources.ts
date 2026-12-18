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
import { authTranslationsAr, authTranslationsEn } from "@avuny/contracts/auth"
import {
  billOfMaterialsTranslationsAr,
  billOfMaterialsTranslationsEn,
} from "@avuny/contracts/bill-of-materials"
import {
  batchTranslationsAr,
  batchTranslationsEn,
} from "@avuny/contracts/batch"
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
  dataExchangeTranslationsAr,
  dataExchangeTranslationsEn,
} from "@avuny/contracts/data-exchange"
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
import {
  syncTranslationsAr,
  syncTranslationsEn,
} from "@avuny/contracts/sync"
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

/**
 * Locale resources, mirroring apps/web/src/i18n/resources.ts: same
 * contracts modules, same namespace keys. Mobile adds the `sync`
 * namespace (contracts has it; the mobile sync UI needs it; web omits
 * it). Namespaces that do NOT exist in contracts are NOT invented:
 * there is no `sidebar` locale module (contracts/src/sidebar has no
 * locales/ dir) and no `customer` module — customers are the `party`
 * namespace. No keys are invented here; a missing key means a
 * contracts change is needed first.
 */
export const resources = {
  en: {
    accounting: accountingTranslationsEn,
    activity: activityTranslationsEn,
    auth: authTranslationsEn,
    batch: batchTranslationsEn,
    common: commonTranslationsEn,
    "assembly-cost-type": assemblyCostTypeTranslationsEn,
    "assembly-order": assemblyOrderTranslationsEn,
    "bill-of-materials": billOfMaterialsTranslationsEn,
    "customer-payment": customerPaymentTranslationsEn,
    crm: leadTranslationsEn,
    dashboard: dashboardTranslationsEn,
    "data-exchange": dataExchangeTranslationsEn,
    "inventory-adjustment": inventoryAdjustmentTranslationsEn,
    "inventory-costing": inventoryCostingTranslationsEn,
    "inventory-transfer": inventoryTransferTranslationsEn,
    item: itemTranslationsEn,
    "item-category": itemCategoryTranslationsEn,
    lead: leadTranslationsEn,
    opportunity: opportunityTranslationsEn,
    organization: organizationTranslationsEn,
    "organization-invitation": organizationInvitationTranslationsEn,
    "organization-user": organizationUserTranslationsEn,
    party: partyTranslationsEn,
    "payment-term": paymentTermTranslationsEn,
    "purchase-order": purchaseOrderTranslationsEn,
    "purchase-receipt": purchaseReceiptTranslationsEn,
    "purchase-return": purchaseReturnTranslationsEn,
    "purchase-shipment": purchaseShipmentTranslationsEn,
    role: roleTranslationsEn,
    "sales-credit-note": salesCreditNoteTranslationsEn,
    "sales-delivery": salesDeliveryTranslationsEn,
    "sales-invoice": salesInvoiceTranslationsEn,
    "sales-order": salesOrderTranslationsEn,
    "stock-movement": stockMovementTranslationsEn,
    "supplier-credit-note": supplierCreditNoteTranslationsEn,
    sync: syncTranslationsEn,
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
    auth: authTranslationsAr,
    batch: batchTranslationsAr,
    common: commonTranslationsAr,
    "assembly-cost-type": assemblyCostTypeTranslationsAr,
    "assembly-order": assemblyOrderTranslationsAr,
    "bill-of-materials": billOfMaterialsTranslationsAr,
    "customer-payment": customerPaymentTranslationsAr,
    crm: leadTranslationsAr,
    dashboard: dashboardTranslationsAr,
    "data-exchange": dataExchangeTranslationsAr,
    "inventory-adjustment": inventoryAdjustmentTranslationsAr,
    "inventory-costing": inventoryCostingTranslationsAr,
    "inventory-transfer": inventoryTransferTranslationsAr,
    item: itemTranslationsAr,
    "item-category": itemCategoryTranslationsAr,
    lead: leadTranslationsAr,
    opportunity: opportunityTranslationsAr,
    organization: organizationTranslationsAr,
    "organization-invitation": organizationInvitationTranslationsAr,
    "organization-user": organizationUserTranslationsAr,
    party: partyTranslationsAr,
    "payment-term": paymentTermTranslationsAr,
    "purchase-order": purchaseOrderTranslationsAr,
    "purchase-receipt": purchaseReceiptTranslationsAr,
    "purchase-return": purchaseReturnTranslationsAr,
    "purchase-shipment": purchaseShipmentTranslationsAr,
    role: roleTranslationsAr,
    "sales-credit-note": salesCreditNoteTranslationsAr,
    "sales-delivery": salesDeliveryTranslationsAr,
    "sales-invoice": salesInvoiceTranslationsAr,
    "sales-order": salesOrderTranslationsAr,
    "stock-movement": stockMovementTranslationsAr,
    "supplier-credit-note": supplierCreditNoteTranslationsAr,
    sync: syncTranslationsAr,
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
