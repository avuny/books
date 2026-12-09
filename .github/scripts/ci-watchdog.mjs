// #1199: pull_request events were silently not delivered for several heads on
// 2026-12-09 (b6d41a90, 0ad4a96c), leaving PRs with zero check runs that read
// as "waiting for CI". No trigger filter explains it and events fire again,
// so the mitigation is detection + dispatch: every 15 minutes, any open PR
// whose head is older than the grace window and has no Tests/Merge-gate run
// gets both dispatched on its branch, and a comment naming the defect.
export function staleHeads(prs, runsBySha, now, graceMs = 10 * 60 * 1000) {
  return prs.filter((pr) => {
    if (pr.draft) return false;
    if (now - Date.parse(pr.updated_at) < graceMs) return false;
    const runs = runsBySha[pr.head.sha] ?? [];
    const names = new Set(runs.map((r) => r.name));
    return !names.has("Tests") || !names.has("Merge gate");
  });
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
  for (const pr of prs) {
    const data = await api(`/repos/${repo}/actions/runs?head_sha=${pr.head.sha}&per_page=50`);
    runsBySha[pr.head.sha] = data.workflow_runs;
  }
  const stale = staleHeads(prs, runsBySha, Date.now());
  for (const pr of stale) {
    console.log(`#${pr.number} head ${pr.head.sha.slice(0, 8)} has no Tests/Merge-gate run; dispatching`);
    for (const workflow of ["tests.yml", "merge-gate.yml"]) {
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
        body: `avuny-agent-005 watchdog (#1199): head \`${pr.head.sha.slice(0, 8)}\` had no Tests/Merge-gate run — the pull_request event was not delivered, this was not a CI wait. Both workflows have been dispatched on this branch.`,
      }),
    });
  }
  console.log(`checked ${prs.length} open PRs, ${stale.length} stale`);
}
