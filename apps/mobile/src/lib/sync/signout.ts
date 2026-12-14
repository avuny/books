/**
 * Sign-out guard — re-exported from `@avuny/sync`. The side-effect
 * import wires the app into the package (see host.ts) before any
 * sync function runs.
 */
import './host';

export { getSignOutWarning, hasPendingOutbox } from '@avuny/sync';
