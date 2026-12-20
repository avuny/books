import { afterEach, describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

import {
  onlineStatusSnapshot,
  subscribeOnlineStatus,
  useOnlineStatus,
} from "./use-online-status"

let captured: boolean | undefined

function Probe() {
  // Test probe: renderToString runs no effects, so the hook result is captured here.
  // eslint-disable-next-line react-hooks/globals
  captured = useOnlineStatus()
  return null
}

afterEach(() => {
  vi.unstubAllGlobals()
  captured = undefined
})

describe("useOnlineStatus (#624 shell slice 1)", () => {
  it("reads the browser's current connectivity", () => {
    vi.stubGlobal("navigator", { onLine: false })
    expect(onlineStatusSnapshot()).toBe(false)
    // Server rendering uses the server snapshot (online): the frame never
    // claims offline before the browser has had its say.
    renderToString(<Probe />)
    expect(captured).toBe(true)

    vi.stubGlobal("navigator", { onLine: true })
    expect(onlineStatusSnapshot()).toBe(true)
  })

  it("subscribes to online/offline and unsubscribes cleanly", () => {
    const listeners = new Map<string, () => void>()
    vi.stubGlobal("window", {
      addEventListener: (type: string, listener: () => void) =>
        listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    })
    const onChange = vi.fn()
    const unsubscribe = subscribeOnlineStatus(onChange)
    expect([...listeners.keys()].sort()).toEqual(["offline", "online"])

    listeners.get("offline")?.()
    listeners.get("online")?.()
    expect(onChange).toHaveBeenCalledTimes(2)

    unsubscribe()
    expect(listeners.size).toBe(0)
  })
})
