import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import type { BatchListItem } from "../types"
import { BatchCard } from "./batch-card"

const LABELS = {
  manufacturedOn: "Manufactured",
  expiresOn: "Expires",
  shelfLife: "Shelf life",
  notes: "Notes",
}

const batch: BatchListItem = {
  id: "6f1d3c9a-1b2c-4d5e-8f90-1a2b3c4d5e6f",
  itemId: "3f1c9d5e-0b7a-4c2d-8e6f-1a2b3c4d5e6f",
  batchNumber: "LOT-2026-014",
  manufacturedOn: "2026-01-10",
  expiresOn: "2027-01-10",
  shelfLifeValue: 12,
  shelfLifeUnit: "MONTH",
  status: "available",
  notes: "first pallet",
}

function render(
  overrides: Partial<BatchListItem> = {},
  statusLabel = "Available"
) {
  return renderToString(
    <BatchCard
      batch={{ ...batch, ...overrides }}
      statusLabel={statusLabel}
      manufacturedOn="10 Jan 2026"
      expiresOn="10 Jan 2027"
      shelfLife="12 Months"
      labels={LABELS}
    />
  )
}

describe("batch card at phone width (#1740)", () => {
  it("carries every field the table carries", () => {
    const html = render()
    for (const text of [
      "LOT-2026-014",
      "Available",
      "Manufactured",
      "10 Jan 2026",
      "Expires",
      "10 Jan 2027",
      "Shelf life",
      "12 Months",
      "first pallet",
    ]) {
      expect(html).toContain(text)
    }
  })

  it("leaves the notes line out when the batch has none", () => {
    const html = render({ notes: null })
    expect(html).not.toContain(LABELS.notes)
  })

  it("wraps a long batch number rather than pushing the badge off the card", () => {
    const html = render({
      batchNumber: "BAT-20261217-L3JY-1-EXTRA-LONG-SUFFIX",
    })
    expect(html).toContain("break-all")
    expect(html).toContain("BAT-20261217-L3JY-1-EXTRA-LONG-SUFFIX")
  })

  it("uses the localized status text it is given", () => {
    expect(render({ status: "quarantined" }, "قيد الحجر")).toContain(
      "قيد الحجر"
    )
  })
})
