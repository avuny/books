/**
 * Sales-order types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/sales-order-module/types.ts.
 */
export type {
  CreateSalesOrderInput,
  SalesOrderDto,
  SalesOrderLineDto,
  SalesOrderListItemDto,
  SalesOrderStatus,
  UpdateSalesOrderInput,
} from '@avuny/contracts/sales-order';
export type { SalesOrderFormLine, SalesOrderFormValues } from './lib/build-payload';
