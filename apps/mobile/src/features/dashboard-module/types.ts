/**
 * Dashboard types. Re-exported from contracts — never redefined here.
 * Mirrors apps/web/src/features/dashboard-module/types.ts.
 */
export type {
  DashboardLayout,
  DashboardRangePreset,
  DashboardWidgetId,
  DashboardWidgetResponse,
} from '@avuny/contracts/dashboard';

import type { DashboardRangePreset } from '@avuny/contracts/dashboard';

/** URL/API values, before the contract turns compare into a boolean. */
export type DashboardRangeInput = {
  range: DashboardRangePreset;
  compare: 'true' | 'false';
  from?: string;
  to?: string;
};
