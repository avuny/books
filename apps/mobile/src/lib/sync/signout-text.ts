/**
 * Pure builders for the sign-out / org-switch outbox warnings.
 *
 * Kept free of React Native, i18n and database imports so they can be
 * unit-tested directly. The copy lives in the `sync:guards.*` contracts
 * locale keys (en + ar); placeholders use single braces and are filled
 * with manual `.replace`, per the repo interpolation convention —
 * i18next never interpolates `{name}`.
 */
export type GuardTranslate = (key: string, fallback: string) => string;

export interface OutboxWarningInput {
  pending: number;
  failed: number;
  total: number;
  /** Server error codes/names of the failed entries, in outbox order. */
  failedErrors: string[];
}

function fill(
  template: string,
  values: Record<string, string | number>
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, String(value)),
    template
  );
}

function failedParts(
  input: OutboxWarningInput,
  t: GuardTranslate,
  failedNoteKey: string,
  failedNoteFallback: string
): { failedSuffix: string; failedNote: string } {
  const failedSuffix =
    input.failed > 0
      ? t("sync:guards.failedSuffix", " ({failedCount} failed)").replace(
          "{failedCount}",
          String(input.failed)
        )
      : "";
  const failedNote =
    input.failedErrors.length > 0
      ? t(failedNoteKey, failedNoteFallback)
          .replace("{failedCount}", String(input.failedErrors.length))
          .replace("{errors}", input.failedErrors.join(", "))
      : "";
  return { failedSuffix, failedNote };
}

/** Null when the outbox is empty. */
export function buildSignOutWarning(
  input: OutboxWarningInput,
  t: GuardTranslate
): string | null {
  if (input.total === 0) return null;
  const { failedSuffix, failedNote } = failedParts(
    input,
    t,
    "sync:guards.failedBeforeSignOut",
    " {failedCount} failed — check {errors} before signing out."
  );
  return fill(
    t(
      "sync:guards.signOutWarning",
      "You have {pending} change(s) waiting to sync{failedSuffix}. Signing out now will lose them — they exist only on this phone until the server confirms them. Sync first, or stay signed in.{failedNote}"
    ),
    { pending: input.pending, failedSuffix, failedNote }
  );
}

/** Null when the outbox is empty. */
export function buildOrgSwitchWarning(
  input: OutboxWarningInput,
  t: GuardTranslate
): string | null {
  if (input.total === 0) return null;
  const { failedSuffix, failedNote } = failedParts(
    input,
    t,
    "sync:guards.failedBeforeSwitch",
    " {failedCount} failed — check {errors} before switching."
  );
  return fill(
    t(
      "sync:guards.orgSwitchWarning",
      "You have {pending} change(s) waiting to sync{failedSuffix}. Switching organization now will not delete them, but nothing verifies the pending sync completes correctly after the switch — they were captured in the current organization. Sync first, or stay in this organization.{failedNote}"
    ),
    { pending: input.pending, failedSuffix, failedNote }
  );
}
