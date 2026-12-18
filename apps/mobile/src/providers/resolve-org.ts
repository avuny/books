import type { MyOrganizationDto } from '../features/organization-module/types';

/**
 * Pure resolution of the current organization id. RN-free so vitest can
 * test it without React Native mocks (same pattern as
 * src/design-system/lib/* and src/i18n/locale.ts).
 *
 * - An explicit selection wins, but only while it is still in the list
 *   (a membership can disappear; a stale id must never be used).
 * - Otherwise the first organization: `GET /me/organizations` returns
 *   the user's orgs most recent first, so the first row is the org the
 *   user touched most recently.
 * - `null` when the user has no organizations (yet) — callers must treat
 *   "no org" as a real state, never invent a fallback id.
 */
export function resolveOrgId(
  organizations: readonly MyOrganizationDto[],
  selectedOrgId: string | null,
): string | null {
  if (
    selectedOrgId !== null &&
    organizations.some((org) => org.orgId === selectedOrgId)
  ) {
    return selectedOrgId;
  }
  return organizations[0]?.orgId ?? null;
}
