/**
 * Types for apps/mobile/scripts/doctor.mjs (zero-dependency Node script).
 * The script is plain JavaScript so it runs before `pnpm install`;
 * this declaration file exists so TypeScript (vitest tests, `tsc --noEmit`)
 * can import it with types.
 */

export type CheckStatus = "pass" | "warn" | "fail" | "skip"

export interface CheckResult {
  id: string
  label: string
  status: CheckStatus
  detail: string
  fix?: string
}

export interface SpawnResult {
  ok: boolean
  stdout: string
  stderr: string
}

export interface DoctorDeps {
  platform?: string
  env?: Record<string, string | undefined>
  rootDir: string
  mobileDir: string
  exists?: (path: string) => boolean
  readFile?: (path: string) => string | null
  spawn?: (cmd: string, args: string[]) => SpawnResult
  android?: boolean
}

export interface DoctorReport {
  checks: CheckResult[]
  passed: number
  warned: number
  failed: number
  skipped: number
}

export declare const REQUIRED_NODE: string
export declare const REQUIRED_PNPM: string
export declare const REQUIRED_JAVA: number
export declare const REQUIRED_INOTIFY_WATCHES: number
export declare const WORKSPACE_PACKAGES: string[]
export declare const EMULATOR_IMAGE: string
export declare const EMULATOR_DEVICE: string

export declare function compareVersions(a: string, b: string): -1 | 0 | 1
export declare function checkNodeVersion(version: string): CheckResult
export declare function checkPnpmVersion(output: string | null): CheckResult
export declare function checkJavaVersion(output: string | null): CheckResult
export declare function checkInotifyLimit(
  value: string | null | undefined
): CheckResult
export declare function checkApiUrl(
  value: string | null | undefined
): CheckResult
export declare function parseDotEnv(content: string): Record<string, string>
export declare function parseAdbDevices(output: string): string[]
export declare function runChecks(options: DoctorDeps): DoctorReport
