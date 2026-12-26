import { describe, expect, it } from "vitest"
import type { SyncRepository } from "../sync.types.js"
import { appendChainEntry } from "../sync.audit-chain.js"
import { createFakeSyncRepository } from "../testing.js"

const ORG = "org-1"

/** The error the real repository throws when two appends compute the same seq. */
function seqTaken() {
  const error = new Error(
    'duplicate key value violates unique constraint "ux_sync_audit_chain_org_seq"'
  ) as Error & { code: string; constraint: string }
  error.code = "23505"
  error.constraint = "ux_sync_audit_chain_org_seq"
  return error
}

/**
 * The append path reads the latest entry and then inserts `latest.seq + 1` (#2146).
 * Two appends that read the same latest compute the same seq, and `ux_sync_audit_chain_org_seq`
 * lets exactly one of them land. These tests pin what the loser does.
 */
function racingRepo(
  repo: ReturnType<typeof createFakeSyncRepository>,
  staleLatest: Awaited<ReturnType<SyncRepository["latestAuditChainEntry"]>>,
  staleReads: number
): SyncRepository {
  let stale = staleReads
  return {
    ...repo,
    async latestAuditChainEntry(orgId, tx) {
      if (stale > 0) {
        stale -= 1
        return staleLatest
      }
      return repo.latestAuditChainEntry(orgId, tx)
    },
    async appendAuditChainEntry(values, tx) {
      const taken = repo.auditChain.some(
        (entry) => entry.orgId === values.orgId && entry.seq === values.seq
      )
      if (taken) throw seqTaken()
      return repo.appendAuditChainEntry(values, tx)
    },
  }
}

describe("sync audit chain — two appends that read the same latest (#2146)", () => {
  it("retries the losing append instead of dropping the event", async () => {
    const repo = createFakeSyncRepository()
    const first = await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      payload: { actorId: "actor-1" },
    })
    expect(first.seq).toBe(1)

    // The winner takes seq 2 while the loser is still holding the seq-1 snapshot.
    const winner = await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      payload: { actorId: "actor-2" },
    })
    expect(winner.seq).toBe(2)

    const loser = await appendChainEntry(
      racingRepo(repo, first, 1),
      { orgId: ORG, event: "sync.capture_promoted", payload: { actorId: "actor-3" } }
    )

    // The event lands, at the next free seq, chained onto the entry that actually won.
    expect(loser.seq).toBe(3)
    expect(loser.prevHash).toBe(winner.entryHash)
    expect(repo.auditChain.map((entry) => entry.seq)).toEqual([1, 2, 3])
  })

  it("surfaces the unique violation once the retries are spent, rather than looping", async () => {
    const repo = createFakeSyncRepository()
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      payload: {},
    })
    // seq 2 is taken, and the stale read keeps computing 2: every attempt collides, so the
    // retry budget has to end somewhere and the violation has to surface.
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      payload: {},
    })
    const alwaysStale = racingRepo(repo, repo.auditChain[0]!, 1_000)

    await expect(
      appendChainEntry(alwaysStale, {
        orgId: ORG,
        event: "sync.capture_promoted",
        payload: { actorId: "actor-4" },
      })
    ).rejects.toMatchObject({ code: "23505" })
    expect(repo.auditChain.map((entry) => entry.seq)).toEqual([1, 2])
  })
})
