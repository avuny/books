import { describe, expect, it } from "vitest"
import type { ImportAnalysis, ImportJobDto } from "@avuny/contracts"
import { runPackageChain, type ChainApi } from "./package-chain"
import type { FieldDto } from "./mapping-model"

const fields: FieldDto[] = [
  {
    key: "name",
    label: { en: "Name", ar: "الاسم" },
    required: true,
    importable: true,
    type: "text",
  },
  {
    key: "note",
    label: { en: "Note", ar: "ملاحظة" },
    required: false,
    importable: true,
    type: "text",
  },
]
const entities = [
  { key: "unit", fields },
  { key: "item", fields },
]
const analysis = {
  headers: ["name", "note"],
  sampleRows: [["a", "b"]],
} as unknown as ImportAnalysis
const job = (p: Partial<ImportJobDto>) =>
  ({ validRows: 3, invalidRows: 0, ...p }) as ImportJobDto

function fake(over: Partial<Record<string, unknown>> = {}) {
  const calls: string[] = []
  const api: ChainApi = {
    analysis: async () => analysis,
    suggestion: async () =>
      ({
        rules: [
          { target: "name", column: "name", confidence: 100, confirmed: true },
          { target: "note", column: "note", confidence: 95, confirmed: true },
        ],
      }) as never,
    saveMapping: async (id) =>
      (calls.push(`save ${id}`),
      { saved: true, issues: [], job: job({}) }) as never,
    validate: async (id) =>
      (calls.push(`validate ${id}`), { cursor: null, job: job({}) }) as never,
    begin: async (id) => (calls.push(`begin ${id}`), { job: job({}) }),
    advance: async (id) =>
      (calls.push(`advance ${id}`),
      { processed: 3, remaining: 0, job: job({}) }) as never,
    wait: async () => {},
    ...(over as object),
  }
  return { api, calls }
}
const jobs = [
  { entity: "unit", jobId: "j1" },
  { entity: "item", jobId: "j2" },
]

describe("runPackageChain", () => {
  it("maps, validates and imports each job in order", async () => {
    const { api, calls } = fake()
    const r = await runPackageChain(api, entities, jobs)
    expect(r.map((x) => x.status)).toEqual(["imported", "imported"])
    expect(calls).toEqual([
      "save j1",
      "validate j1",
      "begin j1",
      "advance j1",
      "save j2",
      "validate j2",
      "begin j2",
      "advance j2",
    ])
  })
  it("stops before writing when a required field has no column, and leaves later jobs untouched", async () => {
    const { api, calls } = fake({
      suggestion: async () => ({
        rules: [
          { target: "note", column: "note", confidence: 95, confirmed: true },
        ],
      }),
    })
    const r = await runPackageChain(api, entities, jobs)
    expect(r[0]).toMatchObject({
      status: "stopped",
      reason: "mapping-needs-you",
      fields: ["name"],
    })
    expect(r[1]).toMatchObject({ status: "not-reached" })
    expect(calls).toEqual([])
  })
  it("stops on an unconfirmed low-confidence match", async () => {
    const { api, calls } = fake({
      suggestion: async () => ({
        rules: [
          { target: "name", column: "name", confidence: 60, confirmed: false },
        ],
      }),
    })
    const r = await runPackageChain(api, entities, jobs)
    expect(r[0]).toMatchObject({
      status: "stopped",
      reason: "mapping-needs-you",
    })
    expect(calls).toEqual([])
  })
  it("does not start the import when any row is rejected", async () => {
    const { api, calls } = fake({
      validate: async () => ({ cursor: null, job: job({ invalidRows: 2 }) }),
    })
    const r = await runPackageChain(api, entities, jobs)
    expect(r[0]).toMatchObject({
      status: "stopped",
      reason: "rows-rejected",
      invalid: 2,
    })
    expect(r[1]?.status).toBe("not-reached")
    expect(calls).not.toContain("begin j1")
  })
  it("does not start when nothing is valid, or when the server refuses the mapping", async () => {
    const a = fake({
      validate: async () => ({ cursor: null, job: job({ validRows: 0 }) }),
    })
    expect((await runPackageChain(a.api, entities, jobs))[0]).toMatchObject({
      reason: "nothing-valid",
    })
    const b = fake({
      saveMapping: async () => ({
        saved: false,
        issues: [{ code: "X" }],
        job: job({}),
      }),
    })
    expect((await runPackageChain(b.api, entities, jobs))[0]).toMatchObject({
      reason: "mapping-rejected",
    })
    expect(b.calls).toEqual([])
  })
  it("follows the validation cursor, and retries a failing advance three times before stopping", async () => {
    let n = 0
    let adv = 0
    const { api } = fake({
      validate: async () => ({ cursor: ++n < 3 ? n : null, job: job({}) }),
      advance: async () => {
        adv++
        throw new Error("boom")
      },
    })
    const r = await runPackageChain(api, entities, jobs)
    expect(n).toBe(3)
    expect(adv).toBe(4)
    expect(r[0]).toMatchObject({ status: "stopped", reason: "error" })
    expect(r[1]?.status).toBe("not-reached")
  })
  it("reports an unknown entity as an error", async () => {
    const { api } = fake()
    const r = await runPackageChain(api, [], jobs)
    expect(r[0]).toMatchObject({ status: "stopped", reason: "error" })
  })
})
