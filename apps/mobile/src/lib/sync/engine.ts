/**
 * Sync engine registry + engines — re-exported from `@avuny/sync`.
 * The side-effect import wires the app into the package (see host.ts)
 * before any sync function runs. The PowerSync SDK itself stays in
 * powersync.ts, behind the `PowerSyncPort` the host injects.
 */
import './host';

export {
  CheckpointEngine,
  EngineOwnerError,
  PowerSyncEngine,
  SYNC_ENGINE_KEY,
  SYNC_ENGINE_NAMES,
  assertApplyOwner,
  assertNotSwitching,
  getActiveEngine,
  getActiveEngineName,
  getEngine,
  initSyncEngines,
  isSwitching,
  readPersistedEngineName,
  readPersistedSwitching,
  registerEngine,
  resetSyncEngineRegistry,
  setActiveEngine,
  switchEngine,
  writePersistedEngineName,
  type EngineSwitchHooks,
  type SyncEngine,
  type SyncEngineContext,
  type SyncEngineScope,
  type SyncEngineStatus,
} from '@avuny/sync';
