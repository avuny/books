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

test("flags a head with zero runs past the grace window, both workflows missing", () => {
  const stale = staleHeads(
    [pr(1, "aaa", "2026-12-09T21:00:00Z")],
    { aaa: [] },
    { aaa: "2026-12-09T21:00:00Z" },
    now,
  );
  assert.equal(stale.length, 1);
  assert.deepEqual(stale[0].missing, ["tests.yml", "merge-gate.yml"]);
});

test("does not flag a head with Tests and Merge gate runs", () => {
  const runs = { aaa: [{ name: "Tests" }, { name: "Merge gate" }] };
  const times = { aaa: "2026-12-09T21:00:00Z" };
  assert.equal(staleHeads([pr(1, "aaa", "2026-12-09T21:00:00Z")], runs, times, now).length, 0);
});

test("does not flag drafts or heads inside the grace window", () => {
  const prs = [pr(1, "aaa", "2026-12-09T21:00:00Z", true), pr(2, "bbb", "2026-12-09T21:00:00Z")];
  const times = { aaa: "2026-12-09T21:00:00Z", bbb: "2026-12-09T21:55:00Z" };
  assert.equal(staleHeads(prs, {}, times, now).length, 0);
});

// Regression (Bot-010 review): updated_at moves on any comment/label, so a
// busy PR could hide a run-less head forever. Grace is the head commit's age.
test("flags a stale head even when updated_at is fresh", () => {
  const stale = staleHeads(
    [pr(1, "aaa", "2026-12-09T21:59:00Z")],
    { aaa: [] },
    { aaa: "2026-12-09T21:00:00Z" },
    now,
  );
  assert.equal(stale.length, 1);
});

test("dispatches only the workflow whose run is missing", () => {
  const times = { aaa: "2026-12-09T21:00:00Z", bbb: "2026-12-09T21:00:00Z" };
  const runs = { aaa: [{ name: "Tests" }], bbb: [{ name: "Merge gate" }] };
  const stale = staleHeads(
    [pr(1, "aaa", "2026-12-09T21:00:00Z"), pr(2, "bbb", "2026-12-09T21:00:00Z")],
    runs,
    times,
    now,
  );
  assert.deepEqual(
    stale.map((s) => s.missing),
    [["merge-gate.yml"], ["tests.yml"]],
  );
});
