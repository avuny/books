// The organisation tax section (#1266, slice S1).
//
// Two things are worth pinning here, and neither is cosmetic: the badge is the CODE's status, because
// a rate row carries no status of its own, and the section renders nothing at all for an admin without
// `read:platform-tax`. A signed badge per rate would be an invented field, so a test that only checked
// "rates appear" would miss the mistake this slice exists to avoid.
//
// The harness is a module mock and a query client, the same shape as plan-editor.test.tsx: the
// generated hooks are faked and everything else runs for real.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const server = vi.hoisted(() => ({
  codes: [
    {
      id: "code-draft",
      code: "VAT-STD",
      nameEn: "Standard rate",
      nameAr: "النسبة الأساسية",
      kind: "VAT",
      direction: "SALES",
      behavior: "ADDED",
      status: "DRAFT",
      sourceRef: null,
      signedOffBy: null,
      signedOffAt: null,
      systemKey: "eg-vat-standard",
      rateCount: 2,
    },
    {
      id: "code-active",
      code: "VAT-ZERO",
      nameEn: "Zero rated",
      nameAr: "معفاة",
      kind: "VAT",
      direction: "SALES",
      behavior: "ZERO_RATED",
      status: "ACTIVE",
      sourceRef: "Law 67/2016 art. 3",
      signedOffBy: "11111111-1111-4111-8111-111111111111",
      signedOffAt: "2026-01-05T09:00:00.000Z",
      systemKey: null,
      rateCount: 0,
    },
  ],
  rates: [
    {
      id: "rate-1",
      rateBps: 1400,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      note: "synthetic",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
}))

vi.mock("@/api", () => {
  const ok = (body: unknown) => ({ data: body })
  return {
    usePlatformListTaxCodes: () => ({
      data: ok({ items: server.codes }),
      isPending: false,
      isError: false,
    }),
    usePlatformListTaxRates: () => ({
      data: ok({ items: server.rates }),
      isPending: false,
      isError: false,
    }),
  }
})

const permissions = vi.hoisted(() => ({ allowed: true }))
vi.mock("../platform-auth-module", () => ({
  useCurrentAdmin: () => ({
    admin: null,
    hasPermission: (key: string) => permissions.allowed && key === "read:platform-tax",
  }),
}))

// Keys stay stable in the test without shipping a translation file into it.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

const { OrganizationTaxSection } = await import("./organization-tax-section")

const renderSection = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <OrganizationTaxSection orgId="org-1" />
    </QueryClientProvider>
  )
}

afterEach(() => {
  cleanup()
  permissions.allowed = true
})

describe("OrganizationTaxSection (#1266 S1)", () => {
  it("badges each code with its own status, and marks an unsigned code as not signed", () => {
    renderSection()
    expect(screen.getByText("VAT-STD")).toBeTruthy()
    expect(screen.getByText("organizations.tax.status.DRAFT")).toBeTruthy()
    expect(screen.getByText("organizations.tax.status.ACTIVE")).toBeTruthy()
    // Two codes, one of them signed: the section must show both states rather than a single blanket label.
    expect(screen.getAllByText("organizations.tax.notSigned")).toHaveLength(1)
  })

  it("shows a code's rate history with the open row marked open, and no signed badge per rate", () => {
    renderSection()
    fireEvent.click(screen.getByText("organizations.tax.showRates"))
    expect(screen.getByText("14.00%")).toBeTruthy()
    expect(screen.getByText("organizations.tax.openEnded")).toBeTruthy()
    // A rate has no status of its own, so there is exactly one badge per code and none for a rate.
    expect(screen.getAllByText("organizations.tax.status.DRAFT")).toHaveLength(1)
  })

  it("renders nothing at all for an admin without read:platform-tax", () => {
    permissions.allowed = false
    const { container } = renderSection()
    expect(container.textContent).toBe("")
  })
})

describe("OrganizationTaxSection unsigned-drafts view (#1266 S3)", () => {
  it("filters to the codes still in DRAFT with no signer, and says what each is missing", () => {
    renderSection()
    fireEvent.click(screen.getByText("organizations.tax.onlyUnsigned"))
    // VAT-STD is DRAFT with no signer; VAT-ZERO is ACTIVE and signed, so it drops out.
    expect(screen.getByText("VAT-STD")).toBeTruthy()
    expect(screen.queryByText("VAT-ZERO")).toBeNull()
    // The unsigned code has no source reference and two rate rows: both are named, the rate row is not.
    expect(screen.getByText("organizations.tax.missing")).toBeTruthy()
  })

  it("shows the signed, active code again when the filter is switched off", () => {
    renderSection()
    const toggle = screen.getByText("organizations.tax.onlyUnsigned")
    fireEvent.click(toggle)
    expect(screen.queryByText("VAT-ZERO")).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByText("VAT-ZERO")).toBeTruthy()
  })
})
