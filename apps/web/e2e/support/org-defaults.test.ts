import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  holdsOrgDefaultsOverride,
  readNewOrgDefaults,
  resetNewOrgDefaults,
  setNewOrgDefaults,
  SUITE_DEFAULTS,
} from "./org-defaults.ts"

// The helper shells out to the server's test-only script to write the row. Nothing here touches a
// database: what these cases pin is the lock, so the write is a mock that records whether it ran.
// `vi.hoisted` and `vi.mock` are lifted above the imports, so the helper sees the mock.
const { execFileMock } = vi.hoisted(() => ({ execFileMock: vi.fn() }))
vi.mock("node:child_process", () => ({ execFile: execFileMock }))

// Same path the helper computes (`join(tmpdir(), "avuny-e2e-org-defaults.lock")`). It is not
// exported, and exporting it only for a test would put the lock's location in the module's public
// surface for no other reason.
const LOCK = join(tmpdir(), "avuny-e2e-org-defaults.lock")

/**
 * The failure paths of the override lock (#1736 review, agent-002).
 *
 * The hazard these cover is a teardown writing the platform-wide defaults while another worker's
 * override is live: the lock file says who holds it, but a process that never took it was still
 * allowed to write, and the release that followed was a silent no-op. Now ownership is tracked in
 * the module and a reset without it refuses before any write.
 */
describe("the new-organization defaults override lock (#1736 review)", () => {
  beforeEach(async () => {
    execFileMock.mockReset()
    // promisify() hands the callback in last, so the mock has to answer in that shape.
    execFileMock.mockImplementation(
      (
        _command: unknown,
        _args: unknown,
        _options: unknown,
        callback: (
          error: null,
          output: { stdout: string; stderr: string }
        ) => void
      ) => callback(null, { stdout: "", stderr: "" })
    )
    process.env.TEST_DATABASE_URL =
      "postgres://avuny:avuny@localhost:5432/avuny_test"
    await unlink(LOCK).catch(() => {})
  })

  it("refuses a lock a live process holds, and writes nothing", async () => {
    // This process is alive, so the holder check treats the lock as taken.
    await writeFile(LOCK, String(process.pid))

    await expect(
      setNewOrgDefaults({ defaultPlanCode: "free", trialDays: 0 })
    ).rejects.toThrow(/Another spec is holding/)

    expect(execFileMock).not.toHaveBeenCalled()
    expect(holdsOrgDefaultsOverride()).toBe(false)
  })

  it("takes over a lock whose holder is gone, writes, and releases it", async () => {
    await writeFile(LOCK, "999999")

    await setNewOrgDefaults({ defaultPlanCode: "free", trialDays: 0 })
    expect(execFileMock).toHaveBeenCalledTimes(1)
    expect(holdsOrgDefaultsOverride()).toBe(true)

    await resetNewOrgDefaults()
    expect(execFileMock).toHaveBeenCalledTimes(2)
    expect(holdsOrgDefaultsOverride()).toBe(false)
  })

  it("refuses a teardown that does not hold the lock, and writes nothing", async () => {
    expect(holdsOrgDefaultsOverride()).toBe(false)

    await expect(resetNewOrgDefaults()).rejects.toThrow(
      /does not hold the override lock/
    )

    expect(execFileMock).not.toHaveBeenCalled()
  })

  it("reads the stored row back through the script read mode (#1859)", async () => {
    execFileMock.mockImplementation(
      (
        _command: unknown,
        _args: unknown,
        _options: unknown,
        callback: (
          error: null,
          output: { stdout: string; stderr: string }
        ) => void
      ) =>
        callback(null, {
          stdout: `noise\n${JSON.stringify(SUITE_DEFAULTS)}\n`,
          stderr: "",
        })
    )
    await expect(readNewOrgDefaults()).resolves.toEqual(SUITE_DEFAULTS)
    expect(execFileMock.mock.calls[0][1]).toContain("--read")
  })
})
