/**
 * Mutation drain — re-exported from `@avuny/sync`. The side-effect
 * import wires the app into the package (see host.ts) before any
 * sync function runs.
 */
import './host';

export { drainOutbox, waitForRetry, type DrainResult } from '@avuny/sync';
