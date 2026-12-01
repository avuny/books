import { and, eq } from 'drizzle-orm';
import {
  ensurePowerSyncMigration,
  getDb,
  setActiveDbEngine,
  type SyncEngineName,
} from '../db/client';
import { syncState } from '../db/schema';
import {
  connectPowerSyncWithServer,
  getPowerSyncDb,
  getPowerSyncToken,
  isPowerSyncDbInitialized,
} from './powersync';
import { pullSince } from './checkpoint';
import type { SyncChange } from './types';

export type { SyncEngineName } from '../db/client';

/**
 * SyncEngine seam (PowerSync readiness, Option A — PowerSync Cloud
 * first, checkpoint pull fallback). Audit §2.9, exact seam, do not
 * enlarge: one interface, one registry, no plugin framework, no
 * generic provider. Drizzle is the stable interface; the engines
 * differ only in how rows arrive in the SQLite file.
 *
 * ONE OWNER, ONE FILE (until the Phase 1d single-DB migration
 * lands, the two engines still write different SQLite files —
 * getDb() routing is the other mobile agent's file, client.ts —
 * but only the ACTIVE engine's apply path ever runs, so the files
 * can never diverge by concurrent writes):
 *
 * - The active engine is persisted in `sync_state.sync_engine`
 *   ('powersync' | 'checkpoint'; NULL reads as 'checkpoint').
 *   The column is the key the shared contract names
 *   (`sync_engine`); getDb()'s engine routing reads the same
 *   column. Restarts resume the same owner. When PowerSync is not
 *   configured at all, the engine is 'checkpoint'.
 * - `assertApplyOwner(name)` is the runtime guard: it throws if a
 *   switch is in flight or the caller is not the active owner.
 *   Every apply entry point (CheckpointEngine.connect,
 *   promotion.pullOrBootstrap, switchEngine's own bootstrap) goes
 *   through it — directly or, for the switch's own bootstrap,
 *   by running inside the switch window it guards.
 * - `sync_state.sync_switching` (1/0) is the persisted half of
 *   the switch guard, mirrored in memory. A crash mid-switch
 *   leaves it set; initSyncEngines clears a stale flag on startup
 *   because no switch is in flight in a fresh process, and the
 *   persisted owner is still valid.
 * - Claiming an owner also flips getDb() routing (client.ts
 *   setActiveDbEngine): the registry and the database agree on
 *   the live file, or the flip throws BEFORE anything is
 *   persisted. The flip to 'powersync' throws while no PowerSync
 *   Drizzle instance is registered — powersync.ts registers its
 *   instance at init, and this file imports it, so registration
 *   has happened by the time any claim runs.
 *
 * HANDOFF (one-owner switch):
 * - PowerSync → pull: disconnect PowerSync, flip the owner (and
 *   getDb routing) to checkpoint FIRST, then bootstrapDevice
 *   (full snapshot, outbox preserved) and resume pull from the
 *   bootstrap checkpoint. The flip comes first so the bootstrap
 *   lands in the expo file, not the PowerSync file. A failed
 *   bootstrap leaves the checkpoint engine owning a stale-but-
 *   consistent store (replaceLocalStore is atomic; a failed
 *   network fetch changes nothing) — retry the switch.
 *   Incremental handoff is IMPOSSIBLE:
 *   PowerSync has no change_log checkpoint, so there is no mapping
 *   from a PowerSync position to a change_id — do not build a fake
 *   one. The bootstrap is the handoff.
 * - Pull → PowerSync: stop the pull loop (CheckpointEngine.
 *   disconnect), run the optional preparePowerSync hook — the app
 *   wires it to the Phase 1d one-time file migration
 *   (ensurePowerSyncMigration) — then connect PowerSync (its own
 *   initial snapshot). Pull changes are not applied during the
 *   switch window — the switching flag rejects them. If the
 *   connect reports not-configured, the switch throws and the
 *   owner stays checkpoint.
 * - Outbox safety throughout: the outbox lives in the local DB
 *   independent of the inbound engine and is drained only via
 *   POST /sync/mutations; neither switch touches it. Push-before-
 *   pull is enforced by pullSince itself.
 * - On a failed switch the old engine is disconnected; the caller
 *   must reconnect it (switch back, or connect it again). The
 *   flag is always cleared.
 *
 * PowerSync stays inbound-only: writes go through
 * POST /sync/mutations, never through the sync channel
 * (powersync.ts `uploadData` is intentionally empty).
 */
export type SyncEngineStatus =
  | 'connected'
  | 'connecting'
  | 'offline'
  | 'not-configured';

export interface SyncEngine {
  readonly name: SyncEngineName;
  /**
   * Connect the engine. `opts.duringSwitch` is for the switch
   * orchestrator (switchEngine) ONLY: the switch's own connect
   * runs inside the switch window the guard would otherwise
   * reject. No other caller may pass it.
   */
  connect(orgId: string, opts?: { duringSwitch?: boolean }): Promise<void>;
  disconnect(): Promise<void>;
  /** Live/reactive invalidation for UI; checkpoint impl. polls, PowerSync impl. subscribes. */
  onRemoteChange(listener: () => void): () => void;
  status(): SyncEngineStatus;
}

/** Everything an engine needs to scope its work. tenantId is the org id. */
export interface SyncEngineContext {
  tenantId: string;
  userId: string;
  deviceId: string;
  orgId: string;
}

export type SyncEngineScope = Pick<
  SyncEngineContext,
  'tenantId' | 'userId' | 'deviceId'
>;

/** Persisted-owner column in sync_state (shared contract key). */
export const SYNC_ENGINE_KEY = 'sync_engine' as const;

export const SYNC_ENGINE_NAMES: readonly SyncEngineName[] = [
  'powersync',
  'checkpoint',
] as const;

export class EngineOwnerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineOwnerError';
  }
}

// ── registry + owner state (in-memory mirror of the persisted row) ──

const engines = new Map<SyncEngineName, SyncEngine>();
let activeName: SyncEngineName = 'checkpoint';
let switching = false;

export function registerEngine(engine: SyncEngine): void {
  engines.set(engine.name, engine);
}

export function getEngine(name: SyncEngineName): SyncEngine | undefined {
  return engines.get(name);
}

export function getActiveEngineName(): SyncEngineName {
  return activeName;
}

export function getActiveEngine(): SyncEngine | undefined {
  return engines.get(activeName);
}

export function isSwitching(): boolean {
  return switching;
}

/** Test-only: drop all registry state (vitest isolates per file, not per test). */
export function resetSyncEngineRegistry(): void {
  engines.clear();
  activeName = 'checkpoint';
  switching = false;
}

// ── persisted owner + switch flag (sync_state row for the scope) ──

function scopeWhere(scope: SyncEngineScope) {
  return and(
    eq(syncState.tenantId, scope.tenantId),
    eq(syncState.userId, scope.userId),
    eq(syncState.deviceId, scope.deviceId),
  );
}

export async function readPersistedEngineName(
  scope: SyncEngineScope,
): Promise<SyncEngineName | null> {
  const [row] = await getDb()
    .select({ syncEngine: syncState.syncEngine })
    .from(syncState)
    .where(scopeWhere(scope))
    .limit(1);
  if (row?.syncEngine === 'powersync') return 'powersync';
  if (row?.syncEngine === 'checkpoint') return 'checkpoint';
  return null;
}

export async function writePersistedEngineName(
  scope: SyncEngineScope,
  name: SyncEngineName,
): Promise<void> {
  await getDb()
    .insert(syncState)
    .values({
      deviceId: scope.deviceId,
      schemaVersion: 1,
      syncEngine: name,
      tenantId: scope.tenantId,
      userId: scope.userId,
    })
    .onConflictDoUpdate({
      target: [syncState.tenantId, syncState.userId, syncState.deviceId],
      set: { syncEngine: name },
    });
}

export async function readPersistedSwitching(
  scope: SyncEngineScope,
): Promise<boolean> {
  const [row] = await getDb()
    .select({ syncSwitching: syncState.syncSwitching })
    .from(syncState)
    .where(scopeWhere(scope))
    .limit(1);
  return row?.syncSwitching === 1;
}

async function writePersistedSwitching(
  scope: SyncEngineScope,
  value: boolean,
): Promise<void> {
  await getDb()
    .insert(syncState)
    .values({
      deviceId: scope.deviceId,
      schemaVersion: 1,
      syncSwitching: value ? 1 : 0,
      tenantId: scope.tenantId,
      userId: scope.userId,
    })
    .onConflictDoUpdate({
      target: [syncState.tenantId, syncState.userId, syncState.deviceId],
      set: { syncSwitching: value ? 1 : 0 },
    });
}

async function setSwitching(
  scope: SyncEngineScope,
  value: boolean,
): Promise<void> {
  switching = value;
  await writePersistedSwitching(scope, value);
}

/** Claim ownership (in-memory + persisted when a scope is given). Called by an engine's connect() on success. Flips getDb() routing FIRST (client.ts setActiveDbEngine): the flip to 'powersync' throws while no PowerSync Drizzle instance is registered, so a failed flip persists nothing and the owner cannot disagree with the live file. */
async function claimOwner(
  name: SyncEngineName,
  scope?: SyncEngineScope,
): Promise<void> {
  setActiveDbEngine(name);
  activeName = name;
  if (scope) await writePersistedEngineName(scope, name);
}

/**
 * Registry-level setActiveEngine (PLAN §5 seam). Distinct by
 * name from client.ts's setActiveDbEngine on purpose: this one
 * owns the registry + persisted key, and claims through
 * claimOwner, which flips getDb() routing via the client's
 * setter. Call this one, never the client's directly, from sync
 * code — flipping the file without updating the owner (or vice
 * versa) splits reads across two files.
 */
export async function setActiveEngine(
  name: SyncEngineName,
  scope?: SyncEngineScope,
): Promise<void> {
  if (!engines.has(name)) {
    throw new EngineOwnerError(
      `SYNC_ENGINE_NOT_REGISTERED: no engine '${name}' — call initSyncEngines first`,
    );
  }
  await claimOwner(name, scope);
}

// ── guard ──

export function assertNotSwitching(): void {
  if (switching) {
    throw new EngineOwnerError(
      'SYNC_ENGINE_SWITCHING: an engine switch is in flight — apply is rejected until it finishes',
    );
  }
}

/** Throw unless `name` is the active owner and no switch is in flight. */
export function assertApplyOwner(name: SyncEngineName): void {
  assertNotSwitching();
  if (activeName !== name) {
    throw new EngineOwnerError(
      `SYNC_ENGINE_OWNER_MISMATCH: '${name}' tried to apply while '${activeName}' owns inbound sync`,
    );
  }
}

// ── engines ──

/**
 * PowerSync engine: wraps connectPowerSyncWithServer (powersync.ts).
 * The token-refresh fix (fetchCredentials re-issuing per call) is
 * the other mobile agent's file — this class only calls it.
 * onRemoteChange subscribes to the SDK's change notifications via
 * registerListener(statusChanged): a download finishing (the
 * `downloading` flag going true → false) invalidates the UI.
 * disconnect() never releases ownership — ownership changes only
 * via claimOwner/setActiveEngine/switchEngine.
 */
export class PowerSyncEngine implements SyncEngine {
  readonly name: SyncEngineName = 'powersync';
  private configured = false;

  constructor(private readonly ctx: SyncEngineContext) {}

  /**
   * Connect PowerSync. Runs the one-time file migration FIRST
   * (ensurePowerSyncMigration, client.ts) so getDb() never
   * points at an unmigrated — empty — PowerSync file: the
   * migration copies the outbox, syncState, pending captures
   * and attachment queue before the engine claims ownership.
   * The migration runs only after the token endpoint confirms
   * PowerSync is configured (a 503 means "not configured",
   * getPowerSyncToken returns null) and an endpoint is known —
   * migrating when unconfigured would flip getDb() onto the
   * PowerSync file while the registry still says 'checkpoint'.
   * The token is fetched twice here (once for the pre-check,
   * once inside connectPowerSyncWithServer): connects are rare
   * (once per session / switch) and the pre-check is what keeps
   * the migration from running against an unconfigured server.
   * If the SDK connect then reports not-configured (config
   * removed between the two calls), the DB routing flips back
   * to checkpoint — the migration already flipped it, and the
   * registry never claimed 'powersync'.
   */
  async connect(orgId: string): Promise<void> {
    const issued = await getPowerSyncToken(orgId || this.ctx.orgId);
    if (!issued) {
      this.configured = false;
      return;
    }
    const endpoint =
      issued.endpoint ?? process.env.EXPO_PUBLIC_POWERSYNC_URL ?? '';
    if (!endpoint) {
      this.configured = false;
      return;
    }
    await ensurePowerSyncMigration();
    const result = await connectPowerSyncWithServer(orgId || this.ctx.orgId);
    if (!result.connected) {
      this.configured = false;
      setActiveDbEngine('checkpoint');
      return;
    }
    this.configured = true;
    await claimOwner('powersync', this.ctx);
  }

  async disconnect(): Promise<void> {
    // Safe when never connected: the PowerSync DB is created
    // lazily (powersync.ts initPowerSyncDb) and there is nothing
    // to disconnect before the first connect.
    if (isPowerSyncDbInitialized()) {
      await getPowerSyncDb().disconnect();
    }
  }

  onRemoteChange(listener: () => void): () => void {
    let downloading = false;
    return getPowerSyncDb().registerListener({
      statusChanged: (status) => {
        const was = downloading;
        downloading = status.downloading;
        if (was && !downloading) listener();
      },
    });
  }

  status(): SyncEngineStatus {
    if (!this.configured) return 'not-configured';
    const current = getPowerSyncDb().currentStatus;
    if (current.connected) return 'connected';
    if (current.connecting) return 'connecting';
    return 'offline';
  }
}

/**
 * Checkpoint engine: connect() is pullSince + a poll scheduler;
 * onRemoteChange is poll-driven invalidation. A 410
 * (CheckpointExpiredError) propagates — the caller bootstraps
 * (promotion.pullOrBootstrap / switchEngine), this class does not
 * wipe anything itself.
 */
export class CheckpointEngine implements SyncEngine {
  readonly name: SyncEngineName = 'checkpoint';
  private lastStatus: SyncEngineStatus = 'offline';
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly ctx: SyncEngineContext,
    private readonly pollIntervalMs: number = 60_000,
  ) {}

  async connect(orgId: string, opts?: { duringSwitch?: boolean }): Promise<void> {
    void orgId;
    if (!opts?.duringSwitch) assertApplyOwner('checkpoint');
    await pullSince(this.ctx.tenantId, this.ctx.userId, this.ctx.deviceId);
    this.lastStatus = 'connected';
    await claimOwner('checkpoint', this.ctx);
    this.startPolling();
  }

  async disconnect(): Promise<void> {
    this.stopPolling();
    this.lastStatus = 'offline';
  }

  onRemoteChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  status(): SyncEngineStatus {
    return this.lastStatus;
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      void this.pollOnce();
    }, this.pollIntervalMs);
    if (typeof this.pollTimer === 'object' && 'unref' in this.pollTimer) {
      (this.pollTimer as { unref: () => void }).unref();
    }
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async pollOnce(): Promise<void> {
    try {
      assertApplyOwner('checkpoint');
      await pullSince(this.ctx.tenantId, this.ctx.userId, this.ctx.deviceId);
      this.lastStatus = 'connected';
      for (const listener of this.listeners) listener();
    } catch {
      // Poll failures are transient (offline, 410 needs a bootstrap
      // via pullOrBootstrap) — record offline, do not throw from a
      // timer and do not notify with stale data.
      this.lastStatus = 'offline';
    }
  }
}

// ── startup + handoff ──

/**
 * Build both engines for a scope, register them, and resume the
 * persisted owner (default 'checkpoint'). Clears a stale persisted
 * switching flag left by a crash mid-switch. Connects nothing —
 * the caller connects the active engine (or switches to it).
 * Also flips getDb() routing to the resumed owner (normally
 * refreshActiveDb already did this at startup; this is the
 * second half of the same handshake). If the flip to 'powersync'
 * throws (no PowerSync Drizzle registered), fall back to
 * checkpoint rather than leaving the app unable to start.
 */
export async function initSyncEngines(
  ctx: SyncEngineContext,
  opts?: { pollIntervalMs?: number },
): Promise<SyncEngineName> {
  registerEngine(new PowerSyncEngine(ctx));
  registerEngine(new CheckpointEngine(ctx, opts?.pollIntervalMs));
  if (await readPersistedSwitching(ctx)) {
    // Crash mid-switch: no switch is in flight in a fresh process.
    await writePersistedSwitching(ctx, false);
    switching = false;
  }
  activeName = (await readPersistedEngineName(ctx)) ?? 'checkpoint';
  try {
    setActiveDbEngine(activeName);
  } catch {
    activeName = 'checkpoint';
    setActiveDbEngine('checkpoint');
  }
  return activeName;
}

export interface EngineSwitchHooks {
  /**
   * Full snapshot for a switch TO checkpoint (promotion.
   * bootstrapDevice). Not used for a switch to PowerSync — its own
   * initial snapshot runs on connect.
   */
  bootstrapSnapshot?: () => Promise<{ changes: SyncChange[]; checkpoint: string }>;
  /** The single transactional replace (checkpoint.replaceLocalStore). */
  replaceLocalStore?: (changes: SyncChange[], checkpoint: string) => Promise<void>;
  /**
   * One-time file migration for a switch TO PowerSync (Phase 1d,
   * client.ensurePowerSyncMigration): copies outbox / syncState /
   * pending captures / attachment queue into the PowerSync file
   * BEFORE the engine flips, so getDb() never points at an empty
   * file. Redundant since PowerSyncEngine.connect() runs the
   * migration itself — kept only as an extension point for
   * extra pre-switch work (the migration is idempotent, so
   * running it here and again in connect() is harmless).
   * Optional only because tests use fake engines.
   */
  preparePowerSync?: () => Promise<void>;
}

/**
 * Switch the inbound owner. See the header for the handoff design.
 * Returns 'unchanged' when already on the target. Throws (old
 * engine disconnected) when the new engine fails to come up — the
 * caller must reconnect the old engine. A switch to checkpoint
 * flips the owner BEFORE the bootstrap, so the snapshot lands in
 * the expo file; a failed bootstrap then leaves a stale-but-
 * consistent checkpoint store (atomic replace), not a half-moved
 * one — retry the switch.
 */
export async function switchEngine(
  target: SyncEngineName,
  ctx: SyncEngineContext,
  hooks?: EngineSwitchHooks,
): Promise<'switched' | 'unchanged'> {
  if (target === activeName) return 'unchanged';
  const current = engines.get(activeName);
  const next = engines.get(target);
  if (!current || !next) {
    throw new EngineOwnerError(
      'SYNC_ENGINE_NOT_REGISTERED: call initSyncEngines before switching',
    );
  }
  assertNotSwitching();
  await setSwitching(ctx, true);
  try {
    await current.disconnect();
    if (target === 'checkpoint') {
      if (!hooks?.bootstrapSnapshot || !hooks?.replaceLocalStore) {
        throw new EngineOwnerError(
          'SYNC_SWITCH_NEEDS_BOOTSTRAP: switching to checkpoint requires bootstrapSnapshot + replaceLocalStore hooks — incremental handoff from PowerSync is impossible',
        );
      }
      // Flip first: the bootstrap must land in the expo file.
      await claimOwner('checkpoint', ctx);
      const snapshot = await hooks.bootstrapSnapshot();
      await hooks.replaceLocalStore(snapshot.changes, snapshot.checkpoint);
    } else {
      await hooks?.preparePowerSync?.();
    }
    await next.connect(ctx.orgId, { duringSwitch: true });
    if (next.status() === 'not-configured') {
      throw new EngineOwnerError(
        `SYNC_ENGINE_NOT_CONFIGURED: '${target}' reported not-configured — owner stays '${activeName}'`,
      );
    }
    // connect() claims ownership on success; pin it here too so a
    // future engine that forgets to claim cannot leave a stale owner.
    await claimOwner(target, ctx);
    return 'switched';
  } catch (err) {
    throw err;
  } finally {
    // Always clear the flag, even on failure — but never let a
    // flag-write failure mask the switch error itself.
    try {
      await setSwitching(ctx, false);
    } catch {
      switching = false;
    }
  }
}
