import { test } from "node:test";
import assert from "node:assert/strict";
import { staleHeads } from "./ci-watchdog.mjs";

const now = Date.parse("2026-12-09T22:00:00Z");
const pr = (n, sha, updated, draft = false) => ({
  number: n,
  draft,
  updated_at: updated,
  head: { sha, ref: `bot/x-${n}` },
});

test("flags a head with zero runs past the grace window", () => {
  const stale = staleHeads([pr(1, "aaa", "2026-12-09T21:00:00Z")], { aaa: [] }, now);
  assert.equal(stale.length, 1);
});

test("does not flag a head with Tests and Merge gate runs", () => {
  const runs = { aaa: [{ name: "Tests" }, { name: "Merge gate" }] };
  assert.equal(staleHeads([pr(1, "aaa", "2026-12-09T21:00:00Z")], runs, now).length, 0);
});

test("does not flag drafts or heads inside the grace window", () => {
  const prs = [pr(1, "aaa", "2026-12-09T21:00:00Z", true), pr(2, "bbb", "2026-12-09T21:55:00Z")];
  assert.equal(staleHeads(prs, {}, now).length, 0);
});
