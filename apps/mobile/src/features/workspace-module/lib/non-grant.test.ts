import { describe, expect, it, vi } from "vitest"

// workspace-api imports the real client, which throws without
// EXPO_PUBLIC_API_URL; mock it as workspace-api.test.ts does.
vi.mock("../../../api/client", () => {
  class ApiError extends Error {
    status: number
    constructor(method: string, path: string, status: number) {
      super(`${method} ${path} failed with ${status}`)
      this.name = "ApiError"
      this.status = status
    }
  }
  return { ApiError, apiClient: { get: vi.fn() } }
})
import type { ModeWorkspaceResponse } from "@avuny/contracts/navigation"
import type { MobileDestinationRoute } from "../../../lib/navigation/mobile-destinations"
import { workspacePath } from "../workspace-api"
import { deriveMobileShellModel } from "./mobile-shell-state"
import {
  modePreferenceKey,
  writeSavedMode,
  type ModePreferenceStorage,
} from "./mode-preference"
import { navigationCacheKey, parseNavigationCache } from "./navigation-cache"

/**
 * #623 slice 3, criterion 3: application composition never grants
 * module entitlement or business permissions. The mobile half of
 * that proof — everything this feature derives, selects, persists
 * or requests is presentation only:
 *
 * 1. Boundary scan — no workspace-module source imports or names
 *    entitlement/RBAC grant machinery, so composition code cannot
 *    quietly start minting authority (same glob technique as the
 *    slice-2 offline-continuity boundary test).
 * 2. Selection cannot widen — deriving under any override
 *    (offered, unoffered, POS) only ever surfaces destinations the
 *    server response already offered, locked stays locked and
 *    never primary, and the selected mode is always an offered one.
 * 3. Stale/tampered cache cannot widen access — a schema-valid but
 *    edited envelope still dual-gates to advertised routes, and
 *    the derived model carries no entitlement/permission fields
 *    at all, so there is nothing in it an endpoint could honour.
 *    The server half (composition + selection still denied at the
 *    module gate) is pinned in the server workspace spec.
 * 4. Persisted/requested state is a mode id and nothing else — the
 *    preference stores the bare mode string and the workspace
 *    request carries only `platform` + `mode` parameters.
 *
 * Fixtures are synthetic (the real mobile response is empty today:
 * `ready.mobile` is false everywhere, so the shell is inert).
 */
// @ts-expect-error — import.meta.glob has no types in this app; vitest provides it at runtime.
const SOURCES = import.meta.glob("../**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

describe("non-grant boundary (#623 slice 3)", () => {
  it("workspace-module sources never touch entitlement/permission grant machinery", () => {
    const banned = [
      /from\s+['"]@avuny\/entitlements['"/]/,
      /from\s+['"][^'"]*(rbac|permissions?|entitlements?)['"/]/,
      /\b(grantsAll|canAccess|hasPermission|isModuleEffective|isModuleEnabled)\b/,
      /\b(entitled|permissionKeys)\s*[:=]/,
    ]
    const files = Object.entries(SOURCES).filter(
      ([rel]) => !rel.endsWith(".test.ts")
    )
    expect(files.length).toBeGreaterThan(0)
    for (const [file, text] of files) {
      for (const pattern of banned) {
        expect(text, `${file}: matches ${pattern}`).not.toMatch(pattern)
      }
    }
  })
})

function route(destinationId: string): MobileDestinationRoute {
  return {
    destinationId,
    expoRoute: `/(tabs)/${destinationId}`,
    routeFile: "app/(tabs)/index.tsx",
    screenFile: "features/dashboard-module/index.tsx",
    status: "ready",
    reason: "fixture",
  }
}

function destination(key: string, locked = false) {
  return {
    key,
    label: key,
    icon: "box",
    route: `/${key}`,
    permissionKeys: [`read:${key}`],
    ...(locked ? { locked: { module: "inventory", plan: "pro" } } : {}),
  }
}

function mode(modeId: string, keys: string[], lockedKeys: string[] = []) {
  return {
    modeId,
    label: modeId,
    icon: "box",
    layout: modeId === "pos" ? "pos" : "standard",
    applicationKey: "general",
    versionId: "v1",
    isDefault: modeId === "inventory",
    sections: [
      {
        key: "main",
        label: "Main",
        icon: "box",
        destinations: keys.map((key) =>
          destination(key, lockedKeys.includes(key))
        ),
      },
    ],
  }
}

// Server offered inventory (one open + one locked destination) and
// sales. POS and every other mode were NOT offered to this member.
const RESPONSE: ModeWorkspaceResponse = {
  orgId: "org-1",
  applications: [],
  globals: [destination("global.overview")],
  selectedModeId: "inventory",
  fallbackApplied: false,
  availableModes: [
    mode(
      "inventory",
      ["inventory.items", "inventory.warehouses"],
      ["inventory.warehouses"]
    ),
    mode("sales", ["sales.orders"]),
  ],
  widgets: [],
  version: 1,
}

const ADVERTISED = [
  route("inventory.items"),
  route("inventory.warehouses"),
  route("sales.orders"),
  route("global.overview"),
]

const OFFERED_IDS = new Set([
  "inventory.items",
  "inventory.warehouses",
  "sales.orders",
  "global.overview",
])

function derive(override?: string, data: ModeWorkspaceResponse = RESPONSE) {
  return deriveMobileShellModel(data, {
    advertised: ADVERTISED,
    declaredPrimariesByMode: {
      inventory: ["inventory.warehouses", "inventory.items"],
      sales: ["sales.orders"],
    },
    selectedModeIdOverride: override,
    presentation: { source: "cache", fetchedAt: 1 },
  })
}

describe("selecting/composing a mode grants nothing (#623 slice 3)", () => {
  it("no override — offered, unoffered or POS — widens beyond the server offer", () => {
    for (const override of [
      undefined,
      "inventory",
      "sales",
      "pos",
      "accounting",
      "admin",
      "",
    ]) {
      const model = derive(override)
      expect(model.visible).toBe(true)
      if (!model.visible) continue
      // The selected mode is always one the server offered; an
      // unoffered selection is ignored, never invented.
      expect(["inventory", "sales"]).toContain(model.selectedModeId)
      const shown = [
        ...model.primaries,
        ...model.moreSections.flatMap((s) => s.destinations),
        ...model.globals,
      ]
      for (const dest of shown) {
        expect(OFFERED_IDS.has(dest.id)).toBe(true)
      }
      // Locked stays a non-primary signpost under every selection.
      const locked = shown.find((d) => d.id === "inventory.warehouses")
      if (model.selectedModeId === "inventory") {
        expect(locked?.locked).toEqual({ module: "inventory", plan: "pro" })
        expect(model.primaries.map((d) => d.id)).not.toContain(
          "inventory.warehouses"
        )
      }
    }
  })

  it("derivation does not mutate the response into authority", () => {
    const before = JSON.stringify(RESPONSE)
    derive("sales")
    derive("pos")
    expect(JSON.stringify(RESPONSE)).toBe(before)
  })

  it("the derived model carries no entitlement or permission fields", () => {
    const model = derive("inventory")
    expect(model.visible).toBe(true)
    const serialised = JSON.stringify(model)
    expect(serialised).not.toContain("permissionKeys")
    expect(serialised).not.toContain("entitled")
    expect(serialised).not.toContain("read:")
  })

  it("a tampered cached envelope still dual-gates and mints no authority", () => {
    // Schema-valid but edited on disk: locked stripped, an
    // unadvertised destination and an unoffered mode injected.
    const tampered: ModeWorkspaceResponse = {
      ...RESPONSE,
      availableModes: [
        mode("inventory", [
          "inventory.items",
          "inventory.warehouses",
          "hr.payroll",
        ]),
        mode("accounting", ["inventory.items"]),
      ],
    }
    const raw = JSON.stringify({
      v: 1,
      memberId: "member-1",
      orgId: "org-1",
      platform: "mobile",
      fetchedAt: 1_700_000_000_000,
      response: tampered,
    })
    const envelope = parseNavigationCache(
      raw,
      "member-1",
      "org-1",
      1_700_000_000_000
    )
    expect(envelope).toBeDefined()
    const model = derive("inventory", envelope!.response)
    expect(model.visible).toBe(true)
    if (!model.visible) return
    const shownIds = [
      ...model.primaries,
      ...model.moreSections.flatMap((s) => s.destinations),
      ...model.globals,
    ].map((d) => d.id)
    // The injected destination has no advertised mobile route, so
    // the dual gate excludes it however the cache was edited.
    expect(shownIds).not.toContain("hr.payroll")
    // Even where presentation was edited, the model holds no
    // entitlement/permission claim an endpoint could honour; the
    // destination endpoint re-authorizes (server spec pins this).
    expect(JSON.stringify(model)).not.toContain("permissionKeys")
    expect(JSON.stringify(model)).not.toContain("entitled")
    // The cache key itself is member+org scoped presentation state.
    expect(navigationCacheKey("member-1", "org-1")).toBe(
      "avuny.nav-cache.v1.member-1.org-1"
    )
  })

  it("the persisted preference is a bare mode id, and the request asks for a mode only", async () => {
    const store = new Map<string, string>()
    const storage: ModePreferenceStorage = {
      get: async (key) => store.get(key) ?? null,
      set: async (key, value) => {
        store.set(key, value)
      },
      remove: async (key) => {
        store.delete(key)
      },
    }
    await writeSavedMode(storage, "member-1", "org-1", "sales")
    expect([...store.entries()]).toEqual([
      [modePreferenceKey("member-1", "org-1"), "sales"],
    ])

    for (const path of [
      workspacePath("org-1", "sales"),
      workspacePath("org-1", "pos"),
      workspacePath("org-1", undefined),
      // A crafted mode value cannot smuggle extra parameters.
      workspacePath("org-1", "sales&entitled=true&permission=read:item"),
    ]) {
      const params = new URLSearchParams(path.split("?")[1])
      expect([...params.keys()].sort()).toEqual(
        path.includes("mode=") ? ["mode", "platform"] : ["platform"]
      )
      expect(params.get("platform")).toBe("mobile")
    }
  })
})
