// The organisation tax section with the REAL translator (#2128).
//
// `organization-tax-section.test.tsx` mocks react-i18next as `t: key => key`. That proves the component
// calls `t`; it can never prove the string interpolates. Three keys shipped with single-brace placeholders
// and the mocked suite stayed green while a platform admin read `Needs sign-off ({count})` on screen.
//
// So this file uses no i18n mock. It builds an instance with the same options as the app's own init
// (`apps/platform-web/src/i18n/i18n.ts`: `escapeValue: false`, default delimiters) and renders the
// section through it, then asserts what a person would actually read.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import i18n from "i18next"
import { I18nextProvider, initReactI18next } from "react-i18next"
import { afterEach, describe, expect, it, vi } from "vitest"

import { platformAdminTranslationsEn } from "@avuny/contracts/platform-admin"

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

vi.mock("../platform-auth-module", () => ({
  useCurrentAdmin: () => ({
    admin: null,
    hasPermission: (key: string) => key === "read:platform-tax",
  }),
}))

const { OrganizationTaxSection } = await import("./organization-tax-section")

const testI18n = i18n.createInstance()
await testI18n.use(initReactI18next).init({
  resources: { en: { "platform-admin": platformAdminTranslationsEn } },
  lng: "en",
  fallbackLng: "en",
  defaultNS: "platform-admin",
  interpolation: { escapeValue: false },
  returnNull: false,
})

const renderSection = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <I18nextProvider i18n={testI18n}>
      <QueryClientProvider client={client}>
        <OrganizationTaxSection orgId="org-1" />
      </QueryClientProvider>
    </I18nextProvider>
  )
}

afterEach(() => {
  cleanup()
})

describe("OrganizationTaxSection interpolation (#2128)", () => {
  it("shows the unsigned count as a number, not as the placeholder", () => {
    renderSection()
    // One DRAFT code with no signer, so the count is 1 and the label must read the number.
    expect(screen.getByText("Needs sign-off (1)")).toBeTruthy()
    expect(screen.queryByText(/Needs sign-off \(\{count\}\)/)).toBeNull()
  })

  it("shows each code's rate-row count as a number", () => {
    renderSection()
    expect(screen.getByText("2 rate rows")).toBeTruthy()
    expect(screen.queryByText(/\{count\} rate rows/)).toBeNull()
  })

  it("names what an unsigned code is missing, with the items interpolated", () => {
    renderSection()
    fireEvent.click(screen.getByText("Needs sign-off (1)"))
    // VAT-STD has no source reference and no signer, and it does have rate rows, so two items are named.
    expect(screen.getByText("Missing: source reference, signer")).toBeTruthy()
    expect(screen.queryByText(/Missing: \{items\}/)).toBeNull()
  })
})
