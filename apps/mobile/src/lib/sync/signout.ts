import i18n from "../../i18n";
import { getOutboxCounts, listFailedMutations } from "../db/outbox";
import {
  buildOrgSwitchWarning,
  buildSignOutWarning,
  type GuardTranslate,
  type OutboxWarningInput,
} from "./signout-text";

/** The app i18n instance, as the translate function the pure builders take. */
const translate: GuardTranslate = (key, fallback) =>
  i18n.t(key, fallback) as string;

async function readOutbox(): Promise<OutboxWarningInput> {
  const counts = await getOutboxCounts();
  const failed = await listFailedMutations();
  return {
    ...counts,
    failedErrors: failed.map((f) => f.error ?? "failed"),
  };
}

/**
 * Sign-out guard. Signing out (or deleting the app) with a non-empty
 * outbox LOSES the pending captures — they exist only on this phone
 * until the server acknowledges them. Call this before sign-out and
 * show the returned message as a blocking confirm; never wipe
 * silently. A 401 alone must never wipe (see db/client.ts).
 * Copy: `sync:guards.*` contracts locales (en + ar).
 */
export async function getSignOutWarning(): Promise<string | null> {
  const input = await readOutbox();
  if (input.total === 0) return null;
  return buildSignOutWarning(input, translate);
}

/**
 * Org-switch guard. Switching organizations does not wipe anything,
 * so pending captures are not deleted by the switch itself — but
 * nothing verifies the outbox drain is safe across an org change
 * (whether pending entries are org-scoped, and whether a drain
 * started under org A completes correctly after switching to org B).
 * Call this before switching and show the returned message as a
 * blocking confirm; never switch silently with a non-empty outbox.
 * Copy: `sync:guards.*` contracts locales (en + ar).
 */
export async function getOrgSwitchWarning(): Promise<string | null> {
  const input = await readOutbox();
  if (input.total === 0) return null;
  return buildOrgSwitchWarning(input, translate);
}

export async function hasPendingOutbox(): Promise<boolean> {
  const counts = await getOutboxCounts();
  return counts.total > 0;
}
