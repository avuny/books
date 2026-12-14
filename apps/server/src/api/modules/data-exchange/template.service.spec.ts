import { describe, expect, it } from "vitest"
import type { MappingTemplate } from "@avuny/db"
import { createTemplateMethods } from "./template.service.js"
import { headerFingerprint } from "./template-fingerprint.js"
import type { TemplateRepository } from "./template.repository.js"

const ORG = "00000000-0000-4000-8000-000000000001"
const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

function memoryRepo(): TemplateRepository {
  const rows: MappingTemplate[] = []
  let n = 0
  return {
    async insert(v) {
      if (rows.some((r) => r.name.toLowerCase() === v.name.toLowerCase() && r.kind === v.kind && r.entity === v.entity && (v.visibility === "ORG" ? r.visibility === "ORG" : r.ownerId === v.ownerId && r.visibility === "PRIVATE"))) {
        return { ok: false, reason: "name_taken" }
      }
      const row = { ...v, id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, profileKey: null, profileVersion: null, version: 1, archived: false, createdAt: new Date(), updatedAt: new Date() } as MappingTemplate
      rows.push(row)
      return { ok: true, template: row }
    },
    async find(_o, id) {
      return rows.find((r) => r.id === id) ?? null
    },
    async list(_o, actor, f) {
      return rows.filter((r) => !r.archived && (r.visibility === "ORG" || r.ownerId === actor) && (!f.kind || r.kind === f.kind) && (!f.entity || r.entity === f.entity) && (!f.fingerprint || r.headerFingerprint === f.fingerprint))
    },
    async update(_o, id, _a, p) {
      const r = rows.find((x) => x.id === id)
      if (!r) return { ok: false, reason: "not_found" }
      if (p.name) r.name = p.name
      if (p.visibility) r.visibility = p.visibility
      if (p.definition) {
        r.definition = p.definition
        r.version += 1
      }
      if (p.headerFingerprint !== undefined) r.headerFingerprint = p.headerFingerprint
      return { ok: true, template: r }
    },
    async archive(_o, id) {
      const r = rows.find((x) => x.id === id)
      if (r) r.archived = true
      return r ?? null
    },
  }
}

const allow = (denied: string[] = []) => ({ check: async (_a: { userId: string }, key: string) => !denied.includes(key) })
const make = (denied: string[] = []) =>
  createTemplateMethods({ permissions: allow(denied) as never, entities: [{ key: "unit", label: { en: "Units", ar: "وحدات" } }], templateRepository: memoryRepo() })

const definition = { version: 1, entity: "unit", source: {}, format: {}, rules: [{ target: "name", from: { column: "Name" }, steps: [], onEmpty: "error" }] }
const body = (over: Record<string, unknown> = {}) => ({ kind: "IMPORT" as const, entity: "unit", name: "Std", visibility: "PRIVATE" as const, definition, ...over })

describe("headerFingerprint", () => {
  it("ignores order, case and spaces", () => {
    expect(headerFingerprint(["Name", " Symbol "])).toBe(headerFingerprint(["symbol", "NAME"]))
    expect(headerFingerprint(["Name"])).not.toBe(headerFingerprint(["Name", "Symbol"]))
  })
})

describe("mapping templates", () => {
  it("private templates are visible to the owner only", async () => {
    const s = make()
    await s.createTemplate(ALICE, ORG, body())
    expect((await s.listTemplates(ALICE, ORG, {}) as any).data.items).toHaveLength(1)
    expect((await s.listTemplates(BOB, ORG, {}) as any).data.items).toHaveLength(0)
  })
  it("org templates are visible to others but only the owner changes or archives them", async () => {
    const s = make()
    const t = (await s.createTemplate(ALICE, ORG, body({ visibility: "ORG" })) as any).data
    expect((await s.listTemplates(BOB, ORG, {}) as any).data.items).toHaveLength(1)
    expect(await s.updateTemplate(BOB, ORG, t.id, { name: "x" })).toMatchObject({ success: false, error: "TEMPLATE_FORBIDDEN" })
    expect(await s.archiveTemplate(BOB, ORG, t.id)).toMatchObject({ success: false, error: "TEMPLATE_FORBIDDEN" })
    expect(await s.archiveTemplate(ALICE, ORG, t.id)).toMatchObject({ success: true })
    expect((await s.listTemplates(BOB, ORG, {}) as any).data.items).toHaveLength(0)
  })
  it("another user's private template looks missing", async () => {
    const s = make()
    const t = (await s.createTemplate(ALICE, ORG, body()) as any).data
    expect(await s.updateTemplate(BOB, ORG, t.id, { name: "x" })).toMatchObject({ success: false, error: "TEMPLATE_NOT_FOUND" })
  })
  it("a new definition adds a version; a rename does not", async () => {
    const s = make()
    const t = (await s.createTemplate(ALICE, ORG, body()) as any).data
    expect((await s.updateTemplate(ALICE, ORG, t.id, { name: "Renamed" }) as any).data.version).toBe(1)
    expect((await s.updateTemplate(ALICE, ORG, t.id, { definition }) as any).data.version).toBe(2)
  })
  it("needs the entity permission and a valid definition", async () => {
    expect(await make(["import:unit"]).createTemplate(ALICE, ORG, body())).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
    expect(await make().createTemplate(ALICE, ORG, body({ definition: { nope: 1 } }))).toMatchObject({ success: false, error: "TEMPLATE_INVALID" })
    expect(await make().createTemplate(ALICE, ORG, body({ definition: { ...definition, entity: "payment_term" } }))).toMatchObject({ success: false, error: "TEMPLATE_INVALID" })
    expect(await make().createTemplate(ALICE, ORG, body({ entity: "ghost" }))).toMatchObject({ success: false, error: "TEMPLATE_INVALID" })
  })
  it("rejects a duplicate name and finds templates by header fingerprint", async () => {
    const s = make()
    await s.createTemplate(ALICE, ORG, body({ headers: ["Name", "Symbol"] }))
    expect(await s.createTemplate(ALICE, ORG, body({ name: "STD" }))).toMatchObject({ success: false, error: "TEMPLATE_NAME_TAKEN" })
    const hit = (await s.matchTemplates(ALICE, ORG, { kind: "IMPORT", entity: "unit", headers: ["symbol", "name"] }) as any).data.items
    expect(hit).toHaveLength(1)
    expect((await s.matchTemplates(ALICE, ORG, { kind: "IMPORT", entity: "unit", headers: ["other"] }) as any).data.items).toHaveLength(0)
  })
})
