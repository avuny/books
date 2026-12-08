/**
 * Tests for apps/mobile/scripts/doctor.mjs — the mobile dev-environment
 * preflight (issue #954). The pure check functions take values, so the
 * #954 failure (inotify limit exhausted, no dev build, no emulator) is
 * reproduced here with stubbed system access instead of a real broken
 * machine. `runChecks` takes injected `exists` / `readFile` / `spawn`
 * deps for the same reason.
 */
import { describe, expect, it } from "vitest"
import {
  checkApiUrl,
  checkInotifyLimit,
  checkJavaVersion,
  checkNodeVersion,
  checkPnpmVersion,
  compareVersions,
  parseAdbDevices,
  parseDotEnv,
  runChecks,
  type DoctorDeps,
} from "./doctor.mjs"

function baseStub(overrides: Partial<DoctorDeps> = {}): DoctorDeps {
  return {
    platform: "linux",
    env: { ANDROID_HOME: "/sdk" },
    rootDir: "/repo",
    mobileDir: "/repo/apps/mobile",
    exists: () => true,
    readFile: (path: string) => {
      if (path === "/proc/sys/fs/inotify/max_user_watches") return "524288"
      if (path === "/repo/.watchmanconfig")
        return JSON.stringify({ ignore_dirs: ["node_modules"] })
      if (path === "/repo/apps/mobile/.env")
        return "EXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api\n"
      return null
    },
    spawn: (cmd: string) => {
      if (cmd === "pnpm") return { ok: true, stdout: "11.25.0\n", stderr: "" }
      if (cmd === "watchman")
        return { ok: true, stdout: "2024.05.06.00\n", stderr: "" }
      if (cmd === "java")
        return {
          ok: true,
          stdout: "",
          stderr: 'openjdk version "17.0.9" 2023-10-17\n',
        }
      if (cmd === "adb")
        return {
          ok: true,
          stdout: "List of devices attached\nemulator-5554\tdevice\n",
          stderr: "",
        }
      return { ok: false, stdout: "", stderr: "" }
    },
    android: true,
    ...overrides,
  }
}

function find(report: ReturnType<typeof runChecks>, id: string) {
  const check = report.checks.find((c) => c.id === id)
  if (!check) throw new Error(`check ${id} did not run`)
  return check
}

describe("compareVersions", () => {
  it("orders dotted versions numerically, not lexicographically", () => {
    expect(compareVersions("20.19.0", "20.19.0")).toBe(0)
    expect(compareVersions("20.18.0", "20.19.0")).toBe(-1)
    expect(compareVersions("24.22.1", "20.19.0")).toBe(1)
    expect(compareVersions("11.9.0", "11.25.0")).toBe(-1)
    expect(compareVersions("v24.22.1", "24.22.1")).toBe(0)
    expect(compareVersions("17", "17.0.0")).toBe(0)
  })
})

describe("checkNodeVersion", () => {
  it("passes on the repo minimum and above", () => {
    expect(checkNodeVersion("v20.19.0").status).toBe("pass")
    expect(checkNodeVersion("v24.22.1").status).toBe("pass")
  })

  it("fails below the repo minimum", () => {
    const result = checkNodeVersion("v20.18.0")
    expect(result.status).toBe("fail")
    expect(result.fix).toContain("20.19.0")
  })
})

describe("checkPnpmVersion", () => {
  it("fails when pnpm is not installed and names the install", () => {
    const result = checkPnpmVersion(null)
    expect(result.status).toBe("fail")
    expect(result.fix).toContain("pnpm@11.25.0")
  })

  it("passes on 11.25.0 and fails below it", () => {
    expect(checkPnpmVersion("11.25.0\n").status).toBe("pass")
    expect(checkPnpmVersion("10.0.0").status).toBe("fail")
  })
})

describe("checkJavaVersion", () => {
  it("passes on Java 17 and fails on 11", () => {
    expect(checkJavaVersion('openjdk version "17.0.9" 2023-10-17').status).toBe(
      "pass"
    )
    expect(
      checkJavaVersion('openjdk version "11.0.20" 2023-07-18').status
    ).toBe("fail")
  })

  it("fails when java is missing", () => {
    expect(checkJavaVersion(null).status).toBe("fail")
  })
})

describe("checkInotifyLimit", () => {
  it("fails on the common Linux default and names the sysctl fix", () => {
    // 8192 is the default on most Linux systems — the exact #954 failure:
    // Watchman exhausts the watches, the crawl fails, the node crawler
    // fails the same way.
    const result = checkInotifyLimit("8192")
    expect(result.status).toBe("fail")
    expect(result.fix).toContain("fs.inotify.max_user_watches=524288")
    expect(result.fix).toContain("sysctl")
  })

  it("fails below the required limit and passes at or above it", () => {
    expect(checkInotifyLimit("63737").status).toBe("fail")
    expect(checkInotifyLimit("524288").status).toBe("pass")
    expect(checkInotifyLimit("1048576").status).toBe("pass")
  })

  it("warns (does not fail) when the limit cannot be read", () => {
    expect(checkInotifyLimit(null).status).toBe("warn")
    expect(checkInotifyLimit("not-a-number").status).toBe("warn")
  })
})

describe("checkApiUrl", () => {
  it("fails when unset", () => {
    expect(checkApiUrl(undefined).status).toBe("fail")
    expect(checkApiUrl("").status).toBe("fail")
  })

  it("fails without the /api prefix — the client gets 404s on every call", () => {
    const result = checkApiUrl("http://10.0.2.2:4000")
    expect(result.status).toBe("fail")
    expect(result.fix).toContain("/api")
  })

  it("warns on localhost, which an emulator cannot reach", () => {
    const result = checkApiUrl("http://localhost:4000/api")
    expect(result.status).toBe("warn")
    expect(result.fix).toContain("10.0.2.2")
  })

  it("passes on the emulator and production shapes", () => {
    expect(checkApiUrl("http://10.0.2.2:4000/api").status).toBe("pass")
    expect(checkApiUrl("http://10.0.2.2:8787/api").status).toBe("pass")
    expect(checkApiUrl("https://api.example.com/api").status).toBe("pass")
  })
})

describe("parseDotEnv", () => {
  it("parses KEY=value, ignores comments and blanks, strips quotes", () => {
    const parsed = parseDotEnv(
      '# comment\nEXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api\nEMPTY=\nQUOTED="x y"\n'
    )
    expect(parsed.EXPO_PUBLIC_API_URL).toBe("http://10.0.2.2:4000/api")
    expect(parsed.EMPTY).toBe("")
    expect(parsed.QUOTED).toBe("x y")
  })
})

describe("parseAdbDevices", () => {
  it("finds connected targets and ignores the header and offline rows", () => {
    expect(
      parseAdbDevices(
        "List of devices attached\nemulator-5554\tdevice\n0123456789\tunauthorized\n\n"
      )
    ).toEqual(["emulator-5554"])
    expect(parseAdbDevices("List of devices attached\n\n")).toEqual([])
  })
})

describe("runChecks", () => {
  it("passes with no failures when every prerequisite is present", () => {
    const report = runChecks(baseStub())
    expect(report.failed).toBe(0)
    expect(find(report, "node").status).toBe("pass")
    expect(find(report, "inotify").status).toBe("pass")
    expect(find(report, "workspace-build").status).toBe("pass")
    expect(find(report, "android-target").status).toBe("pass")
  })

  it("reproduces the #954 failure: low inotify limit plus missing watchman", () => {
    const report = runChecks(
      baseStub({
        readFile: (path: string) => {
          if (path === "/proc/sys/fs/inotify/max_user_watches") return "8192"
          if (path === "/repo/.watchmanconfig")
            return JSON.stringify({ ignore_dirs: ["node_modules"] })
          if (path === "/repo/apps/mobile/.env")
            return "EXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api\n"
          return null
        },
        spawn: (cmd: string) => {
          if (cmd === "pnpm")
            return { ok: true, stdout: "11.25.0\n", stderr: "" }
          if (cmd === "watchman") return { ok: false, stdout: "", stderr: "" }
          if (cmd === "java")
            return {
              ok: true,
              stdout: "",
              stderr: 'openjdk version "17.0.9"\n',
            }
          if (cmd === "adb")
            return {
              ok: true,
              stdout: "List of devices attached\nemulator-5554\tdevice\n",
              stderr: "",
            }
          return { ok: false, stdout: "", stderr: "" }
        },
      })
    )
    expect(find(report, "inotify").status).toBe("fail")
    expect(find(report, "inotify").fix).toContain("sysctl")
    // Missing watchman only warns: Metro falls back to the node crawler.
    expect(find(report, "watchman").status).toBe("warn")
    expect(report.failed).toBeGreaterThan(0)
  })

  it("fails when pnpm is missing, when .env is missing, and when dist is not built", () => {
    const missingPnpm = runChecks(
      baseStub({ spawn: () => ({ ok: false, stdout: "", stderr: "" }) })
    )
    expect(find(missingPnpm, "pnpm").status).toBe("fail")

    const missingEnv = runChecks(
      baseStub({ exists: (p) => !p.endsWith(".env") })
    )
    expect(find(missingEnv, "env-api-url").status).toBe("fail")

    const missingDist = runChecks(
      baseStub({ exists: (p) => !p.includes(`${"/"}dist${"/"}`) })
    )
    expect(find(missingDist, "workspace-build").status).toBe("fail")
    expect(find(missingDist, "workspace-build").fix).toContain("build")
  })

  it("fails when .watchmanconfig is missing from the repo root", () => {
    const report = runChecks(
      baseStub({ exists: (p) => !p.endsWith(".watchmanconfig") })
    )
    expect(find(report, "watchmanconfig").status).toBe("fail")
  })

  it("skips every Android check with android: false", () => {
    const report = runChecks(baseStub({ android: false, env: {} }))
    expect(find(report, "android").status).toBe("skip")
    expect(report.checks.some((c) => c.id === "android-sdk")).toBe(false)
    expect(report.checks.some((c) => c.id === "adb")).toBe(false)
    expect(report.failed).toBe(0)
  })

  it("fails the target check when no emulator runs and no AVD exists", () => {
    const report = runChecks(
      baseStub({
        exists: (p) => !p.endsWith(".avd") && !p.includes("avd"),
        spawn: (cmd: string) => {
          if (cmd === "pnpm")
            return { ok: true, stdout: "11.25.0\n", stderr: "" }
          if (cmd === "watchman") return { ok: true, stdout: "x\n", stderr: "" }
          if (cmd === "java")
            return {
              ok: true,
              stdout: "",
              stderr: 'openjdk version "17.0.9"\n',
            }
          if (cmd === "adb")
            return {
              ok: true,
              stdout: "List of devices attached\n\n",
              stderr: "",
            }
          return { ok: false, stdout: "", stderr: "" }
        },
      })
    )
    const target = find(report, "android-target")
    expect(target.status).toBe("fail")
    expect(target.fix).toContain("avdmanager create avd")
  })
})
