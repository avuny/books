import { ok, type Result } from "@avuny/utils"
import { getEntitlementSnapshot } from "@avuny/entitlements"
import {
  applySidebarOverrides,
  getSidebarLabels,
  type ModuleState,
  type ProductModuleKey,
  PRODUCT_MODULES,
  SYSTEM_PLANS,
  type SidebarOverride,
  SIDEBAR_TREE,
  type SidebarDto,
  type SidebarItemDto,
} from "@avuny/contracts"
import { db } from "../../db.js"
import {
  createSidebarRepository,
  type SidebarCatalogRow,
  type SidebarRepository,
} from "./sidebar.repository.js"
import {
  createPermissionCheckerGate,
  type SidebarPermissionGate,
} from "./sidebar.permissions.js"

// ---------- Ports ----------

export interface SidebarCache {
  get<T>(key: string): Promise<T | null>
  set(key: string, value: unknown, ttlSeconds?: number): Promise<void>
  del(key: string): Promise<void>
}

export class DummyCache implements SidebarCache {
  async get<T>(): Promise<T | null> {
    return null
  }
  async set(): Promise<void> {}
  async del(): Promise<void> {}
}

// ---------- Service ----------

export const SIDEBAR_CATALOG_CACHE_KEY = "sidebar:catalog"
export const SIDEBAR_CATALOG_TTL_SECONDS = 60

/**
 * Options whose web page does not exist yet. The registry lists them (permissions and API are
 * ready) but the sidebar link would open a bare "Page not found" (audit B5). Remove an entry
 * here when its page ships.
 */
export const OPTIONS_WITHOUT_WEB_PAGE: ReadonlySet<string> = new Set(["accounting"])

/** Every sidebar option in display order, from the module registry. */
const OPTIONS = SIDEBAR_TREE.flatMap((heading) =>
  heading.options
    .filter((option) => !OPTIONS_WITHOUT_WEB_PAGE.has(option.name))
    .map((option) => ({ heading: heading.name, option }))
)

/** The cheapest public system plan that includes a module, for the upgrade prompt. */
const planIncluding = (module: ProductModuleKey): string | undefined =>
  [...SYSTEM_PLANS]
    .filter(
      (plan) =>
        plan.isPublic &&
        (plan.modules as readonly ProductModuleKey[]).includes(module)
    )
    .sort((a, b) => a.tier - b.tier)[0]?.name

export interface SidebarServiceDeps {
  repository: Pick<SidebarRepository, "listActiveCatalog"> &
    Partial<Pick<SidebarRepository, "listOverrides">>
  gate: SidebarPermissionGate
  cache?: SidebarCache
  /**
   * Optional module gate (lead deps.ts pattern: entitlement snapshot module
   * states). When absent, no option is hidden on module state — the pre-CRM
   * permission-only behaviour. The default service wires the real gate.
   */
  modules?: SidebarModuleGate
}

/**
 * Service-level module gate (lead ModuleGate shape): the entitlement
 * snapshot's module states for one organization.
 */
export interface SidebarModuleGate {
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
}

export interface GetSidebarInput {
  userId: string
  orgId: string
  /** Request locale, e.g. "en" | "ar" | "ar-EG". Unknown -> "en". */
  lang?: string
}

export function createSidebarService({
  repository,
  gate,
  cache = new DummyCache(),
  modules,
}: SidebarServiceDeps) {
  /** Headings/options rarely change, so the catalog (not the per-user result) is cached. */
  async function loadCatalog(): Promise<SidebarCatalogRow[]> {
    try {
      const cached = await cache.get<SidebarCatalogRow[]>(SIDEBAR_CATALOG_CACHE_KEY)
      if (cached) return cached
    } catch {
      // cache is best-effort
    }
    const rows = await repository.listActiveCatalog()
    try {
      await cache.set(SIDEBAR_CATALOG_CACHE_KEY, rows, SIDEBAR_CATALOG_TTL_SECONDS)
    } catch {
      // cache is best-effort
    }
    return rows
  }

  /**
   * Sidebar for a user inside an organization:
   *  - the registry decides which options exist, their order and the permissions that show
   *    them; the database only supplies ids and the active flag (a row the registry no
   *    longer knows is ignored until the next seed removes it);
   *  - an option is kept if the user holds at least one of its module's grantable actions;
   *  - an option whose registry entry sets `requiresModuleEnabled` is also kept only
   *    when its product module is "enabled" for the organization (lead SPEC §B:
   *    "Lead entries MUST NOT render when the module is disabled"). Every non-core
   *    option sets the flag (#986): the server enforces the module gate on those
   *    routes, so the entry must not offer a screen whose writes are refused.
   *    Core options omit it and keep the permission-only behaviour;
   *  - a heading is kept only if at least one of its options is kept.
   */
  async function getForUser({
    userId,
    orgId,
    lang,
  }: GetSidebarInput): Promise<Result<SidebarDto, never>> {
    const rowByOption = new Map(
      (await loadCatalog()).map((row) => [row.optionName, row] as const)
    )
    const candidates = OPTIONS.flatMap(({ heading, option }) => {
      const row = rowByOption.get(option.name)
      return row ? [{ heading, option, row }] : []
    })

    // One permission resolution for the whole request (#1442): the gate reads the caller's
    // effective permissions once and answers every candidate option from that, instead of
    // asking the database once per option.
    const subject = { userId, orgId }
    const allowed = await gate.filterAllowed(
      subject,
      candidates.map(({ option }) => option.permissionKeys)
    )

    // Module states are read once, and only when a candidate option requires them.
    let moduleStates: Partial<Record<ProductModuleKey, ModuleState>> | null =
      null
    if (
      modules &&
      candidates.some(({ option }) => option.requiresModuleEnabled)
    ) {
      moduleStates = await modules.getModuleStates(orgId)
    }

    const labels = getSidebarLabels(lang)
    const items = new Map<string, SidebarItemDto>()

    candidates.forEach(({ heading, option, row }, i) => {
      if (!allowed[i]) return
      // No gate wired (unit tests, non-default services): permission-only
      // behaviour, nothing is hidden on module state.
      let locked: { module: string; plan?: string } | undefined
      if (
        option.requiresModuleEnabled &&
        moduleStates !== null &&
        moduleStates[option.product] !== "enabled"
      ) {
        const state = moduleStates[option.product]
        // A module the plan does not include is shown locked when the catalog asks for it (Q9), so
        // an owner can see the suite exists and what would unlock it. An entitled module the owner
        // switched off is a choice, not an advert, so it stays hidden.
        // `blocked_by_dependency` is the same not-included-yet shape (its dependency is what is
        // missing), so it follows the locked rule instead of vanishing (#1392: a member holding
        // only read:hr-goal/read:hr-review lost the whole HR section while the pages rendered).
        // A missing state is no answer at all — a snapshot stored before the module existed —
        // so it falls back to permission-only, like no gate. `off` and `winding_down` (switched
        // off after being live) stay hidden: the module gate refuses those routes.
        if (state === "locked" || state === "blocked_by_dependency") {
          if (!PRODUCT_MODULES[option.product].showLocked) return
          locked = {
            module: option.product,
            plan: planIncluding(option.product),
          }
        } else if (state === "off" || state === "winding_down") {
          return
        }
      }

      let item = items.get(row.headingId)
      if (!item) {
        item = {
          id: row.headingId,
          name: heading,
          label: labels.headings[heading],
          icon: row.headingIcon,
          options: [],
        }
        items.set(row.headingId, item)
      }

      item.options.push({
        id: row.optionId,
        name: option.name,
        label: labels.options[option.name],
        icon: row.optionIcon,
        path: row.optionPath,
        ...(locked ? { locked } : {}),
      })
    })

    // Override then registry (A3-02). Presentation only, applied after the permission gate.
    let overrides: SidebarOverride[] = []
    try {
      overrides = (await repository.listOverrides?.()) ?? []
    } catch {
      // a broken override read must never hide the sidebar; fall back to the registry
    }

    return ok({
      data: applySidebarOverrides([...items.values()], overrides, lang),
      msg: "Sidebar retrieved successfully",
    })
  }

  /** Call after seeding / editing headings or options. */
  async function invalidateCatalog(): Promise<void> {
    await cache.del(SIDEBAR_CATALOG_CACHE_KEY)
  }

  return { getForUser, invalidateCatalog }
}

export type SidebarService = ReturnType<typeof createSidebarService>

/** Dashboard-pattern module gate: entitlement snapshot module states. */
const moduleGate: SidebarModuleGate = {
  async getModuleStates(orgId) {
    const snapshot = await getEntitlementSnapshot(db, orgId)
    return Object.fromEntries(
      Object.entries(snapshot.modules).map(([key, value]) => [key, value.state])
    ) as Partial<Record<ProductModuleKey, ModuleState>>
  },
}

export function createDefaultSidebarService(): SidebarService {
  return createSidebarService({
    repository: createSidebarRepository({ db }),
    gate: createPermissionCheckerGate(),
    cache: new DummyCache(),
    modules: moduleGate,
  })
}

export const sidebarService = createDefaultSidebarService()
