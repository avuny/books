import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))

export const WEB_ROOT = resolve(here, "../..")
export const REPO_ROOT = resolve(WEB_ROOT, "../..")

/** Ports differ from `pnpm dev` (4000 / 5173) so an e2e run never collides with your dev servers. */
export const API_PORT = 4100
export const WEB_PORT = 5174
/**
 * Hosts the e2e harness may talk to. `registerAccount`, `createOrganization` and `waitForOtp`
 * create real accounts and organizations, so a run pointed anywhere else writes to that
 * environment as a side effect of taking a screenshot and nothing reports it (#1054). Same rule,
 * and the same wording, as `assertLocalApi` in `apps/platform-web/e2e/captures/seeds.ts`.
 *
 * `::1` appears as `[::1]` in a URL's `hostname`, so both forms are accepted.
 */
const LOCAL_API_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"]

export function assertLocalApi(url: string): string {
  const { hostname } = new URL(url)
  if (!LOCAL_API_HOSTS.includes(hostname)) {
    throw new Error(
      `refusing to run against ${url}: the e2e harness creates accounts and organizations, so it runs only against a local API`
    )
  }
  return url
}

export const API_URL = assertLocalApi(`http://localhost:${API_PORT}`)
export const WEB_URL = `http://localhost:${WEB_PORT}`

/** Every message the API "sends" is appended here as JSON lines (CaptureMessageSender). */
export const OUTBOX_FILE = resolve(WEB_ROOT, ".e2e/outbox.jsonl")

export const SERVER_PACKAGE = "@avuny/books-server"
