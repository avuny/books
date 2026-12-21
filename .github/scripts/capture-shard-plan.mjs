/**
 * The tenant capture shard plan (#1963): four shards, partitioned by measured cost rather
 * than by test count.
 *
 * The pass was first split with Playwright's `--shard=i/6`, which equalises the number of
 * tests. Cost does not track tests: run 50818336148 on the four-shard head measured 754.9 s
 * of capture in shard 1 (6 groups, 215 images) against 374.5 s in shard 3 (9 groups, 92
 * images), so equal tests left the wall unequal by construction. Six shards cut the heaviest
 * slice to 463.3 s and the tenant wall to 13.5 min, but the set still landed 9.5 min after
 * the back office because six jobs queue for runners and the queue, not the capture, became
 * the wall (run 50844063897).
 *
 * avuny ruled option B (19:08 EET watch 7920277356): keep four shards and weight the
 * partition by measured cost instead of adding runners. The table below is each group's wall
 * time and image count on run 50844063897 at head `96386f04`, read off the
 * `capture group done: <title> in <seconds>s` lines the spec writes. `PLAN` is a
 * longest-processing-time-first packing of those groups into four bins: 474.5 / 486.9 /
 * 478.6 / 478.3 s against a mean of 479.6 s.
 *
 * Why a plan and not `--shard`: Playwright splits by test index, so no flag can weight it.
 * Each shard runs `--grep` on the titles this file assigns it. A group added to the spec and
 * not to this plan would run in no shard, and the merge job's completeness verdict would only
 * report its images missing at the end of a long pass; `capture-shard-plan.test.mjs` fails
 * first, in the unit job, naming the group.
 *
 * When a group is added or its cost changes, re-measure from the `capture group done` lines in
 * the shard logs and repack. The test enforces that no shard carries more than 1.15x the mean,
 * so a repack that forgets a new group fails loudly.
 */

/** Shards the tenant set is split across. */
export const SHARD_COUNT = 4

/**
 * Each group's measured cost on run 50844063897 (head `96386f04`): images captured, and the
 * wall time the group took. Images explain most of the spread - the 64-image `documents` group
 * took 149.9 s, the 8-image `POS receipt` group 32.7 s - so the packing uses seconds directly.
 */
export const MEASURED = {
  "capture the tenant app: shell, dashboard and module states": { images: 49, seconds: 127.5 },
  "capture the tenant app: module and feature settings": { images: 49, seconds: 91.2 },
  "capture the tenant app: inventory master data": { images: 40, seconds: 81.7 },
  "capture the tenant app: inventory operations": { images: 41, seconds: 90.7 },
  "capture the tenant app: adjustment batch footer": { images: 8, seconds: 39.9 },
  "capture the tenant app: item batches": { images: 16, seconds: 32.3 },
  "capture the tenant app: adjustment calculator (en desktop)": { images: 2, seconds: 28.0 },
  "capture the tenant app: adjustment calculator (en mobile)": { images: 2, seconds: 23.2 },
  "capture the tenant app: adjustment calculator (ar desktop)": { images: 2, seconds: 25.2 },
  "capture the tenant app: adjustment calculator (ar mobile)": { images: 2, seconds: 23.1 },
  "capture the tenant app: documents": { images: 64, seconds: 149.9 },
  "capture the tenant app: organization and access": { images: 40, seconds: 99.5 },
  "capture the tenant app: member roles dialog": { images: 8, seconds: 42.7 },
  "capture the tenant app: role editor dialogs": { images: 16, seconds: 94.5 },
  "capture the tenant app: POS sale steps": { images: 0, seconds: 49.7 },
  "capture the tenant app: POS sale finished from the history": { images: 0, seconds: 22.1 },
  "capture the tenant app: POS sale cancelled from the history": { images: 24, seconds: 71.4 },
  "capture the tenant app: App Mode switcher": { images: 8, seconds: 37.3 },
  "capture the tenant app: App Mode saved preference": { images: 16, seconds: 91.7 },
  "capture the tenant app: default-mode landing": { images: 8, seconds: 31.4 },
  "capture the tenant app: POS layout frame": { images: 8, seconds: 41.6 },
  "capture the tenant app: sidebar states": { images: 0, seconds: 37.7 },
  "capture the tenant app: sidebar organisation combobox": { images: 0, seconds: 22.6 },
  "capture the tenant app: POS receipt": { images: 8, seconds: 32.7 },
  "capture the tenant app: sales credit note print document": { images: 8, seconds: 37.9 },
  "capture the tenant app: sales invoice print document": { images: 8, seconds: 33.2 },
  "capture the tenant app: performance edit dialogs": { images: 24, seconds: 72.0 },
  "capture the tenant app: performance transition actions": { images: 16, seconds: 48.0 },
  "capture the tenant app: draft leave and expense submit actions": { images: 20, seconds: 52.9 },
  "capture the tenant app: sales order tax status": { images: 8, seconds: 26.6 },
  "capture the tenant app: date field forms": { images: 24, seconds: 68.0 },
  "capture the tenant app: performance review create dialog": { images: 8, seconds: 29.6 },
  "capture the tenant app: sales credit create paths": { images: 40, seconds: 97.1 },
  "capture the tenant app: leave balances employee picker": { images: 16, seconds: 35.0 },
  "capture the tenant app: tax rate sign-off warning": { images: 16, seconds: 30.4 },
}

/**
 * The partition. Order inside a shard follows the spec file, so a shard's log reads in the
 * same order as the suite.
 */
export const PLAN = {
  1: [
    "capture the tenant app: inventory operations",
    "capture the tenant app: adjustment calculator (en mobile)",
    "capture the tenant app: documents",
    "capture the tenant app: member roles dialog",
    "capture the tenant app: sidebar states",
    "capture the tenant app: POS receipt",
    "capture the tenant app: date field forms",
    "capture the tenant app: performance review create dialog",
  ],
  2: [
    "capture the tenant app: shell, dashboard and module states",
    "capture the tenant app: module and feature settings",
    "capture the tenant app: adjustment calculator (ar desktop)",
    "capture the tenant app: POS sale finished from the history",
    "capture the tenant app: POS sale cancelled from the history",
    "capture the tenant app: sales credit note print document",
    "capture the tenant app: sales invoice print document",
    "capture the tenant app: performance transition actions",
    "capture the tenant app: tax rate sign-off warning",
  ],
  3: [
    "capture the tenant app: inventory master data",
    "capture the tenant app: adjustment batch footer",
    "capture the tenant app: adjustment calculator (ar mobile)",
    "capture the tenant app: organization and access",
    "capture the tenant app: POS sale steps",
    "capture the tenant app: App Mode saved preference",
    "capture the tenant app: default-mode landing",
    "capture the tenant app: sales order tax status",
    "capture the tenant app: leave balances employee picker",
  ],
  4: [
    "capture the tenant app: item batches",
    "capture the tenant app: adjustment calculator (en desktop)",
    "capture the tenant app: role editor dialogs",
    "capture the tenant app: App Mode switcher",
    "capture the tenant app: POS layout frame",
    "capture the tenant app: sidebar organisation combobox",
    "capture the tenant app: performance edit dialogs",
    "capture the tenant app: draft leave and expense submit actions",
    "capture the tenant app: sales credit create paths",
  ],
}

/** Every regex metacharacter in a title, escaped: titles carry `(`, `)`, `,` and `.`. */
export function escapeTitle(title) {
  return title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * The `--grep` pattern that selects one shard's groups.
 *
 * Deliberately unanchored. Playwright matches `--grep` against the file path and the test
 * title joined by a space (`_grepTitleWithTags` walks the suite chain, and the file suite
 * carries its own path), so an anchored pattern matches nothing and the run dies on
 * "No tests found" before a single screen - run 50856160911 did exactly that on the first
 * anchored version of this plan. Exclusivity therefore rests on no title being a substring
 * of another, which `capture-shard-plan.test.mjs` asserts.
 */
export function grepForShard(shard) {
  const titles = PLAN[shard]
  if (!titles) {
    throw new Error(
      `no shard ${shard}; the tenant set is split across ${SHARD_COUNT} shards`
    )
  }
  return titles.map(escapeTitle).join("|")
}

/** What one shard carries, from the measured table. */
export function shardLoad(shard) {
  const titles = PLAN[shard] ?? []
  return {
    groups: titles.length,
    images: titles.reduce((sum, title) => sum + (MEASURED[title]?.images ?? 0), 0),
    seconds: titles.reduce((sum, title) => sum + (MEASURED[title]?.seconds ?? 0), 0),
  }
}

/** One line per shard: groups, images and measured capture wall. */
export function summaryLines() {
  return Object.keys(PLAN)
    .sort((a, b) => Number(a) - Number(b))
    .map((shard) => {
      const load = shardLoad(shard)
      return `shard ${shard}/${SHARD_COUNT}: ${load.groups} groups, ${load.images} images, ${load.seconds.toFixed(1)}s measured capture`
    })
}

// The workflow asks for one shard's pattern. A bare run prints the balance table, so the log
// of a plain invocation shows whether a shard has drifted from the others.
const shardFlag = process.argv.indexOf("--for-shard")
if (shardFlag !== -1) {
  process.stdout.write(`${grepForShard(process.argv[shardFlag + 1])}\n`)
} else if (process.argv[1]?.endsWith("capture-shard-plan.mjs")) {
  process.stdout.write(`${summaryLines().join("\n")}\n`)
}
