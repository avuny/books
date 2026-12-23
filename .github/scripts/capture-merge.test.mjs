import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

/**
 * The merge half of the sharded tenant capture (#1963): four shard partials in, the one
 * after-only artifact (#1319) and its verdict out. The verdict is what the final job fails
 * on after uploading, so each way a set can be wrong - missing, unexpected, double-captured,
 * a second set beside after/, no partials at all - is pinned here.
 */

const SCRIPT = new URL("./capture-merge.mjs", import.meta.url).pathname

function shard(partials, name, files, expectedFiles) {
  const after = join(partials, name, "after")
  mkdirSync(after, { recursive: true })
  for (const file of files) writeFileSync(join(after, file), "png")
  writeFileSync(
    join(after, "shots.json"),
    JSON.stringify({
      shard: name,
      expectedFiles,
      shots: files.map((file) => ({
        file,
        screen: file.replace(".png", ""),
        locale: "en",
        scheme: "light",
        viewport: "desktop",
        bytes: 3,
      })),
    })
  )
}

function merge(build) {
  const root = mkdtempSync(join(tmpdir(), "capture-merge-"))
  const partials = join(root, "partials")
  mkdirSync(partials, { recursive: true })
  build(partials)
  const out = join(root, "captures")
  const verdictFile = join(root, "verdict.txt")
  execFileSync("node", [
    SCRIPT,
    "--partials",
    partials,
    "--out",
    out,
    "--verdict",
    verdictFile,
  ])
  return {
    verdict: readFileSync(verdictFile, "utf8"),
    index: readFileSync(join(out, "after", "index.md"), "utf8"),
  }
}

test("a complete sharded set passes and the index is judged on the merged set", () => {
  const expected = ["a.png", "b.png", "c.png"]
  const { verdict, index } = merge((partials) => {
    shard(partials, "shard-1", ["a.png", "b.png"], expected)
    shard(partials, "shard-2", ["c.png"], expected)
  })
  assert.equal(verdict, "PASS\n")
  assert.match(index, /Expected 3 images, on disk 3, reported by the groups 3\./)
})

test("a missing image fails the verdict and is named in the index", () => {
  const expected = ["a.png", "b.png"]
  const { verdict, index } = merge((partials) => {
    shard(partials, "shard-1", ["a.png"], expected)
  })
  assert.match(verdict, /^FAIL\nthe after set is missing 1 of 2 images/)
  assert.match(index, /## Missing \(1\)/)
})

test("an unexpected image fails the verdict", () => {
  const { verdict } = merge((partials) => {
    shard(partials, "shard-1", ["a.png", "stray.png"], ["a.png"])
  })
  assert.match(verdict, /holds 1 images no declared capture produces/)
})

test("the same image from two shards fails the verdict", () => {
  const { verdict } = merge((partials) => {
    shard(partials, "shard-1", ["a.png"], ["a.png"])
    shard(partials, "shard-2", ["a.png"], ["a.png"])
  })
  assert.match(verdict, /arrived from two shards/)
})

test("a second set beside after/ fails the verdict (#1319)", () => {
  const { verdict } = merge((partials) => {
    shard(partials, "shard-1", ["a.png"], ["a.png"])
    mkdirSync(join(partials, "shard-1", "before"), { recursive: true })
  })
  assert.match(verdict, /current-head only \(#1319\)/)
})

test("no partials at all fails the verdict", () => {
  const { verdict } = merge(() => {})
  assert.match(verdict, /^FAIL\nno shard partials arrived/)
})

test("shards disagreeing on the expected set fail the verdict", () => {
  const { verdict } = merge((partials) => {
    shard(partials, "shard-1", ["a.png"], ["a.png"])
    shard(partials, "shard-2", ["b.png"], ["a.png", "b.png"])
  })
  assert.match(verdict, /disagree on the expected set/)
})
