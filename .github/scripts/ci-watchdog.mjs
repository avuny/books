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
        body: `avuny-agent-005 watchdog (#1199): head \`${pr.head.sha.slice(0, 8)}\` had no ${missing.join(" / ")} run — the pull_request event was not delivered, this was not a CI wait. The missing workflow(s) have been dispatched on this branch.`,
      }),
    });
  }
  console.log(`checked ${prs.length} open PRs, ${stale.length} stale`);
}
