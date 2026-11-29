import {
  MODULES,
  SIDEBAR_GROUPS,
  type ModuleSpec,
} from "@avuny/contracts/modules"
import {
  PLATFORM_MODULES,
  type PlatformRegistryView,
} from "@avuny/contracts/platform-admin"

/**
 * Read-only view of the code registry (A3-01, PLATFORM-ADMIN-SPEC 6). The registry stays the source
 * of truth; this only reshapes it. Nothing here writes.
 */
export function getRegistryView(): PlatformRegistryView {
  return {
    groups: Object.entries(SIDEBAR_GROUPS).map(([key, g]) => ({
      key,
      icon: g.icon,
      label: { en: g.label.en, ar: g.label.ar },
    })),
    modules: Object.entries(MODULES as Record<string, ModuleSpec>).map(
      ([key, m]) => ({
        key,
        product: m.product,
        scopable: m.scopable === true,
        sidebar: m.sidebar
          ? {
              group: m.sidebar.group,
              label: { en: m.sidebar.label.en, ar: m.sidebar.label.ar },
              icon: m.sidebar.icon,
              path: m.sidebar.path,
            }
          : null,
        actions: Object.entries(m.actions).map(([action, spec]) => ({
          key: action,
          grantable: "permission" in spec && spec.permission === true,
          event: "event" in spec && spec.event ? spec.event : null,
        })),
      })
    ),
    platformModules: Object.entries(PLATFORM_MODULES).map(([key, actions]) => ({
      key,
      actions: [...actions],
    })),
  }
}
