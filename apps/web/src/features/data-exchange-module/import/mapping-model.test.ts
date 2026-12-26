import { describe, expect, it } from "vitest"
import type { ImportAnalysis } from "@avuny/contracts"
import { MappingDefinitionSchema } from "@avuny/contracts"
import {
  picksFromDefinition,
  blockers,
  buildMappingDefinition,
  dateState,
  mappableFields,
  picksFromSuggestion,
  moneyUnitFromDefinition,
  defaultTemplateName,
  type FieldDto,
} from "./mapping-model"

const fields: FieldDto[] = [
  {
    key: "price",
    label: { en: "Price", ar: "السعر" },
    required: false,
    importable: true,
    type: "decimal",
  },
  {
    key: "name",
    label: { en: "Name", ar: "الاسم" },
    required: true,
    importable: true,
    type: "text",
  },
  {
    key: "since",
    label: { en: "Since", ar: "منذ" },
    required: false,
    importable: true,
    type: "date",
  },
  {
    key: "status",
    label: { en: "Status", ar: "الحالة" },
    required: false,
    importable: false,
    type: "enum",
  },
]
const analysis = (dates: string[]): ImportAnalysis => ({
  headers: ["Name", "Cost", "Date"],
  totalRows: dates.length,
  columns: [],
  sampleRows: dates.map((d) => ["x", "1", d]),
  warnings: [],
})

describe("mapping model", () => {
  it("lists importable fields, required first", () => {
    expect(mappableFields(fields).map((f) => f.key)).toEqual([
      "name",
      "price",
      "since",
    ])
  })
  it("date state: none, ok, ambiguous", () => {
    expect(dateState(analysis(["x"]), "Date").kind).toBe("none")
    expect(dateState(analysis(["2026-01-31"]), "Date")).toEqual({
      kind: "ok",
      format: "YYYY-MM-DD",
    })
    expect(dateState(analysis(["01/02/2026"]), "Date").kind).toBe("ambiguous")
  })
  it("blocks unconfirmed matches and undecided date formats", () => {
    const a = analysis(["01/02/2026"])
    const picks = {
      price: { column: "Cost", confidence: 70, confirmed: false },
      since: { column: "Date", confidence: 100, confirmed: true },
    }
    expect(blockers(picks, fields, a)).toEqual(["price", "since"])
    expect(
      blockers(
        {
          ...picks,
          price: { ...picks.price, confirmed: true },
          since: { ...picks.since, dateFormat: "DD/MM/YYYY" },
        },
        fields,
        a
      )
    ).toEqual([])
  })
  it("builds a definition the contract schema accepts", () => {
    const def = buildMappingDefinition(
      "item",
      fields,
      {
        name: { column: "Name", confidence: 100, confirmed: true },
        price: { column: "Cost", confidence: 90, confirmed: true },
        since: {
          column: "Date",
          confidence: 100,
          confirmed: true,
          dateFormat: "DD/MM/YYYY",
        },
      },
      { decimalSeparator: ",", thousands: "." }
    )
    const parsed = MappingDefinitionSchema.parse(def)
    expect(
      parsed.rules.map((r) => [r.target, r.steps.map((s) => s.fn), r.onEmpty])
    ).toEqual([
      ["price", ["toDecimal"], "ignore"],
      ["name", [], "error"],
      ["since", ["toDate"], "ignore"],
    ])
    expect(parsed.format).toMatchObject({
      decimalSeparator: ",",
      thousands: ".",
      dateFormats: { since: "DD/MM/YYYY" },
    })
  })
  it("turns a suggestion into picks with detected date format", () => {
    const picks = picksFromSuggestion(
      {
        rules: [
          {
            target: "since",
            column: "Date",
            confidence: 95,
            confirmed: true,
            tied: false,
          },
        ],
        unmatchedHeaders: [],
        missingRequired: [],
      },
      analysis(["2026-01-31"]),
      fields
    )
    expect(picks.since).toMatchObject({
      column: "Date",
      dateFormat: "YYYY-MM-DD",
    })
  })
})

describe("picksFromDefinition", () => {
  it("keeps rules whose column exists and restores number options", () => {
    const def = buildMappingDefinition(
      "unit",
      fields,
      {
        name: { column: "Name", confidence: 100, confirmed: true },
        price: { column: "Gone", confidence: 100, confirmed: true },
      },
      { decimalSeparator: ",", thousands: "." }
    )
    const r = picksFromDefinition(def, analysis(["2026-01-31"]), fields)
    expect(Object.keys(r.picks)).toEqual(["name"])
    expect(r.num).toEqual({ decimalSeparator: ",", thousands: "." })
  })
  it("restores the saved date format", () => {
    const def = buildMappingDefinition(
      "unit",
      fields,
      {
        since: {
          column: "Date",
          confidence: 100,
          confirmed: true,
          dateFormat: "DD/MM/YYYY",
        },
      },
      { decimalSeparator: ".", thousands: "," }
    )
    expect(
      picksFromDefinition(def, analysis(["01/02/2026"]), fields).picks.since
        ?.dateFormat
    ).toBe("DD/MM/YYYY")
  })
})

describe("moneyUnitFromDefinition", () => {
  const money: FieldDto[] = [{ ...fields[0]!, money: "rate" }, fields[1]!]
  const rules = (target: string) => [
    { target, from: { column: "C" }, steps: [] },
  ]
  it("keeps a stored unit", () => {
    expect(
      moneyUnitFromDefinition(
        { format: { moneyUnit: "minor" }, rules: rules("price") },
        money
      )
    ).toBe("minor")
    expect(
      moneyUnitFromDefinition(
        { format: { moneyUnit: "major" }, rules: rules("price") },
        money
      )
    ).toBe("major")
  })
  it("a legacy definition with a money column has no known unit, whatever it contains", () => {
    expect(
      moneyUnitFromDefinition({ format: {}, rules: rules("price") }, money)
    ).toBeNull()
    expect(
      moneyUnitFromDefinition(
        {
          rules: [
            {
              target: "price",
              from: { column: "C" },
              steps: [{ fn: "toMinorUnits" }],
            },
          ],
        },
        money
      )
    ).toBeNull()
  })
  it("a legacy definition without money columns needs no choice", () => {
    expect(
      moneyUnitFromDefinition({ format: {}, rules: rules("name") }, money)
    ).toBe("major")
  })
  it("new definitions carry the unit", () => {
    const d = buildMappingDefinition(
      "item",
      money,
      { price: { column: "P", confidence: 100, confirmed: true } },
      { decimalSeparator: ".", thousands: "," }
    )
    expect((d.format as { moneyUnit: string }).moneyUnit).toBe("major")
  })
})

describe("defaultTemplateName", () => {
  it("is Import, entity, date and short id", () => {
    expect(
      defaultTemplateName("Items", new Date("2026-12-04T10:00:00Z"), "ab12")
    ).toBe("Import Items 2026-12-04 ab12")
  })
  it("stays within the 120 character limit", () => {
    expect(
      defaultTemplateName(
        "x".repeat(200),
        new Date("2026-12-04T10:00:00Z"),
        "ab12"
      ).length
    ).toBe(120)
  })
})
