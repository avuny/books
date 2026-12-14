import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  uniqueId,
} from "../support/api.ts"
import { API_URL } from "../support/env.ts"
import { copy } from "../support/copy.ts"

const t = copy("dashboard")

const WIDGET_IDS = [
  "income",
  "expenses",
  "net_profit",
  "cash_on_hand",
  "sales",
  "purchases",
  "receivables",
  "payables",
  "cash_breakdown",
  "attention",
  "stock_snapshot",
  "stock_value",
  "recent_activity",
  "main_chart",
]

/** Waits until the page settled: heading shown, no widget still loading. */
async function settle(page: Page) {
  await expect(
    page.getByRole("heading", { level: 1, name: t("ui.title") })
  ).toBeVisible()
  await page.waitForLoadState("networkidle")
  await expect(page.locator('[data-state="loading"]')).toHaveCount(0)
}

test.describe("dashboard (real browser, real API, real database)", () => {
  test("the owner's dashboard renders without widget errors, passes axe, and has no horizontal scroll at 360px", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}`)
    await settle(page)
    await expect(page.locator('[data-state="error"]')).toHaveCount(0)

    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze()
    expect(
      axe.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        first: v.nodes[0]?.target,
        html: v.nodes[0]?.html,
      })),
      "axe violations on the dashboard"
    ).toEqual([])

    await page.setViewportSize({ width: 360, height: 800 })
    await settle(page)
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
    expect(overflow, "horizontal overflow in px at 360px").toBeLessThanOrEqual(
      0
    )
  })

  test("a Viewer sees exactly the widgets the API allows, and the API refuses the rest by id", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const identifier = `e2e-viewer-${uniqueId()}@example.com`
    // The invitee exists before the invite, so the invitation is targeted at their user id.
    const member = await registerAccount(request, identifier)
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      identifier,
      viewerRoleId
    )
    await acceptInvitation(request, member, invitation.id)

    const headers = { authorization: `Bearer ${member.accessToken}` }
    const base = `${API_URL}/api/dashboard/organizations/${org.id}`
    const layoutRes = await request.get(`${base}/layout`, { headers })
    expect(layoutRes.status()).toBe(200)
    const layout = (await layoutRes.json()) as {
      data: { widgets: { id: string }[] }
    }
    const allowed = new Set(layout.data.widgets.map((w) => w.id))

    for (const id of WIDGET_IDS) {
      const res = await request.get(`${base}/widgets/${id}`, { headers })
      if (allowed.has(id)) expect(res.status(), `listed widget ${id}`).toBe(200)
      else
        expect(res.status(), `unlisted widget ${id} must be refused`).not.toBe(
          200
        )
    }

    // The page shows one card per listed widget and none for the others.
    const memberPage = await page.context().newPage()
    await memberPage.addInitScript(
      (token) => localStorage.setItem("accessToken", token),
      member.accessToken
    )
    await memberPage.goto(`/organization/${org.id}`)
    await settle(memberPage)
    await expect(memberPage.locator('[data-state="error"]')).toHaveCount(0)
    for (const id of WIDGET_IDS) {
      const card = memberPage.locator(
        `[data-testid="kpi-${id}"], [data-testid="widget-${id}"]`
      )
      if (allowed.has(id))
        await expect(card.first(), `card for ${id}`).toBeVisible()
      else await expect(card, `no card for ${id}`).toHaveCount(0)
    }
  })
})
