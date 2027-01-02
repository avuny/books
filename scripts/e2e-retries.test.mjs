import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

const withReport = (report, args = ["1/12"], env = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "e2e-retries-"))
  const file = join(dir, "results.json")
  writeFileSync(file, typeof report === "string" ? report : JSON.stringify(report))
  const result = spawnSync(process.execPath, ["./scripts/e2e-retries.mjs", file, ...args], {
    encoding: "utf8",
    env: { ...process.env, GITHUB_STEP_SUMMARY: join(dir, "summary.md"), ...env },
  })
  const summary = (() => {
    try {
      return spawnSync(process.execPath, ["-e", `process.stdout.write(require("node:fs").readFileSync(${JSON.stringify(join(dir, "summary.md"))}, "utf8"))`], { encoding: "utf8" }).stdout
    } catch {
      return ""
    }
  })()
  rmSync(dir, { recursive: true, force: true })
  return { result, summary }
}

const suite = (specs, extra = {}) => ({
  suites: [{ title: "", file: "specs/data-import-failures.e2e.ts", specs, suites: [], ...extra }],
})

const spec = (title, tests, line = 118) => ({ title, line, file: "specs/data-import-failures.e2e.ts", tests })

// The failing direction comes first: this step exists to name a retried test, so the test that proves
// it names one is the one that would catch the step quietly reporting nothing (#931).
test("a retried test is named with its project, shard and first-attempt error", () => {
  const report = suite([
    spec("rejects a row with an unknown unit", [
      {
        projectName: "chromium",
        status: "flaky",
        results: [
          {
            status: "failed",
            retry: 0,
            error: { message: "Error: expect(received).toBe(expected)\n\nExpected: true\nReceived: false" },
          },
          { status: "passed", retry: 1 },
        ],
      },
    ]),
  ])
  const { result, summary } = withReport(report)
  assert.equal(result.status, 0, "a retried test must never redden the job")
  assert.match(result.stdout, /e2e retry report \(shard 1\/12\): 1 test\(s\), 1 retried/)
  assert.match(result.stdout, /chromium {2}specs\/data-import-failures\.e2e\.ts:118 > rejects a row with an unknown unit/)
  assert.match(result.stdout, /attempts: 2, last attempt: passed \(test status: flaky\)/)
  assert.match(result.stdout, /first attempt: Error: expect\(received\)\.toBe\(expected\) Expected: true Received: false/)
  assert.match(result.stdout, /::warning file=specs\/data-import-failures\.e2e\.ts,line=118,title=retried on chromium \(shard 1\/12\)/)
  assert.match(summary, /1 retried/)
})

test("a clean report says so and names no warning", () => {
  const report = suite([
    spec("imports a csv", [{ projectName: "chromium", status: "expected", results: [{ status: "passed", retry: 0 }] }]),
    spec("rejects a row with an unknown unit", [
      { projectName: "chromium", status: "expected", results: [{ status: "passed", retry: 0 }] },
    ]),
  ])
  const { result } = withReport(report)
  assert.equal(result.status, 0)
  assert.match(result.stdout, /2 test\(s\), 0 retried/)
  assert.match(result.stdout, /No test in this report was retried/)
  assert.doesNotMatch(result.stdout, /::warning/)
})

test("a test that passes on its first attempt is not reported, retries configured or not", () => {
  const report = suite([
    spec("passes first time", [{ projectName: "chromium-org-defaults", status: "expected", results: [{ status: "passed", retry: 0 }] }]),
  ])
  const { result } = withReport(report)
  assert.match(result.stdout, /0 retried/)
  assert.doesNotMatch(result.stdout, /passes first time/)
})

test("nested suites are walked, so a retry cannot hide one level down", () => {
  const report = {
    suites: [
      {
        title: "",
        file: "specs/import.e2e.ts",
        specs: [],
        suites: [
          {
            title: "data import",
            // No `file` on this spec: it inherits the suite's, which is the shape Playwright writes
            // when a spec sits under a describe block.
            specs: [
              {
                title: "nested retry",
                line: 42,
                tests: [
                  {
                    projectName: "chromium",
                    status: "flaky",
                    results: [{ status: "failed", error: { message: "boom" } }, { status: "passed" }],
                  },
                ],
              },
            ],
            suites: [],
          },
        ],
      },
    ],
  }
  const { result } = withReport(report)
  assert.match(result.stdout, /specs\/import\.e2e\.ts:42 > nested retry/)
  assert.match(result.stdout, /first attempt: boom/)
})

test("a missing report exits 0 and says so, so a shard without one cannot redden a green run", () => {
  const result = spawnSync(process.execPath, ["./scripts/e2e-retries.mjs", "/nonexistent/results.json", "4/12"], { encoding: "utf8" })
  assert.equal(result.status, 0)
  assert.match(result.stdout, /no JSON report at \/nonexistent\/results\.json; nothing to report/)
})

test("an unreadable report exits 0 and says why rather than throwing", () => {
  const { result } = withReport("{ not json")
  assert.equal(result.status, 0)
  assert.match(result.stdout, /could not read .*nothing to report/)
})

test("the first-attempt error is flattened to one line, because an annotation ends at a newline", () => {
  const report = suite([
    spec("multi-line error", [
      { projectName: "chromium", status: "flaky", results: [{ status: "failed", error: { message: "line one\nline two\r\nline three" } }, { status: "passed" }] },
    ]),
  ])
  const { result } = withReport(report)
  assert.match(result.stdout, /first attempt: line one line two line three/)
  const annotation = result.stdout.split("\n").find((l) => l.startsWith("::warning"))
  assert.ok(annotation, "a retried test must produce an annotation")
  assert.doesNotMatch(annotation, /\r/)
})

test("the annotation names a repository path, so the warning links to the line it is about", () => {
  const report = {
    config: { rootDir: "/home/runner/work/books/books/apps/web/e2e/specs" },
    suites: [
      {
        title: "",
        file: "data-import-failures.e2e.ts",
        specs: [
          {
            title: "a rejected row is skipped",
            line: 67,
            tests: [{ projectName: "chromium", status: "flaky", results: [{ status: "failed", error: { message: "boom" } }, { status: "passed" }] }],
          },
        ],
        suites: [],
      },
    ],
  }
  const { result } = withReport(report, ["1/12"], { GITHUB_WORKSPACE: "/home/runner/work/books/books" })
  assert.match(result.stdout, /::warning file=apps\/web\/e2e\/specs\/data-import-failures\.e2e\.ts,line=67,/)
})

test("a report whose stats count flaky tests the walk did not find says so rather than reporting zero", () => {
  const report = {
    stats: { expected: 3, flaky: 2, unexpected: 0, skipped: 0 },
    suites: suite([spec("passes first time", [{ projectName: "chromium", status: "expected", results: [{ status: "passed", retry: 0 }] }])]).suites,
  }
  const { result } = withReport(report)
  assert.equal(result.status, 0)
  assert.match(result.stdout, /count 2 flaky test\(s\) and this walk found 0/)
  assert.match(result.stdout, /fix the walk in scripts\/e2e-retries\.mjs/)
})

test("a partial under-count says so too, not only a walk that found nothing (#2211)", () => {
  const report = {
    stats: { expected: 4, flaky: 3, unexpected: 0, skipped: 0 },
    suites: suite([
      spec("one retry the walk sees", [{ projectName: "chromium", status: "flaky", results: [{ status: "failed", error: { message: "boom" } }, { status: "passed" }] }]),
    ]).suites,
  }
  const { result } = withReport(report)
  assert.equal(result.status, 0)
  assert.match(result.stdout, /count 3 flaky test\(s\) and this walk found 1/)
})

test("a retried test that failed its last attempt is not counted as flaky, so the counts still agree", () => {
  const report = {
    stats: { expected: 4, flaky: 0, unexpected: 1, skipped: 0 },
    suites: suite([
      spec("retried then failed", [{ projectName: "chromium", status: "unexpected", results: [{ status: "failed", error: { message: "boom" } }, { status: "failed" }] }]),
    ]).suites,
  }
  const { result } = withReport(report)
  assert.equal(result.status, 0)
  assert.match(result.stdout, /1 retried/)
  assert.doesNotMatch(result.stdout, /does not fully understand/)
})

test("agreeing counts say nothing about the report shape", () => {
  const report = {
    stats: { expected: 4, flaky: 1, unexpected: 0, skipped: 0 },
    suites: suite([
      spec("one flaky", [{ projectName: "chromium", status: "flaky", results: [{ status: "failed", error: { message: "boom" } }, { status: "passed" }] }]),
    ]).suites,
  }
  const { result } = withReport(report)
  assert.doesNotMatch(result.stdout, /does not fully understand/)
})

test("a comma in a test title is escaped in title=, and a comma in the message stays raw (#2211)", () => {
  const report = suite([
    spec("rejects a row, then imports the rest", [
      {
        projectName: "chromium",
        status: "flaky",
        results: [{ status: "failed", error: { message: "Error: boom, line two" } }, { status: "passed" }],
      },
    ]),
  ])
  const { result } = withReport(report)
  const annotation = result.stdout.split("\n").find((l) => l.startsWith("::warning"))
  assert.ok(annotation, "a retried test must produce an annotation")
  // The property section splits on commas, so the title's comma is escaped there.
  assert.match(annotation, /title=retried on chromium \(shard 1\/12\): rejects a row%2C then imports the rest::/)
  // The message is data: GitHub does not decode %2C there, so a comma must reach it raw.
  const message = annotation.slice(annotation.indexOf("::", 2) + 2)
  assert.equal(message, "first attempt: Error: boom, line two")
  assert.doesNotMatch(message, /%2C/)
  assert.match(result.stdout, /rejects a row, then imports the rest/)
})
