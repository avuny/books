/**
 * The saved-mode preference on mobile (#623 slice 1), ported from
 * web's (#622 slice 4) and adapted async for expo-secure-store.
 *
 * The last mode a member explicitly chose, remembered per member +
 * organization on this device (SecureStore is per-device, which is
 * what makes the key member+org+device). It is a preference, never
 * authorization: it only ever becomes the `mode` request on the
 * workspace query, and the server re-filters every request by
 * assignment, entitlement and permission.
 *
 * Rules pinned here, each with a test:
 * - Keyed by member + org; no member id, no read or write.
 * - POS is never persisted: choosing the register keeps the
 *   previous preference, and a stored `pos` is stale — cleared,
 *   never requested.
 * - A saved mode the server fell back from is cleared, never
 *   overwritten with the fallback.
 * - Storage is best-effort: errors are swallowed, never thrown
 *   into the shell.
 *
 * Key shape differs from web's `avuny:mode-pref:v1:...` on purpose:
 * SecureStore keys may contain only alphanumerics, `.`, `-` and
 * `_`, so the separators are dots. Same versioning intent.
 */
export const POS_MODE_ID = 'pos';

/** The slice of `src/lib/auth/secure-store.ts` this module needs. */
export interface ModePreferenceStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export function modePreferenceKey(memberId: string, orgId: string): string {
  return `avuny.mode-pref.v1.${memberId}.${orgId}`;
}

export async function readSavedMode(
  storage: ModePreferenceStorage | null | undefined,
  memberId: string | undefined,
  orgId: string,
): Promise<string | undefined> {
  if (!storage || !memberId) return undefined;
  try {
    const saved = await storage.get(modePreferenceKey(memberId, orgId));
    if (!saved) return undefined;
    if (saved === POS_MODE_ID) {
      await storage.remove(modePreferenceKey(memberId, orgId));
      return undefined;
    }
    return saved;
  } catch {
    return undefined;
  }
}

/** Remember an explicit selection. POS/empty write nothing. */
export async function writeSavedMode(
  storage: ModePreferenceStorage | null | undefined,
  memberId: string | undefined,
  orgId: string,
  modeId: string,
): Promise<boolean> {
  if (!storage || !memberId || !modeId || modeId === POS_MODE_ID) {
    return false;
  }
  try {
    await storage.set(modePreferenceKey(memberId, orgId), modeId);
    return true;
  } catch {
    return false;
  }
}

export async function clearSavedMode(
  storage: ModePreferenceStorage | null | undefined,
  memberId: string | undefined,
  orgId: string,
): Promise<void> {
  if (!storage || !memberId) return;
  try {
    await storage.remove(modePreferenceKey(memberId, orgId));
  } catch {
    // Best-effort: re-requested and fallen back from again, never incorrect.
  }
}

export type RequestedModeSource = 'explicit' | 'saved' | 'none';

export interface RequestedMode {
  mode: string | undefined;
  source: RequestedModeSource;
}

/**
 * Which mode to request: explicit in-app selection beats the saved
 * preference, which beats asking for nothing and letting the server
 * answer with its primary default. A saved POS is ignored here too.
 */
export function resolveRequestedMode(input: {
  explicitMode: string | undefined;
  savedMode: string | undefined;
}): RequestedMode {
  if (input.explicitMode) {
    return { mode: input.explicitMode, source: 'explicit' };
  }
  if (input.savedMode && input.savedMode !== POS_MODE_ID) {
    return { mode: input.savedMode, source: 'saved' };
  }
  return { mode: undefined, source: 'none' };
}

/**
 * Whether a response proves the saved preference stale: the request
 * came from the preference and the server selected something else.
 * The preference is then cleared — never overwritten with the
 * fallback. An explicit request proving stale clears nothing.
 */
export function savedModeIsStale(input: {
  requested: RequestedMode;
  fallbackApplied: boolean;
  selectedModeId: string;
}): boolean {
  if (input.requested.source !== 'saved' || !input.requested.mode) {
    return false;
  }
  return input.fallbackApplied || input.selectedModeId !== input.requested.mode;
}
