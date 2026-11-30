/**
 * Conflict handling. A 409 is actionable, never bare:
 * { code: 'VERSION_CONFLICT', entity, id, baseVersion,
 *   serverVersion, serverData, changedFields, reason }.
 * Per-field LWW for non-financial fields, version-409 for
 * financial entities, explicit user resolution for the rest.
 * Resolution is itself an idempotent mutation with a new
 * idempotency key and baseVersion = server version.
 */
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
