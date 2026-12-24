// The plan editor's save wiring (#2102).
//
// The price section keeps the text a user typed so an unparseable amount stays visible with an
// error beside it. After a successful save the editor remounts the section (`key={saveSeq}`), and
// that remount is what puts the stored amount back on screen. The component tests cover the two
// halves - typed text and stored values on mount - but nothing covered the wiring between them
// until this file.
//
// The harness is a module mock and a query client, not a seam in the component: the editor is
// composition, so the generated hooks are faked and everything else runs for real.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const server = vi.hoisted(() => {
  const plan = () => ({
    id: "plan-1",
    code: "pro",
    name: "Pro",
    description: "Pro plan",
    hasDraft: true,
    hasPublished: true,
    draft: [{ key: "inventory", value: true }],
    published: [{ key: "inventory", value: true }],
    draftPrices: [{ currency: "USD", interval: "monthly", amountMinor: 2900 }],
    publishedPrices: [
      { currency: "USD", interval: "monthly", amountMinor: 2900 },
    ],
    version: 2,
    versions: [],
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  })
  return { plan: plan(), saved: [] as Record<string, unknown>[], fresh: plan }
})

vi.mock("@/api", () => {
  // A generated hook returns the transport response: `.data` is the body, and the body of a
  // A hook returns the transport response; a platform endpoint answers `{ data: ... }`, so the
  // component reads `query.data.data`.
  const ok = (body: unknown) => ({ data: body })
  return {
    getPlatformGetPlanQueryKey: (id: string) => ["platform", "plan", id],
    getPlatformListPlansQueryKey: () => ["platform", "plans"],
    getPlatformPlanDraftImpactQueryKey: (id: string) => [
      "platform",
      "plan",
      id,
      "impact",
    ],
    usePlatformGetPlan: () => {
      console.log("HOOK_CALLED", Object.keys(server.plan).length)
      return { data: ok(server.plan), isLoading: false, isError: false }
    },
    usePlatformGetCatalog: () => ({
      data: ok({ modules: [], features: [], limits: [] }),
      isLoading: false,
    }),
    usePlatformPlanDraftImpact: () => ({
      data: ok({ changes: [], tenants: [], subscribers: 0 }),
      isLoading: false,
    }),
    usePlatformUpdatePlanDraft: () => ({
      isPending: false,
      mutateAsync: async (args: { data: Record<string, unknown> }) => {
        server.saved.push(args.data)
        // What the server now holds: the rows the editor set, merged over the rows it kept, minus
        // the rows it removed. A save that changes one row must not drop the others.
        type Row = { currency: string; interval: string; amountMinor: number }
        const set = (args.data.setPrices ?? []) as Row[]
        const remove = (args.data.removePrices ?? []) as {
          currency: string
          interval: string
        }[]
        const key = (r: { currency: string; interval: string }) =>
          `${r.currency}:${r.interval}`
        const merged = new Map(
          ((server.plan as { draftPrices: Row[] }).draftPrices ?? []).map(
            (r) => [key(r), r]
          )
        )
        for (const row of set) merged.set(key(row), row)
        for (const row of remove) merged.delete(key(row))
        server.plan = { ...server.plan, draftPrices: [...merged.values()] }
        return ok({})
      },
    }),
    usePlatformValidatePlanDraft: () => ({
      isPending: false,
      mutateAsync: async () => ok({ issues: [] }),
    }),
    usePlatformPublishPlan: () => ({
      isPending: false,
      mutateAsync: async () => ok({}),
    }),
    usePlatformRollbackPlan: () => ({
      isPending: false,
      mutateAsync: async () => ok({}),
    }),
  }
})

vi.mock("../platform-auth-module", () => ({
  useCurrentAdmin: () => ({ hasPermission: () => true }),
}))

// The editor asks for its copy from the platform-admin namespace. Returning the key keeps the
// labels stable in a test without shipping a translation file into it.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

// The marketing section owns its own queries; it is not what this test is about.
vi.mock("./plan-marketing", () => ({ PlanMarketing: () => null }))

const { PlanEditor } = await import("./plan-editor")

const AMOUNT_USD = "plans.editor.prices.amount USD:monthly"
const INVALID = "plans.editor.prices.invalidAmount"

const renderEditor = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <PlanEditor planId="plan-1" onBack={() => {}} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  server.plan = server.fresh()
  server.saved.length = 0
})

afterEach(cleanup)

describe("PlanEditor price save wiring", () => {
  it("shows the stored amount again after a save, not the text that was typed", async () => {
    renderEditor()

    const amount = await screen.findByLabelText(AMOUNT_USD)
    expect(amount).toHaveProperty("value", "29.00")

    // Unparseable text stays visible with its error, and nothing is sent for it.
    fireEvent.change(amount, { target: { value: "29,00" } })
    expect(amount).toHaveProperty("value", "29,00")
    expect(screen.getByText(INVALID)).toBeTruthy()

    // Make the draft dirty through a second row so the save button enables without touching the
    // field under test.
    await userEvent.type(
      screen.getByLabelText("plans.editor.prices.currency"),
      "EGP"
    )
    await userEvent.type(
      screen.getByLabelText("plans.editor.prices.amount"),
      "10.00"
    )
    await userEvent.click(
      screen.getByRole("button", { name: "plans.editor.prices.add" })
    )

    const save = screen.getByRole("button", { name: "plans.editor.saveDraft" })
    await waitFor(() => expect(save).toHaveProperty("disabled", false))
    await userEvent.click(save)

    // The save carried the new EGP row and nothing for USD: the row under test was never parsed,
    // so no price was sent for it and the stored 2900 stands.
    await waitFor(() => expect(server.saved.length).toBeGreaterThan(0))
    const sent = server.saved.at(-1)?.setPrices as
      { currency: string; amountMinor: number }[] | undefined
    expect(sent?.map((p) => p.currency)).toEqual(["EGP"])
    expect(sent?.[0]?.amountMinor).toBe(1000)

    // And the field now shows the stored amount again, with the error gone. This is the remount:
    // without `key={saveSeq}` the field would still read "29,00" and the alert would still be up.
    await waitFor(() =>
      expect(screen.getByLabelText(AMOUNT_USD)).toHaveProperty("value", "29.00")
    )
    expect(screen.queryByText(INVALID)).toBeNull()
  })

  it("keeps the typed text when no save happens", async () => {
    renderEditor()

    const amount = await screen.findByLabelText(AMOUNT_USD)
    fireEvent.change(amount, { target: { value: "29,00" } })

    expect(amount).toHaveProperty("value", "29,00")
    expect(screen.getByText(INVALID)).toBeTruthy()
    expect(server.saved).toHaveLength(0)
  })
})
