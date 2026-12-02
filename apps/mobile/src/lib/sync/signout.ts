import { getOutboxCounts, listFailedMutations } from '../db/outbox';

/**
 * Sign-out guard. Signing out (or deleting the app) with a non-empty
 * outbox LOSES the pending captures — they exist only on this phone
 * until the server acknowledges them. Call this before sign-out and
 * show the returned message as a blocking confirm; never wipe
 * silently. A 401 alone must never wipe (see db/client.ts).
 */
export async function getSignOutWarning(): Promise<string | null> {
  const counts = await getOutboxCounts();
  if (counts.total === 0) return null;
  const failed = await listFailedMutations();
  const failedNote =
    failed.length > 0
      ? ` ${failed.length} failed — check ${failed.map((f) => f.error ?? 'failed').join(', ')} before signing out.`
      : '';
  return (
    `You have ${counts.pending} change(s) waiting to sync` +
    (counts.failed > 0 ? ` (${counts.failed} failed)` : '') +
    `. Signing out now will lose them — they exist only on this phone until the server confirms them.` +
    ` Sync first, or stay signed in.${failedNote}`
  );
}

export async function hasPendingOutbox(): Promise<boolean> {
  const counts = await getOutboxCounts();
  return counts.total > 0;
}
