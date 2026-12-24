#!/usr/bin/env node
// A shard handed no files must fail, not run the whole suite (#2129).
//
// `playwright test $files` with an empty list runs every spec in the project, and
// `vitest run --project integration $files` with none runs every integration file. Either way a
// shard whose plan yielded nothing reports green having run work it was not given - the same
// failure as #2111 and #2119 one layer down: a check that inspects nothing must fail.
//
// The static case is already covered: `e2e-shard-plan.mjs --check` and `int-shard-plan.mjs --check`
// fail when the shard table and the tree disagree. This covers the run-time case, where the table
// is right and the list still comes back empty.
//
// Usage:  node scripts/check-shard-files.mjs --shard "e2e 4/12" <<< "$files"
// Exit:   0 when the list has at least one file, 1 when it does not.
//
// Not for the affected-tier integration path, where an empty list is a legitimate outcome and the
// step says so and exits 0 on purpose. A guard that fires there would be wrong, so it is called
// only from the shard steps that must always have files.

const args = process.argv.slice(2)
const flag = args.indexOf('--shard')
const shard = flag === -1 ? null : args[flag + 1]

if (!shard) {
  console.error('check-shard-files: --shard "<label>" is required, so a failure names the shard it is about')
  process.exit(2)
}

const chunks = []
for await (const chunk of process.stdin) chunks.push(chunk)
const files = chunks
  .join('')
  .split(/\s+/)
  .filter(Boolean)

if (files.length === 0) {
  console.error(
    `check-shard-files: FAIL ${shard} was handed no files. The runner would treat an empty list ` +
      `as "no filter" and run the whole suite, reporting green for work this shard was not ` +
      `given. Fix the shard's file list (the plan's --check step compares it against the tree) ` +
      `rather than letting this step pass (#2129).`,
  )
  process.exit(1)
}

console.log(`check-shard-files: ${shard} has ${files.length} file(s)`)
