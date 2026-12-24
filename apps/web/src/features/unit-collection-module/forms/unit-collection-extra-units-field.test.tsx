import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import { useForm } from "react-hook-form"

vi.mock("../unit-collection-api", () => ({
  useUnitDetails: () => ({ unit: undefined }),
  useUnitOptions: () => ({
    options: [],
    isLoading: false,
    isSearching: false,
    isError: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: () => {},
    retry: () => {},
    search: "",
    onSearchChange: () => {},
    onOpenChange: () => {},
  }),
}))

import { UnitCollectionExtraUnitsField } from "./unit-collection-extra-units-field"
import type { UnitCollectionFormInput } from "./unit-collection-form-schema"

const copy = {
  label: "Other units",
  description: "desc",
  empty: "empty",
  add: "Add unit",
  remove: "Remove",
  pickBaseFirst: "pick base",
  unit: { label: "Unit", placeholder: "Select" },
  conversion: {
    amount: { label: "Amount", placeholder: "1" },
    directionLabel: "Direction",
    formatPerUnit: (l: { unit: string; amount: string; base: string }) =>
      `1 ${l.unit} = ${l.amount} ${l.base}`,
    formatPerBase: (l: { unit: string; amount: string; base: string }) =>
      `1 ${l.base} = ${l.amount} ${l.unit}`,
    unitFallback: "unit",
    baseFallback: "base",
    amountFallback: "1",
  },
}

const pickerConfig = {
  orgId: "org-1",
  copy: {
    loading: "loading",
    loadingMore: "more",
    empty: "none",
    error: "error",
    retry: "retry",
  },
}

function Harness({ locked }: { locked: boolean }) {
  const form = useForm<UnitCollectionFormInput>({
    defaultValues: {
      name: "Weight",
      baseUnitId: "pc",
      units: [
        { unitId: "kg", conversionFactor: "2" },
        { unitId: "", conversionFactor: "" },
      ],
    },
  })
  return (
    <UnitCollectionExtraUnitsField
      control={form.control}
      setValue={form.setValue}
      copy={copy}
      pickerConfig={pickerConfig}
      canAdd
      locked={locked}
    />
  )
}

function amountInput(html: string, index: number): string {
  const match = html.match(
    new RegExp(`<input[^>]*id="units\\.${index}\\.conversionFactor"[^>]*>`)
  )
  if (!match) throw new Error(`amount input ${index} not rendered: ${html}`)
  return match[0]
}

describe("UnitCollectionExtraUnitsField locked collection (#1296)", () => {
  it("disables the Amount of a pre-existing row when locked, keeps a new row and Add unit live", () => {
    const html = renderToString(<Harness locked />)
    expect(amountInput(html, 0)).toContain('disabled=""')
    expect(amountInput(html, 0)).toContain('value="2"')
    expect(amountInput(html, 1)).not.toContain('disabled=""')
    const addTag = html
      .slice(0, html.indexOf("Add unit"))
      .split("<button")
      .at(-1)
    expect(addTag).not.toContain('disabled=""')
  })

  it("leaves the Amount editable when not locked", () => {
    const html = renderToString(<Harness locked={false} />)
    expect(amountInput(html, 0)).not.toContain('disabled=""')
  })
})
