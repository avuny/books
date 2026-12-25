/**
 * Commit authorship, for the merge gate (#1203).
 *
 * The rule is the gate half of the owner's policy on #884: a bot's commits carry its own App
 * identity, because a commit authored as the shared account publishes the owner's personal email on
 * a public repository and names no bot. It lives in its own file for two reasons: the gate script is
 * close to the 21,000-character limit GitHub puts on a workflow's expressions, and a rule in its own
 * file can be exercised without running the whole gate.
 *
 * It is CommonJS because the workflow loads it with `require`, which the gate script has inside
 * `actions/github-script` and the test harness supplies itself.
 */

const FLEET_BOT = /^avuny-agent-(\d{3})\[bot\]$/
// The gate reads who applied an exception label rather than trusting the label: every bot can label
// its own pull request, and that is the act the rule exists to stop (#1203). Which actor may apply
// which label is not the same for both (#1420): `identity-exception` excuses history that predates
// the rule and only the coordinator decides that, while `local` names the owner's own runs - he
// pushes from his machine under his own git identity by design - so his own account may apply it.
const COORDINATOR = "avuny-agent-001[bot]"
const OWNER_ACCOUNT = "avuny"
const EXCEPTIONS = ["local", "identity-exception"]
// Who may apply which exception. Everything not listed here is refused, including the owner's
// account applying `identity-exception`.
const mayApply = (exception, login) =>
  login === COORDINATOR || (exception === "local" && login === OWNER_ACCOUNT)
// Both fields publish an address equally, so both are read. `--reset-author` alone does not clear
// the committer field, which is how an address survives a rewrite that looked complete.
const FIELDS = ["author", "committer"]

/**
 * A git name can be an address. Printing it would leak exactly what the rule withholds, so the sha
 * identifies the commit instead.
 */
const shownName = (name) =>
  !name ? "no name" : String(name).includes("@") ? "(a name containing an address, withheld)" : String(name)

const labelNames = (pr) => (pr.labels || []).map((l) => (typeof l === "string" ? l : l.name))

/**
 * @returns {{fails: string[], notes: string[]}} `fails` blocks the merge; `notes` are reported on the
 *   check output whether it passes or fails, so an excused finding stays visible.
 */
async function checkCommitIdentity({ github, owner, repo, number, pr }) {
  const labels = labelNames(pr)
  const author = (pr.user && pr.user.login) || ""
  const claimed = FLEET_BOT.exec(author)
  const agentLabels = labels
    .map((l) => /^agent:avuny-agent-(\d{3})$/.exec(l))
    .filter(Boolean)
    .map((m) => m[1])
  const exception = EXCEPTIONS.find((l) => labels.includes(l))

  const notes = []
  const findings = []
  const offenders = []

  const commits = await github.paginate(github.rest.pulls.listCommits, {
    owner,
    repo,
    pull_number: number,
    per_page: 100,
  })

  // An unreadable commit list is a failure to evaluate, not an identity finding, so no label
  // excuses it.
  if (commits.length === 0) {
    return {
      fails: [
        `No commits could be read on this head, so the authorship of what would merge is unknown. ` +
          `That is a failure to evaluate, not a pass.`,
      ],
      notes,
    }
  }

  if (!claimed) {
    findings.push(
      `#${number} was opened by \`${author}\`, which is not a fleet bot App, so its commits cannot ` +
        `be checked against the bot identity they claim (#1203). A fleet bot opens its pull request ` +
        `as \`avuny-agent-NNN[bot]\`. The owner's own runs are the exception and pass with the ` +
        `\`local\` label.`
    )
  } else if (agentLabels.length > 1) {
    findings.push(
      `#${number} carries ${agentLabels.length} agent labels (${agentLabels
        .map((n) => `\`agent:avuny-agent-${n}\``)
        .join(", ")}), so the identity its commits should carry is ambiguous. Leave exactly one ` +
        `agent label on the pull request.`
    )
  } else {
    const expected = claimed[1]
    const login = `avuny-agent-${expected}[bot]`
    const email = new RegExp(`^\\d+\\+avuny-agent-${expected}\\[bot\\]@users\\.noreply\\.github\\.com$`)
    if (agentLabels.length === 1 && agentLabels[0] !== expected) {
      findings.push(
        `#${number} is opened by \`${login}\` but labelled \`agent:avuny-agent-${agentLabels[0]}\`. ` +
          `The label and the App that opened it have to agree, or the gate cannot tell whose commits ` +
          `it is checking.`
      )
    }
    for (const c of commits) {
      for (const field of FIELDS) {
        const who = c.commit && c.commit[field]
        if (!who || who.name !== login || !email.test(who.email || "")) {
          offenders.push({ sha: c.sha, field, name: who && who.name })
        }
      }
    }
    if (offenders.length > 0) {
      findings.push(
        `${offenders.length} field(s) across ${commits.length} commit(s) on this head are not ` +
          `\`${login}\`, the identity #${number} claims (#1203):\n- ` +
          offenders
            .map((o) => `\`${String(o.sha).slice(0, 8)}\` - ${o.field} ${shownName(o.name)}`)
            .join("\n- ") +
          `\n\nExpected name \`${login}\` in the author and the committer field, and the matching ` +
          `email \`<app id>+${login}@users.noreply.github.com\`. A commit authored as the shared ` +
          `account publishes the owner's personal email on a public repository and names no bot. ` +
          `Re-author the commits on the branch and force-push it; history already on \`dev\` is never ` +
          `rewritten.`
      )
    }
  }

  if (findings.length === 0) {
    notes.push(`commit identity: ${commits.length} commit(s) authored and committed as the bot App`)
    return { fails: [], notes }
  }

  if (!exception) return { fails: findings, notes }

  // The label only excuses a finding if the actor the rule names for that label applied it. Anyone
  // else is the self-service exception this rule would otherwise hand every bot.
  const events = await github.paginate(github.rest.issues.listEvents, {
    owner,
    repo,
    issue_number: number,
    per_page: 100,
  })
  const applied = events
    .filter((e) => e.event === "labeled" && e.label && e.label.name === exception)
    .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime())
  const actor = applied.length ? applied[applied.length - 1].actor : null
  const by = (actor && actor.login) || ""
  if (!mayApply(exception, by)) {
    // The refusal names the class the label belongs to and who may apply it, so a reader learns the
    // rule from the failure rather than from a doc (#1420).
    const who =
      exception === "local"
        ? "the `local` label may be applied by the coordinator or by the owner's own account `avuny`"
        : "the `identity-exception` label may be applied by the coordinator alone"
    return {
      fails: [
        ...findings,
        `The \`${exception}\` label on #${number} does not excuse this: it was applied by ` +
          `${by ? `\`${by}\`` : "an actor the timeline does not name"}, and ${who}. Otherwise any ` +
          `bot that can label a pull request could write its own exception to the rule about its own ` +
          `commits. The actor the rule names applies it, with a comment naming the commits.`,
      ],
      notes,
    }
  }

  const shas = [...new Set(offenders.map((o) => String(o.sha).slice(0, 8)))]
  notes.push(
    `commit identity: passed by the \`${exception}\` label, applied by \`${by}\`, with ` +
      `${findings.length} finding(s) still visible` +
      (shas.length ? ` (${shas.join(", ")})` : "") +
      ` - the label does not clear the history it covers`
  )
  return { fails: [], notes }
}

module.exports = { checkCommitIdentity, FLEET_BOT, COORDINATOR, OWNER_ACCOUNT, EXCEPTIONS }
