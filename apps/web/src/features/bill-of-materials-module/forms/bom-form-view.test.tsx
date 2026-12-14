import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import { BomFormView, type BomUnitOption } from "./bom-form-view"
import type { BomFormCopy } from "./bom-form-types"

// Copy is a plain object here, so the test reads the layout and not the translations.
const copy: BomFormCopy = {
  title: "New bill of materials",
  description: "Recipe for one assembled item.",
  code: { label: "Code", placeholder: "BOM-001" },
  name: { label: "Name", placeholder: "e.g. Chair frame" },
  outputItem: { label: "Output item" },
  unit: { label: "Unit", placeholder: "Select unit" },
  outputQty: { label: "Output quantity", placeholder: "1" },
  notes: { label: "Notes", placeholder: "Optional" },
  componentsTitle: "Component items",
  addComponent: "Add component",
  component: { label: "Item" },
  quantity: { label: "Quantity" },
  scrap: { label: "Scrap %" },
  removeComponent: "Remove component",
  costLinesTitle: "Additional costs",
  addCostLine: "Add cost line",
  costType: { label: "Cost type", placeholder: "Select cost type" },
  costDescription: { label: "Description" },
  rate: { label: "Rate" },
  amount: { label: "Amount" },
  scalesWithQty: "Scales with quantity",
  removeCostLine: "Remove cost line",
  submitLabel: "Create",
  submittingLabel: "Creating…",
  cancelLabel: "Cancel",
  invalid: "Check the highlighted fields.",
}

const units: Record<string, BomUnitOption[]> = {
  item1: [
    { value: "u1", label: "Piece" },
    { value: "u2", label: "Box" },
  ],
}

function render(overrides: Partial<Parameters<typeof BomFormView>[0]> = {}) {
  return renderToString(
    <BomFormView
      copy={copy}
      isPending={false}
      header={{
        code: "",
        name: "",
        outputItemId: "item1",
        outputUnitId: "",
        outputQty: "1",
        notes: "",
      }}
      onHeaderChange={() => {}}
      lines={[{ itemId: "item1", unitId: "", quantity: "1", scrapPercent: "" }]}
      onLineChange={() => {}}
      onAddLine={() => {}}
      onRemoveLine={() => {}}
      costLines={[
        {
          costTypeId: "",
          description: "",
          quantity: "",
          rate: "",
          amount: "",
          scalesWithQty: true,
        },
      ]}
      onCostChange={() => {}}
      onAddCost={() => {}}
      onRemoveCost={() => {}}
      unitsFor={(itemId) => units[itemId] ?? []}
      costTypeOptions={[{ value: "ct1", label: "Labour" }]}
      renderItemPicker={() => <input aria-label="Item picker" />}
      onSubmit={() => {}}
      onCancel={() => {}}
      canWrite
      {...overrides}
    />
  )
}

/** Every visible label the line and cost rows need, in the order they are rendered. */
const labelOf = (text: string) =>
  `<span class="mb-1 block text-xs text-muted-foreground">${text}</span>`

describe("BomFormView", () => {
  it("labels every component line control, not only with aria-label", () => {
    const html = render()

    for (const label of ["Item", "Unit", "Quantity", "Scrap %"]) {
      expect(html).toContain(labelOf(label))
    }
  })

  it("names the unit select with its placeholder instead of the field label", () => {
    const html = render()

    // The empty option is the hint, so a fresh line does not look like it already has a unit.
    expect(html).toContain(">Select unit</option>")
    expect(html).not.toContain(">Unit</option>")
  })

  it("still lists the units of the chosen item", () => {
    const html = render()

    expect(html).toContain(">Piece</option>")
    expect(html).toContain(">Box</option>")
  })

  it("labels every cost line control", () => {
    const html = render()

    for (const label of ["Cost type", "Description", "Rate", "Amount"]) {
      expect(html).toContain(labelOf(label))
    }
    expect(html).toContain(">Select cost type</option>")
  })

  it("puts each line control inside its own label, so the name is bound to it", () => {
    const html = render()
    const unitBlock = html.slice(html.indexOf(labelOf("Unit")))

    // The label opens, then the control, then it closes: an implicit association.
    expect(unitBlock.indexOf("<select")).toBeGreaterThan(-1)
    expect(unitBlock.indexOf("<select")).toBeLessThan(
      unitBlock.indexOf("</label>")
    )
  })
})
