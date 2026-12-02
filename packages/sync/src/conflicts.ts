/**
 * Conflict handling. A 409 is actionable, never bare:
 * { code: 'VERSION_CONFLICT', entity, id, baseVersion,
 *   serverVersion, serverData, changedFields, reason }.
 * Per-field LWW for non-financial fields, version-409 for
 * financial entities, explicit user resolution for the rest.
 * Resolution is itself an idempotent mutation with a new
 * idempotency key and baseVersion = server version.
 *
 * Phase 2: the server now owns the conflict record
 * (GET /sync/conflicts/:mutationId) and the re-apply
 * (POST /sync/conflicts/:mutationId/resolve). The phone keeps the
 * local 409 shape below for errors that arrive inline in a
 * mutation batch, and uses the server endpoints for the
 * resolution UI (see features/sync/conflict-view.tsx).
 */
import { newId } from './host.js';
import type { SyncConflict } from './types.js';

export interface VersionConflict {
  code: 'VERSION_CONFLICT';
  entity: string;
  id: string;
  baseVersion: number;
  serverVersion: number;
  serverData: Record<string, unknown>;
  changedFields: string[];
  reason: string;
}

export function isVersionConflict(value: unknown): value is VersionConflict {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as VersionConflict).code === 'VERSION_CONFLICT'
  );
}

/** Turn a server conflict into the local 409 shape the UI already renders. */
export function toVersionConflict(conflict: SyncConflict): VersionConflict {
  return {
    code: 'VERSION_CONFLICT',
    entity: conflict.entity,
    id: conflict.entityId,
    baseVersion: conflict.baseVersion ?? 0,
    serverVersion: conflict.serverVersion,
    serverData: conflict.serverData,
    changedFields: conflict.changedFields,
    reason: conflict.reason,
  };
}

/**
 * Build a resolution request body. `resolutionId` is a fresh UUIDv7
 * and IS the idempotency key: a replay returns the stored outcome
 * as `duplicate`. merge requires `patch` (the fields to apply over
 * the phone's patch); keepMine / keepTheirs ignore it.
 */
export function buildResolutionBody(
  resolution: 'keepMine' | 'keepTheirs' | 'merge',
  patch?: Record<string, unknown>,
): { resolutionId: string; resolution: 'keepMine' | 'keepTheirs' | 'merge'; patch?: Record<string, unknown> } {
  if (resolution === 'merge' && !patch) {
    throw new Error('SYNC_RESOLUTION_MERGE_NEEDS_PATCH: merge requires a patch');
  }
  return {
    resolutionId: newId(),
    resolution,
    ...(patch ? { patch } : {}),
  };
}

/** Shallow field-level diff (JSON-compared), mirroring the server's `changedFields`. */
export function diffFields(
  clientPatch: Record<string, unknown>,
  serverData: Record<string, unknown>,
): string[] {
  return Object.keys(clientPatch).filter(
    (key) => JSON.stringify(clientPatch[key]) !== JSON.stringify(serverData[key]),
  );
}
