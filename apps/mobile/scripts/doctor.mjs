#!/usr/bin/env node
/**
 * Mobile dev-environment preflight ("doctor").
 *
 * Checks the host before Metro starts and names whichever prerequisite is
 * missing, with the exact fix for it. Run it before the first start and
 * whenever the dev server refuses to start:
 *
 *   node apps/mobile/scripts/doctor.mjs            # from the repo root
 *   pnpm --filter @avuny/books-mobile doctor       # after pnpm install
 *
 * Exit code is 1 when any required check fails, 0 otherwise. Warnings do
 * not fail the run; they name something Metro works around (slowly) or
 * something that only matters for one route (emulator vs physical device).
 *
 * Flags:
 *   --no-android   Skip the Android SDK / emulator checks (Metro only).
 *   --help         Print usage.
 *
 * Zero dependencies and runnable before `pnpm install`: it uses only
 * node: builtins, so a fresh clone can run it with plain `node`.
 *
 * Issue #954: the app could not be started locally without a phone —
 * Metro's watchman crawl failed on the exhausted inotify limit, no dev
 * build was installed, and the web fallback did not run either. This
 * script catches the watchman/inotify failure and the missing emulator
 * pieces before Metro starts, instead of after.
 */

import { spawnSync } from "node:child_process"
import {
  accessSync,
  constants,
  existsSync,
  readFileSync,
  readdirSync,
} from "node:fs"
import { homedir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

export const REQUIRED_NODE = "20.19.0"
export const REQUIRED_PNPM = "11.25.0"
export const REQUIRED_JAVA = 17
export const REQUIRED_INOTIFY_WATCHES = 524288

/** Workspace packages the mobile app imports; all resolve from dist/. */
export const WORKSPACE_PACKAGES = ["contracts", "i18n", "sync", "utils", "zod"]

/** Emulator the CI preview job pins (PR #893); local runs use the same one. */
export const EMULATOR_IMAGE = "system-images;android-34;default;x86_64"
export const EMULATOR_DEVICE = "pixel_7"

/**
 * Compare two dotted version strings. Returns -1, 0 or 1.
 * A leading "v" is ignored; missing segments count as 0.
 */
export function compareVersions(a, b) {
  const parts = (v) =>
    String(v)
      .replace(/^v/, "")
      .split(".")
      .map((n) => parseInt(n, 10) || 0)
  const pa = parts(a)
  const pb = parts(b)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

function pass(id, label, detail) {
  return { id, label, status: "pass", detail }
}

function warn(id, label, detail, fix) {
  return { id, label, status: "warn", detail, fix }
}

function fail(id, label, detail, fix) {
  return { id, label, status: "fail", detail, fix }
}

function skip(id, label, detail) {
  return { id, label, status: "skip", detail }
}

/** Node >= 20.19.0 (repo engines field). */
export function checkNodeVersion(version) {
  const clean = String(version).replace(/^v/, "")
  if (compareVersions(clean, REQUIRED_NODE) < 0) {
    return fail(
      "node",
      "Node.js",
      `found ${clean}, need >= ${REQUIRED_NODE}`,
      `Install Node >= ${REQUIRED_NODE} (see https://nodejs.org) and re-run this script.`
    )
  }
  return pass("node", "Node.js", clean)
}

/** pnpm >= 11.25.0 (repo packageManager field). */
export function checkPnpmVersion(output) {
  if (output === null) {
    return fail(
      "pnpm",
      "pnpm",
      "not found on PATH",
      "Install pnpm 11.25.0: corepack enable && corepack prepare pnpm@11.25.0 --activate, " +
        "or: npm install -g pnpm@11.25.0. Then run: pnpm install --frozen-lockfile"
    )
  }
  const version = String(output).trim()
  if (compareVersions(version, REQUIRED_PNPM) < 0) {
    return fail(
      "pnpm",
      "pnpm",
      `found ${version}, need >= ${REQUIRED_PNPM}`,
      `Upgrade pnpm: corepack prepare pnpm@${REQUIRED_PNPM} --activate`
    )
  }
  return pass("pnpm", "pnpm", version)
}

/** java -version reports e.g. openjdk version "17.0.9". Gradle needs 17. */
export function checkJavaVersion(output) {
  if (output === null) {
    return fail(
      "java",
      "Java (Gradle needs 17)",
      "java was not found on PATH",
      "Install Temurin JDK 17 (https://adoptium.net) and make sure `java -version` reports 17."
    )
  }
  const match = String(output).match(/version "(\d+)(?:\.\d+)?/)
  if (!match) {
    return warn(
      "java",
      "Java (Gradle needs 17)",
      "could not parse `java -version` output",
      "Check `java -version` by hand; Gradle needs Java 17."
    )
  }
  const major = parseInt(match[1], 10)
  if (major < REQUIRED_JAVA) {
    return fail(
      "java",
      "Java (Gradle needs 17)",
      `found Java ${major}, need ${REQUIRED_JAVA}`,
      "Install Temurin JDK 17 (https://adoptium.net) and make sure `java -version` reports 17."
    )
  }
  return pass("java", "Java (Gradle needs 17)", `Java ${major}`)
}

/**
 * Linux inotify watch limit. Metro/Watchman crawl the whole monorepo
 * (metro.config.js sets watchFolders to the repo root), so the default
 * limit (often 8192) is exhausted and the crawl fails with ENOSPC; the
 * node crawler then fails the same way. 524288 is the value Watchman
 * recommends. `value` is the raw /proc file content (or null if unreadable).
 */
export function checkInotifyLimit(value) {
  if (value === null || value === undefined) {
    return warn(
      "inotify",
      "inotify max_user_watches",
      "could not be read (not Linux, or /proc is unavailable)",
      "On Linux, check it by hand: cat /proc/sys/fs/inotify/max_user_watches"
    )
  }
  const limit = parseInt(String(value).trim(), 10)
  if (Number.isNaN(limit)) {
    return warn(
      "inotify",
      "inotify max_user_watches",
      `unparsable value: ${JSON.stringify(value)}`,
      "Check it by hand: cat /proc/sys/fs/inotify/max_user_watches — it must be >= 524288."
    )
  }
  if (limit < REQUIRED_INOTIFY_WATCHES) {
    return fail(
      "inotify",
      "inotify max_user_watches",
      `found ${limit}, need >= ${REQUIRED_INOTIFY_WATCHES} (Metro watches the whole monorepo)`,
      "Raise the limit (needs sudo, then restart the dev server):\n" +
        "  echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf\n" +
        "  sudo sysctl -p"
    )
  }
  return pass("inotify", "inotify max_user_watches", String(limit))
}

/**
 * EXPO_PUBLIC_API_URL from apps/mobile/.env. The client (src/api/client.ts)
 * throws without it and gets 404s on every call without the /api prefix.
 * `localhost` is unreachable from an Android emulator (use 10.0.2.2).
 */
export function checkApiUrl(value) {
  if (value === null || value === undefined || value === "") {
    return fail(
      "env-api-url",
      "EXPO_PUBLIC_API_URL",
      "not set in apps/mobile/.env",
      "Copy apps/mobile/.env.example to apps/mobile/.env and set EXPO_PUBLIC_API_URL " +
        "(emulator: http://10.0.2.2:4000/api for the Node server, http://10.0.2.2:8787/api for wrangler dev)."
    )
  }
  const url = String(value).trim()
  if (!/\/api\/?$/.test(url) && !/\/api[?#]/.test(url)) {
    return fail(
      "env-api-url",
      "EXPO_PUBLIC_API_URL",
      `${url} — missing the /api prefix`,
      "Append /api: the server mounts every route under /api, so a URL without it gets 404s on every call."
    )
  }
  if (/^https?:\/\/localhost[:/]/.test(url)) {
    return warn(
      "env-api-url",
      "EXPO_PUBLIC_API_URL",
      `${url} — localhost is unreachable from an Android emulator`,
      "For the emulator, use the host loopback 10.0.2.2 instead of localhost " +
        "(e.g. http://10.0.2.2:4000/api). localhost is fine for Expo web, which runs in the host browser."
    )
  }
  return pass("env-api-url", "EXPO_PUBLIC_API_URL", url)
}

/** Parse KEY=value lines out of a .env file (comments and blanks ignored). */
export function parseDotEnv(content) {
  const out = {}
  for (const line of String(content).split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

/** `adb devices` output lists one connected target per line. */
export function parseAdbDevices(output) {
  const targets = []
  for (const line of String(output).split("\n")) {
    const match = line.match(/^(\S+)\s+(device|emulator)\b/)
    if (match) targets.push(match[1])
  }
  return targets
}

/**
 * Default system access. Tests inject stubs through `runChecks(deps)`.
 * `spawn` returns { ok, stdout, stderr }: ok is false when the command
 * does not exist (ENOENT) or exits non-zero; stdout/stderr are strings.
 */
export const defaultDeps = {
  platform: process.platform,
  env: process.env,
  exists: (p) => existsSync(p),
  readFile: (p) => {
    try {
      return readFileSync(p, "utf8")
    } catch {
      return null
    }
  },
  spawn: (cmd, args) => {
    try {
      const res = spawnSync(cmd, args, { encoding: "utf8" })
      if (res.error) return { ok: false, stdout: "", stderr: "" }
      return {
        ok: res.status === 0,
        stdout: res.stdout ?? "",
        stderr: res.stderr ?? "",
      }
    } catch {
      return { ok: false, stdout: "", stderr: "" }
    }
  },
}

function sdkDir(env) {
  const dir = env.ANDROID_HOME || env.ANDROID_SDK_ROOT
  return dir ? String(dir) : null
}

function avdDir(env) {
  if (env.ANDROID_AVD_HOME) return String(env.ANDROID_AVD_HOME)
  return join(homedir(), ".android", "avd")
}

function listAvds(deps, sdk) {
  const dir = avdDir(deps.env)
  if (!deps.exists(dir)) return []
  try {
    return readdirSync(dir)
      .filter((n) => n.endsWith(".avd"))
      .map((n) => n.slice(0, -4))
  } catch {
    return []
  }
}

/**
 * Run every check. `options`:
 *   platform, env, rootDir, mobileDir — where to look (CLI resolves them).
 *   exists, readFile, spawn — injectable system access (see defaultDeps).
 *   android — false skips the Android SDK / emulator checks.
 * Returns { checks, passed, warned, failed, skipped }.
 */
export function runChecks(options) {
  const deps = { ...defaultDeps, ...options }
  const { platform, env, rootDir, mobileDir } = deps
  const checks = []
  const push = (c) => checks.push(c)

  // 1. Node
  push(checkNodeVersion(process.version))

  // 2. pnpm
  const pnpm = deps.spawn("pnpm", ["--version"])
  push(checkPnpmVersion(pnpm.ok ? pnpm.stdout : null))

  // 3. Watchman (warn only: Metro falls back to the node crawler)
  const watchman = deps.spawn("watchman", ["--version"])
  if (watchman.ok) {
    push(pass("watchman", "Watchman", String(watchman.stdout).trim()))
  } else {
    push(
      warn(
        "watchman",
        "Watchman",
        "not found on PATH — Metro falls back to the node crawler",
        "Install Watchman, otherwise Metro watches with the node crawler and " +
          "the inotify limit below matters twice as much:\n" +
          "  macOS: brew install watchman\n" +
          "  Linux: sudo apt install watchman (or build from source — see the mobile README)"
      )
    )
  }

  // 4. inotify limit (Linux only)
  if (platform === "linux") {
    push(
      checkInotifyLimit(deps.readFile("/proc/sys/fs/inotify/max_user_watches"))
    )
  } else {
    push(
      skip(
        "inotify",
        "inotify max_user_watches",
        `not applicable on ${platform}`
      )
    )
  }

  // 5. .watchmanconfig at the repo root
  const watchmanConfig = join(rootDir, ".watchmanconfig")
  if (!deps.exists(watchmanConfig)) {
    push(
      fail(
        "watchmanconfig",
        ".watchmanconfig",
        "missing from the repo root",
        "It ships with the repo (issue #954). If you are on an old checkout, pull dev; " +
          "otherwise create it — see the mobile README."
      )
    )
  } else {
    try {
      const parsed = JSON.parse(deps.readFile(watchmanConfig) ?? "")
      if (
        Array.isArray(parsed.ignore_dirs) &&
        parsed.ignore_dirs.includes("node_modules")
      ) {
        push(
          pass(
            "watchmanconfig",
            ".watchmanconfig",
            "present, ignores node_modules"
          )
        )
      } else {
        push(
          warn(
            "watchmanconfig",
            ".watchmanconfig",
            "present but does not ignore node_modules",
            'Add "node_modules" to ignore_dirs so Watchman does not spend inotify ' +
              "watches on the dependency tree (see the mobile README)."
          )
        )
      }
    } catch {
      push(
        fail(
          "watchmanconfig",
          ".watchmanconfig",
          "present but not valid JSON",
          "Fix the JSON in .watchmanconfig at the repo root (see the mobile README for the contents)."
        )
      )
    }
  }

  // 6. Dependencies installed
  if (deps.exists(join(rootDir, "node_modules", ".pnpm"))) {
    push(pass("deps", "Dependencies installed", "node_modules/.pnpm exists"))
  } else {
    push(
      fail(
        "deps",
        "Dependencies installed",
        "node_modules/.pnpm is missing — dependencies are not installed",
        "From the repo root: pnpm install --frozen-lockfile"
      )
    )
  }

  // 7. Workspace packages built (their exports resolve from dist/)
  const missingDist = WORKSPACE_PACKAGES.filter(
    (pkg) => !deps.exists(join(rootDir, "packages", pkg, "dist", "index.js"))
  )
  if (missingDist.length === 0) {
    push(
      pass(
        "workspace-build",
        "Workspace packages built",
        "packages/*/dist exists"
      )
    )
  } else {
    push(
      fail(
        "workspace-build",
        "Workspace packages built",
        `not built: ${missingDist.join(", ")} (Metro resolves them from dist/)`,
        'From the repo root: pnpm --filter "@avuny/books-mobile^..." build'
      )
    )
  }

  // 8. .env / API URL
  const envFile = join(mobileDir, ".env")
  if (!deps.exists(envFile)) {
    push(
      fail(
        "env-api-url",
        "EXPO_PUBLIC_API_URL",
        "apps/mobile/.env does not exist",
        "Copy apps/mobile/.env.example to apps/mobile/.env and set EXPO_PUBLIC_API_URL " +
          "(emulator: http://10.0.2.2:4000/api for the Node server, http://10.0.2.2:8787/api for wrangler dev)."
      )
    )
  } else {
    push(
      checkApiUrl(parseDotEnv(deps.readFile(envFile) ?? "").EXPO_PUBLIC_API_URL)
    )
  }

  // 9. Android SDK / emulator / target (skipped with --no-android)
  if (options.android === false) {
    push(skip("android", "Android SDK / emulator", "skipped with --no-android"))
  } else {
    const sdk = sdkDir(env)
    const sdkOk = sdk !== null && deps.exists(sdk)
    if (!sdkOk) {
      push(
        fail(
          "android-sdk",
          "Android SDK",
          "ANDROID_HOME (or ANDROID_SDK_ROOT) is not set to an existing directory",
          "Install Android Studio (it sets up the SDK) or the command-line tools, then set:\n" +
            "  export ANDROID_HOME=$HOME/Android/Sdk   # Linux default\n" +
            "See the mobile README, 'Run on an Android emulator'."
        )
      )
    } else {
      push(pass("android-sdk", "Android SDK", sdk))
    }

    const java = deps.spawn("java", ["-version"])
    push(checkJavaVersion(java.ok ? java.stderr || java.stdout : null))

    const emulatorBin = sdk ? join(sdk, "emulator", "emulator") : null
    if (emulatorBin && deps.exists(emulatorBin)) {
      push(pass("emulator", "Android emulator binary", emulatorBin))
    } else {
      push(
        fail(
          "emulator",
          "Android emulator binary",
          sdk
            ? `no emulator binary under ${sdk}/emulator`
            : "no Android SDK, so no emulator binary",
          "Install the emulator and the pinned system image:\n" +
            `  sdkmanager "emulator" "${EMULATOR_IMAGE}"\n` +
            "See the mobile README, 'Run on an Android emulator'."
        )
      )
    }

    const adb = deps.spawn("adb", ["version"])
    const adbInSdk = sdk
      ? deps.exists(join(sdk, "platform-tools", "adb"))
      : false
    let adbOk = false
    if (adb.ok) {
      adbOk = true
      push(pass("adb", "adb", String(adb.stdout).trim().split("\n")[0]))
    } else if (adbInSdk) {
      adbOk = true
      push(
        pass(
          "adb",
          "adb",
          "platform-tools/adb exists in the SDK (not on PATH — add it: export PATH=$PATH:$ANDROID_HOME/platform-tools)"
        )
      )
    } else {
      push(
        fail(
          "adb",
          "adb",
          "not on PATH and not in $ANDROID_HOME/platform-tools",
          'Install platform-tools: sdkmanager "platform-tools" — then add it to PATH:\n' +
            "  export PATH=$PATH:$ANDROID_HOME/platform-tools"
        )
      )
    }

    if (!adbOk) {
      push(
        skip(
          "android-target",
          "Android target",
          "adb is not available — see the adb check"
        )
      )
    } else {
      const devices = deps.spawn("adb", ["devices"])
      const targets = devices.ok ? parseAdbDevices(devices.stdout) : []
      if (targets.length > 0) {
        push(
          pass(
            "android-target",
            "Android target",
            `connected: ${targets.join(", ")}`
          )
        )
      } else {
        const avds = listAvds(deps, sdk)
        if (avds.length > 0) {
          push(
            fail(
              "android-target",
              "Android target",
              "no emulator running and no device connected",
              `Start the emulator first: emulator -avd ${avds[0]} (available: ${avds.join(", ")})`
            )
          )
        } else {
          push(
            fail(
              "android-target",
              "Android target",
              "no emulator running, no device connected, and no AVD exists yet",
              "Create the AVD the README pins, then start it:\n" +
                `  avdmanager create avd -n avuny -k "${EMULATOR_IMAGE}" --device "${EMULATOR_DEVICE}"\n` +
                "  emulator -avd avuny"
            )
          )
        }
      }
    }

    if (platform === "linux") {
      let kvmOk = false
      try {
        accessSync("/dev/kvm", constants.R_OK | constants.W_OK)
        kvmOk = true
      } catch {
        kvmOk = false
      }
      if (kvmOk) {
        push(
          pass(
            "kvm",
            "KVM (emulator acceleration)",
            "/dev/kvm is readable and writable"
          )
        )
      } else {
        push(
          warn(
            "kvm",
            "KVM (emulator acceleration)",
            "/dev/kvm is not readable/writable — the emulator falls back to slow software emulation or fails to boot",
            "Give your user access to KVM (Linux, emulator only):\n" +
              "  sudo usermod -aG kvm $USER   # then log out and back in\n" +
              "Stopgap on a throwaway machine: sudo chmod 666 /dev/kvm"
          )
        )
      }
    } else {
      push(
        skip(
          "kvm",
          "KVM (emulator acceleration)",
          `not applicable on ${platform}`
        )
      )
    }
  }

  const passed = checks.filter((c) => c.status === "pass").length
  const warned = checks.filter((c) => c.status === "warn").length
  const failed = checks.filter((c) => c.status === "fail").length
  const skipped = checks.filter((c) => c.status === "skip").length
  return { checks, passed, warned, failed, skipped }
}

function printUsage() {
  console.log(`Mobile dev-environment preflight — issue #954.

Usage:
  node apps/mobile/scripts/doctor.mjs [--no-android] [--help]

Checks Node, pnpm, Watchman, the Linux inotify limit, .watchmanconfig,
installed dependencies, built workspace packages, apps/mobile/.env and
(the default) the Android SDK / emulator / connected target. Each failure
names the fix. Exit code is 1 when any required check fails.

  --no-android   Skip the Android SDK / emulator checks (Metro only).
  --help         Show this help.`)
}

function main(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    printUsage()
    return 0
  }
  const scriptDir = dirname(fileURLToPath(import.meta.url))
  const rootDir = resolve(scriptDir, "..", "..", "..")
  const mobileDir = join(rootDir, "apps", "mobile")
  const result = runChecks({
    rootDir,
    mobileDir,
    android: !argv.includes("--no-android"),
  })
  const mark = { pass: "✓", warn: "!", fail: "✗", skip: "-" }
  console.log("Mobile doctor — issue #954")
  for (const check of result.checks) {
    const line = `${mark[check.status]} ${check.status.toUpperCase().padEnd(4)} ${check.label}: ${check.detail}`
    console.log(line)
    if (check.fix) {
      for (const fixLine of check.fix.split("\n"))
        console.log(`      ${fixLine}`)
    }
  }
  console.log(
    `\n${result.passed} passed, ${result.warned} warnings, ${result.failed} failed, ${result.skipped} skipped.`
  )
  if (result.failed > 0) {
    console.log("Fix the failed checks above, then re-run this script.")
    return 1
  }
  return 0
}

// Run the CLI only when executed directly (importing the file runs no checks).
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main(process.argv.slice(2)))
}
