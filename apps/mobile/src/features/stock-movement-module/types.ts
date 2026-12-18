/**
 * Stock movement types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/stock-movement-module/types.ts.
 */
export type {
  ItemStockDto,
  StockBalanceDto,
  StockBalanceListQuery,
  StockBalanceListResponse,
  StockMovementLineHistoryItem,
  StockMovementLineHistoryQuery,
  StockMovementLineHistoryResponse,
} from '@avuny/contracts/stock-movement';

/** Movement-type filter value for the history list. `all` means no `type` param. */
export type StockMovementTypeFilter = 'all' | string;
