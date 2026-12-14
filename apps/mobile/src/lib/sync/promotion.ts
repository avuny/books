/**
 * Capture promotion — re-exported from `@avuny/sync`. The side-effect
 * import wires the app into the package (see host.ts) before any
 * sync function runs.
 */
import './host';

export {
  bootstrapAndReportHealth,
  bootstrapDevice,
  drainAndPromote,
  promotePendingCaptures,
  pullOrBootstrap,
  recoverStaleCapture,
  recoverStalePromotions,
  type PromotePendingResult,
} from '@avuny/sync';
