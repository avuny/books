/**
 * Vendor bill types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/vendor-bill-module/types.ts.
 */
export type {
  CreateVendorBillFromReceiptInput,
  VendorBillDto,
  VendorBillLineDto,
  VendorBillListResponse,
  VendorBillStatus,
} from '@avuny/contracts/vendor-bill';
export type {
  VendorPaymentAllocationDto,
  VendorPaymentDto,
  VendorPaymentMethod,
  VendorPaymentStatus,
} from '@avuny/contracts/vendor-payment';
