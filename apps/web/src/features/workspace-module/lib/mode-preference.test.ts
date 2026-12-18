import { describe, expect, it } from "vitest"

import {
  clearSavedMode,
  modePreferenceKey,
  readSavedMode,
  resolveRequestedMode,
  savedModeIsStale,
  writeSavedMode,
  type ModePreferenceStorage,
} from "./mode-preference"

const fakeStorage = (
  initial: Record<string, string> = {}
): ModePreferenceStorage & { entries: Map<string, string> } => {
  const entries = new Map(Object.entries(initial))
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  }
}

const throwingStorage: ModePreferenceStorage = {
  getItem: () => {
    throw new Error("private mode")
  },
  setItem: () => {
    throw new Error("quota")
  },
  removeItem: () => {
    throw new Error("private mode")
  },
}

describe("mode preference storage (#622 slice 4)", () => {
  it("keys by member and organization, versioned", () => {
    expect(modePreferenceKey("member-1", "org-1")).toBe(
      "avuny:mode-pref:v1:member-1:org-1"
    )
  })

  it("round-trips a saved mode for the same member and org only", () => {
    const storage = fakeStorage()
    expect(writeSavedMode(storage, "member-1", "org-1", "inventory")).toBe(true)
    expect(readSavedMode(storage, "member-1", "org-1")).toBe("inventory")
    // Another member on the shared device, and another org, see nothing.
    expect(readSavedMode(storage, "member-2", "org-1")).toBeUndefined()
    expect(readSavedMode(storage, "member-1", "org-2")).toBeUndefined()
  })

  it("never persists POS, and keeps the previous preference when POS is chosen", () => {
    const storage = fakeStorage()
    writeSavedMode(storage, "member-1", "org-1", "sales")
    expect(writeSavedMode(storage, "member-1", "org-1", "pos")).toBe(false)
    expect(readSavedMode(storage, "member-1", "org-1")).toBe("sales")
  })

  it("treats a stored pos as stale: cleared and never requested", () => {
    const storage = fakeStorage({
      [modePreferenceKey("member-1", "org-1")]: "pos",
    })
    expect(readSavedMode(storage, "member-1", "org-1")).toBeUndefined()
    expect(storage.entries.size).toBe(0)
  })

  it("reads and writes nothing without a member id (no unkeyed leak)", () => {
    const storage = fakeStorage()
    expect(writeSavedMode(storage, undefined, "org-1", "sales")).toBe(false)
    expect(storage.entries.size).toBe(0)
    expect(readSavedMode(storage, undefined, "org-1")).toBeUndefined()
    clearSavedMode(storage, undefined, "org-1")
  })

  it("is best-effort: storage failures never throw into the shell", () => {
    expect(readSavedMode(throwingStorage, "member-1", "org-1")).toBeUndefined()
    expect(writeSavedMode(throwingStorage, "member-1", "org-1", "sales")).toBe(
      false
    )
    expect(() =>
      clearSavedMode(throwingStorage, "member-1", "org-1")
    ).not.toThrow()
    expect(readSavedMode(null, "member-1", "org-1")).toBeUndefined()
    expect(writeSavedMode(undefined, "member-1", "org-1", "sales")).toBe(false)
  })

  it("clears only the named member and org", () => {
    const storage = fakeStorage()
    writeSavedMode(storage, "member-1", "org-1", "sales")
    writeSavedMode(storage, "member-1", "org-2", "inventory")
    clearSavedMode(storage, "member-1", "org-1")
    expect(readSavedMode(storage, "member-1", "org-1")).toBeUndefined()
    expect(readSavedMode(storage, "member-1", "org-2")).toBe("inventory")
  })
})

describe("resolveRequestedMode (#622 slice 4)", () => {
  it("lets an explicit URL mode beat the saved preference (deep link wins)", () => {
    expect(
      resolveRequestedMode({ urlMode: "inventory", savedMode: "sales" })
    ).toEqual({ mode: "inventory", source: "url" })
  })

  it("honours an explicit POS deep link", () => {
    expect(
      resolveRequestedMode({ urlMode: "pos", savedMode: "sales" })
    ).toEqual({ mode: "pos", source: "url" })
  })

  it("requests the saved mode when the URL names none", () => {
    expect(
      resolveRequestedMode({ urlMode: undefined, savedMode: "sales" })
    ).toEqual({ mode: "sales", source: "saved" })
  })

  it("asks for nothing with neither, so the server default answers", () => {
    expect(
      resolveRequestedMode({ urlMode: undefined, savedMode: undefined })
    ).toEqual({ mode: undefined, source: "none" })
  })

  it("never requests a saved POS", () => {
    expect(
      resolveRequestedMode({ urlMode: undefined, savedMode: "pos" })
    ).toEqual({ mode: undefined, source: "none" })
  })
})

describe("savedModeIsStale (#622 slice 4)", () => {
  const saved = { mode: "sales", source: "saved" as const }

  it("is stale when the server fell back from the saved mode", () => {
    expect(
      savedModeIsStale({
        requested: saved,
        fallbackApplied: true,
        selectedModeId: "accounting",
      })
    ).toBe(true)
  })

  it("is stale when the server selected a different mode, flag or not", () => {
    expect(
      savedModeIsStale({
        requested: saved,
        fallbackApplied: false,
        selectedModeId: "accounting",
      })
    ).toBe(true)
  })

  it("is fresh when the saved mode was selected", () => {
    expect(
      savedModeIsStale({
        requested: saved,
        fallbackApplied: false,
        selectedModeId: "sales",
      })
    ).toBe(false)
  })

  it("never clears on a stale deep link: a shared URL is not the recipient's preference", () => {
    expect(
      savedModeIsStale({
        requested: { mode: "gone", source: "url" },
        fallbackApplied: true,
        selectedModeId: "accounting",
      })
    ).toBe(false)
  })
})
