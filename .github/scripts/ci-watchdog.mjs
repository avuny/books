// #1199: pull_request events were silently not delivered for several heads on
// 2026-12-09 (b6d41a90, 0ad4a96c), leaving PRs with zero check runs that read
// as "waiting for CI". No trigger filter explains it and events fire again,
// so the mitigation is detection + dispatch: every 15 minutes, any open PR
// whose head is older than the grace window and is missing a Tests or
// Merge-gate run gets only the missing workflow(s) dispatched on its branch,
// and a comment naming the defect.
const WORKFLOWS = [
  ["Tests", "tests.yml"],
  ["Merge gate", "merge-gate.yml"],
];

export function missingWorkflows(runs) {
  const names = new Set((runs ?? []).map((r) => r.name));
  return WORKFLOWS.filter(([name]) => !names.has(name)).map(([, file]) => file);
}

// headTimeBySha: head commit committer date per sha. Grace is measured from
// the head commit, never pr.updated_at — that moves on any comment or label,
// so a busy PR could hide a run-less head indefinitely (Bot-010 review).
export function staleHeads(prs, runsBySha, headTimeBySha, now, graceMs = 10 * 60 * 1000) {
  const stale = [];
  for (const pr of prs) {
    if (pr.draft) continue;
    const missing = missingWorkflows(runsBySha[pr.head.sha]);
    if (missing.length === 0) continue;
    const headTime = Date.parse(headTimeBySha[pr.head.sha]);
    if (!Number.isFinite(headTime) || now - headTime < graceMs) continue;
    stale.push({ pr, missing });
  }
  return stale;
}

// One selector for "the gate verdict on this head", shared by the comment
// collection loop and gateReevaluations so the two cannot drift (Bot-010).
export function latestCompletedGateRun(runs) {
  return (runs ?? [])
    .filter((r) => r.name === "Merge gate" && r.status === "completed")
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
}

// #1298: merge-gate.yml's issue_comment trigger never fires (GitHub reads it
// from main, which does not carry the file), so a review record landing after
// the gate failed pre-record leaves the failure on the head until a manual
// dispatch. Automate that documented dispatch: latest Merge gate run failed
// and a later comment carries the literal approved line naming this head.
// A record carrying an unresolved "- [ ]" ask still dispatches on purpose:
// the re-run fails again with the unresolved-ask message, which is the
// correct outcome, and it cannot loop — that newer failed run postdates the
// record. The extra run is intended, not a bug (Bot-010).
export function gateReevaluations(prs, runsBySha, commentsByPr) {
  const out = [];
  for (const pr of prs) {
    if (pr.draft) continue;
    const runs = runsBySha[pr.head.sha] ?? [];
    const gate = latestCompletedGateRun(runs);
    if (!gate || gate.conclusion !== "failure") continue;
    const short = pr.head.sha.slice(0, 8);
    const record = (commentsByPr[pr.number] ?? []).find(
      (c) =>
        Date.parse(c.created_at) > Date.parse(gate.updated_at) &&
        c.body?.includes("Review: approved") &&
        (c.body.includes(pr.head.sha) || c.body.includes(short)),
    );
    if (!record) continue;
    // Double-dispatch guard (Bot-002): while the dispatched re-evaluation is
    // in flight, the newest completed run is still the old failure and the
    // record is still newer than it, so the next cycle would dispatch again.
    // Any Merge gate run created after the record means one is already
    // answering it — do not dispatch another.
    const answering = runs.some(
      (r) => r.name === "Merge gate" && Date.parse(r.created_at) > Date.parse(record.created_at),
    );
    if (!answering) out.push({ pr });
  }
  return out;
}

async function api(path, options = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`${options.method ?? "GET"} ${path} -> ${res.status}`);
  return res.status === 204 ? null : res.json();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const repo = process.env.GITHUB_REPOSITORY;
  const prs = await api(`/repos/${repo}/pulls?state=open&per_page=100`);
  const runsBySha = {};
  const headTimeBySha = {};
  for (const pr of prs) {
    const data = await api(`/repos/${repo}/actions/runs?head_sha=${pr.head.sha}&per_page=50`);
    runsBySha[pr.head.sha] = data.workflow_runs;
    // One commit fetch per candidate, only after the name check fails.
    if (!pr.draft && missingWorkflows(data.workflow_runs).length > 0) {
      const commit = await api(`/repos/${repo}/commits/${pr.head.sha}`);
      headTimeBySha[pr.head.sha] = commit.commit.committer.date;
    }
  }
  const stale = staleHeads(prs, runsBySha, headTimeBySha, Date.now());
  for (const { pr, missing } of stale) {
    console.log(
      `#${pr.number} head ${pr.head.sha.slice(0, 8)} missing ${missing.join(", ")}; dispatching`,
    );
    for (const workflow of missing) {
      const body = { ref: pr.head.ref };
      if (workflow === "merge-gate.yml") body.inputs = { pr: String(pr.number) };
      await api(`/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
        method: "POST",
        body: JSON.stringify(body),
      });
    }
    await api(`/repos/${repo}/issues/${pr.number}/comments`, {
      method: "POST",
      body: JSON.stringify({
        body: `ci-watchdog workflow (#1199, posted by github-actions[bot] via the workflow token): head \`${pr.head.sha.slice(0, 8)}\` had no ${missing.join(" / ")} run — the pull_request event was not delivered, this was not a CI wait. The missing workflow(s) have been dispatched on this branch.`,
      }),
    });
  }
  const commentsByPr = {};
  for (const pr of prs) {
    if (pr.draft) continue;
    const gate = latestCompletedGateRun(runsBySha[pr.head.sha]);
    if (gate?.conclusion === "failure") {
      commentsByPr[pr.number] = await api(
        `/repos/${repo}/issues/${pr.number}/comments?per_page=100&sort=created&direction=desc`,
      );
    }
  }
  const reeval = gateReevaluations(prs, runsBySha, commentsByPr);
  for (const { pr } of reeval) {
    console.log(`#${pr.number} head ${pr.head.sha.slice(0, 8)} gate failed pre-record; dispatching merge-gate`);
    // ref dev only while merge-gate.yml is absent from main; once a release
    // puts it on main, dispatch on main (or drop this: the issue_comment
    // trigger then fires by itself).
    await api(`/repos/${repo}/actions/workflows/merge-gate.yml/dispatches`, {
      method: "POST",
      body: JSON.stringify({ ref: "dev", inputs: { pr: String(pr.number) } }),
    });
    await api(`/repos/${repo}/issues/${pr.number}/comments`, {
      method: "POST",
      body: JSON.stringify({
        body: `ci-watchdog workflow (#1298, posted by github-actions[bot] via the workflow token): the Merge gate on head \`${pr.head.sha.slice(0, 8)}\` failed before the review record landed and the comment trigger cannot re-evaluate it, so merge-gate has been dispatched to republish the check. No push, head unchanged.`,
      }),
    });
  }
  console.log(`checked ${prs.length} open PRs, ${stale.length} stale, ${reeval.length} gate re-evaluations`);
}
