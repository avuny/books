import { describe, expect, it } from "vitest"
import {
  appendChainEntry,
  canonicalJson,
  verifyAuditChain,
} from "../sync.audit-chain.js"
import { createFakeSyncRepository } from "../testing.js"

const ORG = "org-1"

describe("sync audit chain — hash links (Phase 3)", () => {
  it("appends entries with contiguous seq and verifies intact", async () => {
    const repo = createFakeSyncRepository()
    const first = await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-1",
      payload: { actorId: "actor-1" },
    })
    expect(first.seq).toBe(1)
    expect(first.prevHash).toBeNull()
    expect(first.entryHash).toMatch(/^[0-9a-f]{64}$/)
    const second = await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-2",
      payload: { actorId: "actor-1" },
    })
    expect(second.seq).toBe(2)
    expect(second.prevHash).toBe(first.entryHash)
    const verification = await verifyAuditChain(repo, ORG)
    expect(verification.ok).toBe(true)
    expect(verification.entries).toBe(2)
    expect(verification.brokenAtSeq).toBeNull()
  })

  it("detects a tampered payload (hash mismatch)", async () => {
    const repo = createFakeSyncRepository()
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-1",
      payload: { actorId: "actor-1" },
    })
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-2",
      payload: { actorId: "actor-1" },
    })
    // Tamper: rewrite the second entry's payload in place.
    const stored = repo.auditChain[1]!
    stored.payload = {
      ...((stored.payload as Record<string, unknown> | null) ?? {}),
      actorId: "attacker",
    }
    const verification = await verifyAuditChain(repo, ORG)
    expect(verification.ok).toBe(false)
    expect(verification.brokenAtSeq).toBe(2)
    expect(verification.reason).toContain("altered")
  })

  it("detects a removed entry (sequence gap)", async () => {
    const repo = createFakeSyncRepository()
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-1",
      payload: {},
    })
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-2",
      payload: {},
    })
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-3",
      payload: {},
    })
    repo.auditChain.splice(1, 1)
    const verification = await verifyAuditChain(repo, ORG)
    expect(verification.ok).toBe(false)
    expect(verification.brokenAtSeq).toBe(3)
  })

  it("chains are per-org: another tenant's entries do not affect verification", async () => {
    const repo = createFakeSyncRepository()
    await appendChainEntry(repo, {
      orgId: ORG,
      event: "sync.capture_promoted",
      resourceId: "capture-1",
      payload: {},
    })
    await appendChainEntry(repo, {
      orgId: "org-2",
      event: "sync.capture_promoted",
      resourceId: "capture-9",
      payload: {},
    })
    const verification = await verifyAuditChain(repo, ORG)
    expect(verification.ok).toBe(true)
    expect(verification.entries).toBe(1)
  })

  it("canonical JSON is key-order independent", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 2 }, b: 1 })
    )
  })
})
