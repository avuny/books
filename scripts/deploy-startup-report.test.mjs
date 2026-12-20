import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { parseWranglerLog, renderSummary, warningFor } from "./deploy-startup-report.mjs"

/**
 * The fragments below are copied from the real v0.10.0 deploy (run 50529393902, commit 8afa9714),
 * not invented: attempt 1 was refused with 10021 twice, attempt 2 uploaded the same bytes and
 * printed a startup figure. A parser tested only against a shape we wish wrangler printed would
 * pass here and tell us nothing on the next release.
 */
const API_SUCCESS = `
 ⛅️ wrangler 4.151.0
Total Upload: 7596.83 KiB / gzip: 1255.53 KiB
Your Worker has access to the following bindings:
  Worker Startup Time: 683 ms
Uploaded hono-worker-api (5.29 sec)
Deployed hono-worker-api triggers (0.97 sec)
  https://hono-worker-api.khaledeveloper.workers.dev
Current Version ID: 6369ff2f-1e3e-49c2-a888-eef50d669ce7
`

const API_REFUSED = `
 ⛅️ wrangler 4.151.0
Total Upload: 7596.83 KiB / gzip: 1255.53 KiB
✘ [ERROR] Your Worker failed validation because it exceeded startup limits.

  A request to the Cloudflare API (/accounts/***/workers/scripts/hono-worker-api/versions) failed.

  - Error: Script startup exceeded CPU time limit. [code: 10021]
`

const WEB_SUCCESS = `
 ⛅️ wrangler 4.151.0 (update available 4.176.0)
Uploaded 250 of 250 assets
✨ Success! Uploaded 250 files (58 already uploaded) (1.28 sec)
Uploaded avuny-books-web (3.47 sec)
Deployed avuny-books-web triggers (0.36 sec)
Current Version ID: 524b45fa-9bff-44aa-8ce8-881fbf85b554
`

describe("parseWranglerLog — the deploy's own numbers (#1872)", () => {
  it("reads the startup figure wrangler printed on the attempt that shipped", () => {
    const parsed = parseWranglerLog(API_SUCCESS)
    assert.equal(parsed.startupMs, 683)
  })

  it("counts a 10021 refusal, including the code in a Cloudflare error line", () => {
    const parsed = parseWranglerLog(API_REFUSED)
    assert.ok(parsed.refusals >= 1)
    assert.equal(parsed.startupMs, null)
  })

  it("counts the code on its own, without the phrase that describes it", () => {
    const parsed = parseWranglerLog("A request to the Cloudflare API failed.\n  - Error: [code: 10021]\n")
    assert.equal(parsed.refusals, 1)
  })

  it("counts two refusals when the code appears twice, which is what a retry inside one log looks like", () => {
    const parsed = parseWranglerLog(`${API_REFUSED}\n${API_REFUSED}`)
    assert.equal(parsed.refusals, 2)
  })

  it("keeps the last startup figure when a step retried, because the last attempt is what shipped", () => {
    const retried = `${API_REFUSED}\n  Worker Startup Time: 512 ms\n${API_SUCCESS}`
    const parsed = parseWranglerLog(retried)
    assert.equal(parsed.startupMs, 683)
  })

  it("collects the uploads and version ids for the API Worker", () => {
    const parsed = parseWranglerLog(API_SUCCESS)
    assert.deepEqual(parsed.uploads, [{ name: "hono-worker-api", seconds: 5.29 }])
    assert.deepEqual(parsed.versionIds, ["6369ff2f-1e3e-49c2-a888-eef50d669ce7"])
  })

  it("collects the asset upload and version id for the web Worker", () => {
    const parsed = parseWranglerLog(WEB_SUCCESS)
    assert.deepEqual(parsed.uploads, [{ name: "avuny-books-web", seconds: 3.47 }])
    assert.deepEqual(parsed.versionIds, ["524b45fa-9bff-44aa-8ce8-881fbf85b554"])
    assert.equal(parsed.startupMs, null)
  })

  it("does not count a line that merely mentions the code without an error context", () => {
    const parsed = parseWranglerLog("Note: the retry below is only for 10021 and nothing else.\n")
    assert.equal(parsed.refusals, 0)
  })

  it("returns nulls and zeros for a missing or empty log rather than throwing", () => {
    for (const input of [undefined, null, ""]) {
      const parsed = parseWranglerLog(input)
      assert.equal(parsed.startupMs, null)
      assert.deepEqual(parsed.uploads, [])
      assert.deepEqual(parsed.versionIds, [])
      assert.equal(parsed.refusals, 0)
    }
  })
})

describe("a refused-then-passed deploy — the history #1872 asks for", () => {
  // The shape the deploy step now produces: `tee -a` keeps attempt 1's refusal in front of
  // attempt 2's success, so one log carries both. Before that fix the retry truncated attempt 1
  // and this case rendered `10021 refusals | 0` (agent-028, agent-029, agent-022 on #1874).
  const COMBINED = API_REFUSED + API_SUCCESS

  it("counts the refusal and still reports the startup figure of the attempt that shipped", () => {
    const parsed = parseWranglerLog(COMBINED)
    assert.equal(parsed.refusals, 1)
    assert.equal(parsed.startupMs, 683)
  })

  it("says so in the summary row, not only in the exit code", () => {
    const summary = renderSummary({ worker: "api", commit: "8afa9714", parsed: parseWranglerLog(COMBINED), warnAboveMs: 600 })
    assert.match(summary, /\| 10021 refusals \| 1 \|/)
    assert.match(summary, /\| Worker Startup Time \| 683 ms \|/)
  })

  it("annotates a warning that names the refusal", () => {
    const warning = warningFor({ worker: "api", parsed: parseWranglerLog(COMBINED), warnAboveMs: 600 })
    assert.match(warning, /10021/)
    assert.match(warning, /1 time/)
  })
})

describe("the workflow wiring — the log the reporter reads", () => {
  // The parser was always right; the shell was not. These pin the wiring that made the combined
  // case reachable at all, so a future edit cannot quietly put the truncation back.
  const deploy = readFileSync(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8")
  // Scoped to the API step: the web step deploys once, so its plain `tee` is correct and is not
  // what this pins.
  const apiStep = deploy.slice(deploy.indexOf("Deploy API (Worker)"), deploy.indexOf("Deploy web app"))

  it("appends every attempt's log instead of truncating it on the retry", () => {
    assert.match(apiStep, /\| tee -a "\$log"/)
    assert.doesNotMatch(apiStep, /\| tee "\$log"/)
  })

  it("says the log holds every attempt, since the reporter reads all of it", () => {
    assert.match(apiStep, /holds every attempt/)
  })
})

describe("renderSummary — what the run keeps", () => {
  const parsed = parseWranglerLog(API_SUCCESS)
  const summary = renderSummary({ worker: "api", commit: "8afa9714", parsed, warnAboveMs: 600 })

  it("carries the worker, the commit and the startup figure", () => {
    assert.match(summary, /\| Worker \| api \|/)
    assert.match(summary, /`8afa9714`/)
    assert.match(summary, /683 ms/)
  })

  it("says where the figure came from and that it is not a gate", () => {
    assert.match(summary, /not the measurement Cloudflare's validation takes/)
    assert.match(summary, /never a gate/)
  })

  it("still renders when the log printed nothing usable", () => {
    const empty = renderSummary({ worker: "api", commit: null, parsed: parseWranglerLog(""), warnAboveMs: 600 })
    assert.match(empty, /not printed by this log/)
    assert.match(empty, /not given/)
  })
})

describe("warningFor — a warning, never a failure", () => {
  it("warns about a 10021 refusal and names how many", () => {
    const warning = warningFor({ worker: "api", parsed: parseWranglerLog(API_REFUSED), warnAboveMs: 600 })
    assert.match(warning, /10021/)
    assert.match(warning, /1 time/)
  })

  it("warns when the startup figure crosses the line, and says it is not a failure", () => {
    const warning = warningFor({ worker: "api", parsed: parseWranglerLog(API_SUCCESS), warnAboveMs: 600 })
    assert.match(warning, /683 ms/)
    assert.match(warning, /Not a failure/)
  })

  it("stays quiet when the figure is under the line and nothing was refused", () => {
    const parsed = parseWranglerLog("  Worker Startup Time: 363 ms\nUploaded hono-worker-api (4.00 sec)")
    assert.equal(warningFor({ worker: "api", parsed, warnAboveMs: 600 }), null)
  })
})

describe("the command itself — exit 0 whatever it reads", () => {
  it("writes the summary file and exits 0 on a refused log", () => {
    const dir = mkdtempSync(join(tmpdir(), "startup-report-"))
    const log = join(dir, "api.log")
    const out = join(dir, "summary.md")
    writeFileSync(log, API_REFUSED)

    const stdout = execFileSync(process.execPath, [
      "scripts/deploy-startup-report.mjs",
      "--worker",
      "api",
      "--log",
      log,
      "--commit",
      "8afa9714",
      "--summary-out",
      out,
    ]).toString()

    assert.match(stdout, /::warning::/)
    assert.match(readFileSync(out, "utf8"), /\| 10021 refusals \| 1 \|/)
  })

  it("exits 0 when the log does not exist at all, because a release must not fail on this", () => {
    const dir = mkdtempSync(join(tmpdir(), "startup-report-"))
    const out = join(dir, "summary.md")
    execFileSync(process.execPath, [
      "scripts/deploy-startup-report.mjs",
      "--worker",
      "api",
      "--log",
      join(dir, "does-not-exist.log"),
      "--summary-out",
      out,
    ])
    assert.match(readFileSync(out, "utf8"), /not printed by this log/)
  })
})
