import type { RoleModeCatalogResponse } from "@avuny/contracts"

import type { RoleModeCatalog, RoleModeOption } from "../types"

/**
 * The organization's mode catalog, as the role editor needs it (#735 step b).
 *
 * Pure on purpose: the read lives in `role-api.ts`, and this is the part worth testing without a
 * client, an axios instance or a running server. A retired id is carried as `retired` rather than
 * filtered out, because a stored grant on it must still render — dropping it would strip the grant
 * on the next save, which is the failure `retiredModeIds` exists to prevent.
 */
export function normalizeModeCatalog(
  input: RoleModeCatalogResponse
): RoleModeCatalog {
  // A payload this build cannot read (an envelope read as the payload, a shape change) must not
  // take the dialog down with it, and must not look like an organization that owns no modes. The
  // fallback notice is the honest answer for both, so this returns that instead of throwing.
  if (!input || !Array.isArray(input.modes)) {
    return { modeSource: "fallback", modes: [] }
  }
  const retired = new Set(input.retiredModeIds)
  return {
    modeSource: input.modeSource,
    modes: [...input.modes]
      .sort((a, b) => a.order - b.order)
      .map<RoleModeOption>((m) => ({
        id: m.id,
        label: m.label,
        isDefault: m.isDefault,
        applicationKey: m.applicationKey,
        applicationLabel: m.applicationLabel ?? null,
        versionNumber: m.versionNumber,
        order: m.order,
        retired: retired.has(m.id),
      })),
  }
}
