/**
 * Checkpoint pull + apply — re-exported from `@avuny/sync`. The
 * side-effect import wires the app into the package (see host.ts)
 * before any sync function runs.
 */
import './host';

export {
  CheckpointExpiredError,
  OutboxNotEmptyError,
  serverSyncTables,
  applyChange,
  getCheckpoint,
  pullSince,
  replaceLocalStore,
} from '@avuny/sync';
