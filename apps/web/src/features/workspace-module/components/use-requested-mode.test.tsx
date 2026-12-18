import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

const state = vi.hoisted(() => ({
  pathname: "/organization/org-1/items",
  search: {} as Record<string, unknown>,
  memberId: "member-1" as string | undefined,
  memberPending: false,
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: state.pathname, search: state.search }),
}))

vi.mock("../workspace-api", () => ({
  useModePreferenceMember: () => ({
    memberId: state.memberId,
    isPending: state.memberPending,
    isError: false,
  }),
}))

import { modePreferenceKey } from "../lib"
import { useRequestedMode, type UseRequestedMode } from "./use-requested-mode"

const entries = new Map<string, string>()
let captured: UseRequestedMode | undefined

function Probe({ orgId = "org-1" }: { orgId?: string }) {
  // Test probe: renderToString runs no effects, so the hook result is captured here.
  // eslint-disable-next-line react-hooks/globals
  captured = useRequestedMode(orgId)
  return null
}

const render = (orgId?: string) => {
  renderToString(<Probe orgId={orgId} />)
  if (!captured) throw new Error("hook did not run")
  return captured
}

beforeEach(() => {
  entries.clear()
  captured = undefined
  state.pathname = "/organization/org-1/items"
  state.search = {}
  state.memberId = "member-1"
  state.memberPending = false
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => void entries.set(key, value),
      removeItem: (key: string) => void entries.delete(key),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  })
})

describe("useRequestedMode (#622 slice 4)", () => {
  it("requests the saved mode off the workspace route, so the shell keeps the member's mode", () => {
    entries.set(modePreferenceKey("member-1", "org-1"), "inventory")
    const mode = render()
    expect(mode.ready).toBe(true)
    expect(mode.requested).toEqual({ mode: "inventory", source: "saved" })
  })

  it("lets a workspace deep link beat the saved preference, without rewriting it", () => {
    entries.set(modePreferenceKey("member-1", "org-1"), "inventory")
    state.pathname = "/organization/org-1/workspace"
    state.search = { mode: "sales" }
    const mode = render()
    expect(mode.requested).toEqual({ mode: "sales", source: "url" })
    // Arrival via a shared link writes nothing.
    expect(entries.get(modePreferenceKey("member-1", "org-1"))).toBe(
      "inventory"
    )
  })

  it("asks for nothing with no saved preference, so the server default answers", () => {
    expect(render().requested).toEqual({ mode: undefined, source: "none" })
  })

  it("is not ready while the member loads and the URL names no mode", () => {
    entries.set(modePreferenceKey("member-1", "org-1"), "inventory")
    state.memberId = undefined
    state.memberPending = true
    const mode = render()
    expect(mode.ready).toBe(false)
    expect(mode.requested.mode).toBeUndefined()
  })

  it("is ready immediately for a deep link, even while the member loads", () => {
    state.pathname = "/organization/org-1/workspace"
    state.search = { mode: "pos" }
    state.memberId = undefined
    state.memberPending = true
    const mode = render()
    expect(mode.ready).toBe(true)
    expect(mode.requested).toEqual({ mode: "pos", source: "url" })
  })

  it("proceeds with no preference when the member cannot be loaded", () => {
    state.memberId = undefined
    state.memberPending = false
    const mode = render()
    expect(mode.ready).toBe(true)
    expect(mode.requested).toEqual({ mode: undefined, source: "none" })
    mode.saveMode("sales")
    expect(entries.size).toBe(0)
  })

  it("saves an explicit selection per member and org, but never POS", () => {
    const mode = render()
    mode.saveMode("inventory")
    expect(entries.get(modePreferenceKey("member-1", "org-1"))).toBe(
      "inventory"
    )
    mode.saveMode("pos")
    expect(entries.get(modePreferenceKey("member-1", "org-1"))).toBe(
      "inventory"
    )
    // Another org reads its own preference, never this org's.
    expect(render("org-2").requested).toEqual({
      mode: undefined,
      source: "none",
    })
  })

  it("clears a stale saved preference from storage", () => {
    entries.set(modePreferenceKey("member-1", "org-1"), "retired-mode")
    const mode = render()
    expect(mode.requested).toEqual({ mode: "retired-mode", source: "saved" })
    mode.clearStaleSavedMode()
    expect(entries.has(modePreferenceKey("member-1", "org-1"))).toBe(false)
  })

  it("never clears on a URL request", () => {
    entries.set(modePreferenceKey("member-1", "org-1"), "inventory")
    state.pathname = "/organization/org-1/workspace"
    state.search = { mode: "retired-mode" }
    render().clearStaleSavedMode()
    expect(entries.get(modePreferenceKey("member-1", "org-1"))).toBe(
      "inventory"
    )
  })
})
