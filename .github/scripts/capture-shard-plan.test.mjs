import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  MEASURED,
  PLAN,
  SHARD_COUNT,
  grepForShard,
  shardLoad,
} from "./capture-shard-plan.mjs"

/**
 * Guard for the weighted tenant capture split (#1963).
 *
 * The tenant set runs as four shards selected by `--grep` from `capture-shard-plan.mjs`,
 * because Playwright's own `--shard` equalises test counts and the cost of a group tracks its
 * image count instead: one shard carried 754.9 s of capture against another's 374.5 s.
 *
 * The failure this guards is silent: a group added to the spec and not to the plan runs in no
 * shard, and nothing complains until the merge job's completeness verdict at the end of a long
 * pass says its images are missing. Here it fails in the unit job, naming the group. The same
 * goes for a repack that leaves one shard carrying most of the work, and for the workflow
 * quietly going back to index sharding, which would re-split a shard's grep subset unevenly.
 */

const spec = readFileSync(
  new URL("../../apps/web/e2e/captures/ui.capture.ts", import.meta.url),
  "utf8"
)
const list = readFileSync(
  new URL("../../apps/web/e2e/captures/capture-list.ts", import.meta.url),
  "utf8"
)
const workflow = readFileSync(
  new URL("../workflows/captures.yml", import.meta.url),
  "utf8"
)

const TENANT_PREFIX = "capture the tenant app: "

/**
 * The titles the spec declares, template groups expanded the way the spec's own loops expand
 * them. Four calculator groups are one template over `LOCALES` x `VIEWPORTS`; reading those
 * two constants from the capture list keeps this list honest when a locale or viewport is
 * added, instead of hard-coding the four titles that exist today.
 */
function specGroups() {
  const locales = JSON.parse(
    list.match(/export const LOCALES = (\[[^\]]*\])/)?.[1] ?? "null"
  )
  assert.ok(
    Array.isArray(locales) && locales.length > 0,
    "capture-list.ts no longer declares LOCALES as a plain array; this guard cannot expand the template groups"
  )
  const viewportsBlock = list.match(
    /export const VIEWPORTS = \{([\s\S]*?)\n\} as const/
  )?.[1]
  assert.ok(
    viewportsBlock,
    "capture-list.ts no longer declares VIEWPORTS as a plain object literal; this guard cannot expand the template groups"
  )
  const viewports = [...viewportsBlock.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map(
    (match) => match[1]
  )
  assert.ok(viewports.length > 0, "VIEWPORTS declared no viewport")

  const titles = []
  const declaration = /^[ \t]*test\(\s*(?:"([^"]+)"|`([^`]+)`)/gm
  for (const match of spec.matchAll(declaration)) {
    const literal = match[1]
    const template = match[2]
    if (literal?.startsWith(TENANT_PREFIX)) {
      titles.push(literal)
    } else if (template?.startsWith(TENANT_PREFIX)) {
      for (const locale of locales) {
        for (const viewport of viewports) {
          titles.push(
            template
              .replaceAll("${locale}", locale)
              .replaceAll("${viewportName}", viewport)
          )
        }
      }
    }
  }
  assert.ok(
    titles.length > 0,
    "the capture spec declares no tenant groups; this guard would pass vacuously"
  )
  return titles
}

const titles = specGroups()
const assigned = Object.entries(PLAN).flatMap(([shard, list]) =>
  list.map((title) => ({ shard, title }))
)

test("the spec's tenant groups are exactly the plan's groups (#1963)", () => {
  const inSpec = new Set(titles)
  const inPlan = new Set(assigned.map(({ title }) => title))
  const unassigned = titles.filter((title) => !inPlan.has(title))
  const unknown = [...inPlan].filter((title) => !inSpec.has(title))
  assert.deepEqual(
    unassigned,
    [],
    `these groups belong to no shard, so no shard would run them (#1963):\n${unassigned.join("\n")}`
  )
  assert.deepEqual(
    unknown,
    [],
    `the plan names groups the spec no longer declares, so that shard's --grep matches nothing (#1963):\n${unknown.join("\n")}`
  )
})

test("no group runs in two shards (#1963)", () => {
  const seen = new Map()
  const duplicated = []
  for (const { shard, title } of assigned) {
    if (seen.has(title)) duplicated.push(`${title} (shards ${seen.get(title)}, ${shard})`)
    else seen.set(title, shard)
  }
  assert.deepEqual(
    duplicated,
    [],
    `a group in two shards double-captures its images and the merge verdict fails (#1963):\n${duplicated.join("\n")}`
  )
})

test("the plan is four shards and every measured group is priced (#1963)", () => {
  assert.equal(SHARD_COUNT, 4, "the weighted split is four shards (#1963)")
  assert.deepEqual(
    Object.keys(PLAN).sort(),
    ["1", "2", "3", "4"],
    "the plan's shards are numbered 1 to 4"
  )
  const unpriced = assigned
    .map(({ title }) => title)
    .filter((title) => !MEASURED[title])
  assert.deepEqual(
    unpriced,
    [],
    `these groups have no measured cost, so the balance check cannot see them (#1963):\n${unpriced.join("\n")}`
  )
})

test("no shard carries more than 1.15x the mean measured capture wall (#1963)", () => {
  const loads = Object.keys(PLAN).map((shard) => shardLoad(shard).seconds)
  const mean = loads.reduce((sum, load) => sum + load, 0) / loads.length
  const heaviest = Math.max(...loads)
  assert.ok(
    heaviest <= mean * 1.15,
    `the heaviest shard carries ${heaviest.toFixed(1)}s against a mean of ${mean.toFixed(1)}s; repack so the wall is level (#1963)`
  )
})

test("each shard's grep matches its own groups and no others (#1963)", () => {
  for (const shard of Object.keys(PLAN)) {
    const pattern = new RegExp(grepForShard(shard))
    for (const title of PLAN[shard]) {
      assert.ok(
        pattern.test(title),
        `shard ${shard}'s --grep does not match its own group: ${title}`
      )
    }
    const foreign = titles.filter(
      (title) => !PLAN[shard].includes(title) && pattern.test(title)
    )
    assert.deepEqual(
      foreign,
      [],
      `shard ${shard}'s --grep also matches groups of other shards, so they run twice (#1963):\n${foreign.join("\n")}`
    )
  }
})

test("no group title is a substring of another, so the unanchored --grep stays exclusive (#1963)", () => {
  // Playwright matches --grep against the file path joined with the title, so the pattern
  // cannot be anchored (run 50856160911 died on "No tests found" with `^...$`). Without
  // anchors, a title that is a substring of another would run that group in two shards.
  const overlaps = []
  for (const outer of titles) {
    for (const inner of titles) {
      if (outer !== inner && outer.includes(inner)) {
        overlaps.push(`${JSON.stringify(inner)} is inside ${JSON.stringify(outer)}`)
      }
    }
  }
  assert.deepEqual(
    overlaps,
    [],
    `these titles overlap, so a shard's --grep would select another shard's group (#1963):\n${overlaps.join("\n")}`
  )
})

test("each shard's --grep is unanchored, because Playwright matches it against the file path and the title (#1963)", () => {
  for (const shard of Object.keys(PLAN)) {
    const pattern = grepForShard(shard)
    assert.ok(
      !pattern.startsWith("^") && !pattern.endsWith("$"),
      `shard ${shard}'s --grep is anchored, so it matches nothing and the run dies on "No tests found" (#1963, run 50856160911)`
    )
    assert.ok(
      pattern.length > 0,
      `shard ${shard}'s --grep is empty, so it would run the whole set (#1963)`
    )
  }
})

test("a shard number outside the plan is refused (#1963)", () => {
  assert.throws(() => grepForShard("5"), /no shard 5/)
  assert.throws(() => grepForShard(undefined), /no shard undefined/)
})

test("captures.yml runs the plan's shards instead of index sharding (#1963)", () => {
  assert.match(
    workflow,
    /shard: \[1, 2, 3, 4\]/,
    "the tenant shard matrix is four shards (#1963)"
  )
  assert.match(
    workflow,
    /name: Tenant app screenshots shard \$\{\{ matrix\.shard \}\}\/4/,
    "the shard job name still reads as a sixth of the set (#1963)"
  )
  assert.ok(
    workflow.includes(
      '--grep "$(node .github/scripts/capture-shard-plan.mjs --for-shard ${{ matrix.shard }})"'
    ),
    "the capture step does not take its groups from the weighted plan (#1963)"
  )
  assert.ok(
    !workflow.includes("--shard="),
    "the capture step still uses Playwright's index sharding, which would re-split a shard's weighted --grep subset unevenly (#1963)"
  )
  assert.ok(
    workflow.includes("CAPTURE_SHARD: ${{ matrix.shard }}/4"),
    "the spec is not told which shard it is, so it would write the index over its slice (#1963)"
  )
})
