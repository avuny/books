import { test } from "node:test";
import assert from "node:assert/strict";
import { staleHeads, gateReevaluations, latestCompletedGateRun } from "./ci-watchdog.mjs";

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

// #1298: gate failed pre-record, record lands after, nothing re-evaluates.
const gateRun = (conclusion, updated, extra = {}) => ({
  name: "Merge gate", status: "completed", conclusion,
  created_at: updated, updated_at: updated, ...extra,
});
const record = (sha, at) => ({ created_at: at, body: `Review: approved\nhead ${sha}` });

test("re-evaluates when an approved record naming the head lands after a failed gate", () => {
  const prs = [pr(7, "abcdef1234567890", "2026-12-10T23:00:00Z")];
  const runs = { abcdef1234567890: [gateRun("failure", "2026-12-10T23:04:00Z")] };
  const comments = { 7: [record("abcdef12", "2026-12-10T23:05:00Z")] };
  assert.deepEqual(gateReevaluations(prs, runs, comments).map((r) => r.pr.number), [7]);
});

test("no re-evaluation without a later record, on a green gate, or for drafts", () => {
  const sha = "abcdef1234567890";
  const failed = { [sha]: [gateRun("failure", "2026-12-10T23:04:00Z")] };
  const green = { [sha]: [gateRun("success", "2026-12-10T23:04:00Z")] };
  const later = { 7: [record("abcdef12", "2026-12-10T23:05:00Z")] };
  const earlier = { 7: [record("abcdef12", "2026-12-10T23:03:00Z")] };
  const otherHead = { 7: [record("99999999", "2026-12-10T23:05:00Z")] };
  const ready = [pr(7, sha, "2026-12-10T23:00:00Z")];
  const draft = [pr(7, sha, "2026-12-10T23:00:00Z", true)];
  assert.equal(gateReevaluations(ready, failed, earlier).length, 0);
  assert.equal(gateReevaluations(ready, failed, otherHead).length, 0);
  assert.equal(gateReevaluations(ready, green, later).length, 0);
  assert.equal(gateReevaluations(draft, failed, later).length, 0);
});

// Bot-010: an approved record with an unresolved ask still dispatches; the
// re-run fails with the unresolved-ask message and cannot loop.
test("re-evaluates an approved record carrying an unresolved ask", () => {
  const sha = "abcdef1234567890";
  const runs = { [sha]: [gateRun("failure", "2026-12-10T23:04:00Z")] };
  const comments = { 7: [{ created_at: "2026-12-10T23:05:00Z",
    body: "Review: approved\nhead abcdef12\n- [ ] unresolved ask" }] };
  assert.equal(gateReevaluations([pr(7, sha, "2026-12-10T23:00:00Z")], runs, comments).length, 1);
});

// Bot-002: while the dispatched re-evaluation is in flight, the newest
// completed run is still the old failure — a second cycle must not dispatch.
test("no second dispatch while a gate run created after the record is in flight", () => {
  const sha = "abcdef1234567890";
  const runs = { [sha]: [
    gateRun("failure", "2026-12-10T23:04:00Z"),
    gateRun(null, "2026-12-10T23:06:00Z", { status: "in_progress" }),
  ] };
  const comments = { 7: [record("abcdef12", "2026-12-10T23:05:00Z")] };
  assert.equal(gateReevaluations([pr(7, sha, "2026-12-10T23:00:00Z")], runs, comments).length, 0);
});

test("latestCompletedGateRun is the newest completed Merge gate run only", () => {
  const runs = [
    gateRun("failure", "2026-12-10T23:04:00Z"),
    gateRun("success", "2026-12-10T23:08:00Z"),
    gateRun(null, "2026-12-10T23:09:00Z", { status: "in_progress" }),
    { name: "Tests", status: "completed", conclusion: "failure", updated_at: "2026-12-10T23:10:00Z" },
  ];
  assert.equal(latestCompletedGateRun(runs).conclusion, "success");
  assert.equal(latestCompletedGateRun([]), undefined);
});
