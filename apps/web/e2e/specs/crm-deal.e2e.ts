import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  advanceOpportunity,
  convertLead,
  createLead,
  createOpportunity,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  listOpportunities,
  listSalesOrders,
  loseOpportunity,
  qualifyLead,
  registerAccount,
  switchModuleOff,
  uniqueId,
  winOpportunity,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

const t = copy("opportunity")

// The e2e default plan includes CRM (apps/server/src/api/test-support/database.ts), so the
// module-disabled journeys switch `crm` off themselves instead of inheriting an organization
// whose plan lacks it; every `createOpportunity` arrange below still answers
// CRM_MODULE_DISABLED. The rest are `test.fixme` on their own arrange, not on entitlement.

test.describe("crm deals (real browser, real API, real database)", () => {
  test("with CRM disabled the sidebar has no Opportunities entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "crm")

    await page.goto(`/organization/${org.id}/crm/opportunities`)
    await expect(
      page.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Opportunities while CRM is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("list.title"), exact: true })
    ).toHaveCount(0)
    await expect(page.getByText(t("empty.title")).first()).toBeVisible()

    // The create form needs a lead to submit, and no lead can exist while
    // CRM is locked — so the write rejection is proven through the API.
    const res = await request.post(
      `${API_URL}/api/opportunity/organizations/${org.id}/crm/opportunities`,
      {
        data: {
          leadId: "11111111-1111-4111-8111-111111111111",
          ownerId: account.id,
          title: "Blocked deal",
          currencyCode: "USD",
        },
        headers: { authorization: `Bearer ${account.accessToken}` },
      }
    )
    expect(res.status()).toBe(403)
    const body = (await res.json()) as {
      success: boolean
      code?: string
    }
    expect(body.success).toBe(false)
    expect(body.code).toBe("CRM_MODULE_DISABLED")

    // Nothing was created.
    await expect
      .poll(
        async () => (await listOpportunities(request, account, org.id)).total
      )
      .toBe(0)
  })

  test("with CRM disabled the pipeline board and report render empty", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "crm")

    await page.goto(`/organization/${org.id}/crm/pipeline`)
    await expect(
      page.getByRole("heading", { name: t("pipeline.title"), exact: true })
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: t("report.title") })
    ).toBeVisible()
    // The report card shows the no-closed-deals copy twice (win-rate and
    // average-size sections); exactly one is asserted here.
    await expect(
      page.getByText(t("report.noClosedDeals")).first()
    ).toBeVisible()
    await expect(page.getByText(t("report.noOpenDeals"))).toBeVisible()
  })

  test.describe("arabic", () => {
    test.use({ locale: "ar" })

    test("with CRM disabled the Arabic deal list shows the empty state", async ({
      signedInPage: page,
      account,
      request,
    }) => {
      const ar = copyLocale("opportunity", "ar")
      const org = await createOrganization(request, account)
      await switchModuleOff(request, account, org.id, "crm")

      await page.goto(`/organization/${org.id}/crm/opportunities`)
      await expect(
        page.getByRole("heading", { name: ar("list.title") })
      ).toBeVisible()
      // The shared DataTable renders the empty state twice (desktop table +
      // `md:hidden` mobile block); exactly one is visible per viewport.
      await expect(page.getByText(ar("empty.title")).first()).toBeVisible()
      // RTL: the document direction follows the Arabic locale.
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
    })
  })

  test.fixme("deal journey: list → details → back", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const title = `E2E Deal ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
      email: `e2e-${uniqueId()}@example.com`,
    })
    const deal = await createOpportunity(request, account, org.id, {
      leadId: lead.id,
      ownerId: account.id,
      title,
      amountMinor: "250000",
      currencyCode: "EUR",
    })

    await page.goto(`/organization/${org.id}/crm/opportunities`)
    await expect(page.getByText(title)).toBeVisible()
    await page.getByText(title).click()

    await expect(page.getByRole("heading", { name: title })).toBeVisible()
    await expect(page.getByText(lead.contactName)).toBeVisible()

    await page.getByRole("button", { name: t("details.back") }).click()
    await expect(
      page.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    await expect(page.getByText(title)).toBeVisible()

    // Side effect verified through the API, not the UI.
    await expect
      .poll(async () =>
        (await listOpportunities(request, account, org.id)).items.map(
          (item) => item.id
        )
      )
      .toContain(deal.id)
  })

  test.fixme("board drag advances a deal to the next stage", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const title = `E2E Deal ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
    })
    const deal = await createOpportunity(request, account, org.id, {
      leadId: lead.id,
      ownerId: account.id,
      title,
    })

    await page.goto(`/organization/${org.id}/crm/pipeline`)
    await expect(page.getByText(title)).toBeVisible()

    // Drag the card into the Qualification column; the advance dialog
    // confirms the move (a drop never PATCHes a stage directly).
    await page.getByText(title).dragTo(
      page.getByRole("region", {
        name: t("labels.stages.QUALIFICATION"),
      })
    )
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText(t("advance.title"))).toBeVisible()
    await dialog.getByRole("button", { name: t("advance.submitLabel") }).click()

    await expect
      .poll(
        async () =>
          (await listOpportunities(request, account, org.id)).items.find(
            (item) => item.id === deal.id
          )?.stage
      )
      .toBe("QUALIFICATION")
  })

  test.fixme("win from the pipeline card after conversion, with Sales disabled", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // A fresh org has Sales disabled as well as CRM locked; once CRM is
    // entitled this journey must still win with no sales order created.
    const org = await createOrganization(request, account)
    const title = `E2E Deal ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
      companyName: `E2E Corp ${uniqueId()}`,
    })
    const deal = await createOpportunity(request, account, org.id, {
      leadId: lead.id,
      ownerId: account.id,
      title,
    })
    await advanceOpportunity(request, account, org.id, deal.id, "QUALIFICATION")
    await advanceOpportunity(request, account, org.id, deal.id, "PROPOSAL")
    await advanceOpportunity(request, account, org.id, deal.id, "NEGOTIATION")
    await qualifyLead(request, account, org.id, lead.id)
    await convertLead(request, account, org.id, lead.id)

    await page.goto(`/organization/${org.id}/crm/pipeline`)
    const card = page.getByText(title)
    await expect(card).toBeVisible()
    await page
      .getByRole("button", { name: t("actions.win") })
      .first()
      .click()

    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText(t("win.title"))).toBeVisible()
    await dialog.getByRole("button", { name: t("win.submitLabel") }).click()

    await expect
      .poll(
        async () =>
          (await listOpportunities(request, account, org.id)).items.find(
            (item) => item.id === deal.id
          )?.stage
      )
      .toBe("WON")

    // Winning creates no Sales document (DEAL-AC8).
    await expect
      .poll(async () => (await listSalesOrders(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("pipeline report shows win rate, average size and aging", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)

    // Two won (1000 + 3000 USD), one lost, one still open.
    for (const amountMinor of ["1000", "3000"]) {
      const lead = await createLead(request, account, org.id, {
        ownerId: account.id,
        contactName: `E2E Lead ${uniqueId()}`,
      })
      const deal = await createOpportunity(request, account, org.id, {
        leadId: lead.id,
        ownerId: account.id,
        title: `E2E Won ${uniqueId()}`,
        amountMinor,
        currencyCode: "USD",
      })
      await advanceOpportunity(
        request,
        account,
        org.id,
        deal.id,
        "QUALIFICATION"
      )
      await advanceOpportunity(request, account, org.id, deal.id, "PROPOSAL")
      await advanceOpportunity(request, account, org.id, deal.id, "NEGOTIATION")
      await qualifyLead(request, account, org.id, lead.id)
      await convertLead(request, account, org.id, lead.id)
      await winOpportunity(request, account, org.id, deal.id)
    }
    const lostLead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
    })
    const lost = await createOpportunity(request, account, org.id, {
      leadId: lostLead.id,
      ownerId: account.id,
      title: `E2E Lost ${uniqueId()}`,
    })
    await advanceOpportunity(request, account, org.id, lost.id, "QUALIFICATION")
    await advanceOpportunity(request, account, org.id, lost.id, "PROPOSAL")
    await advanceOpportunity(request, account, org.id, lost.id, "NEGOTIATION")
    await loseOpportunity(request, account, org.id, lost.id, "No budget")
    // One deal stays open so the aging buckets are non-empty.
    const openLead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
    })
    await createOpportunity(request, account, org.id, {
      leadId: openLead.id,
      ownerId: account.id,
      title: `E2E Open ${uniqueId()}`,
    })
    await page.goto(`/organization/${org.id}/crm/pipeline`)
    await expect(
      page.getByRole("heading", { name: t("report.title") })
    ).toBeVisible()
    await expect(
      page.getByText(
        t("report.closedDeals").replace("{won}", "2").replace("{lost}", "1")
      )
    ).toBeVisible()
    // Average of 1000 + 3000 minor units = 2000 = 20.00 USD.
    await expect(page.getByText("20.00 USD")).toBeVisible()
    // The open deal ages in the youngest bucket.
    await expect(page.getByText(`${t("report.buckets.0-7")}: 1`)).toBeVisible()
  })

  test.fixme("a viewer sees the deal list but no create button", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // The invite/accept arrange below is unrun (this test is fixme on the
    // CRM arrange); verify it when the fixme is lifted.
    const org = await createOrganization(request, account)
    const title = `E2E Deal ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
    })
    await createOpportunity(request, account, org.id, {
      leadId: lead.id,
      ownerId: account.id,
      title,
    })

    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const inviteeIdentifier = `e2e-viewer-${uniqueId()}@example.com`
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      inviteeIdentifier,
      viewerRoleId
    )
    const member = await registerAccount(request, inviteeIdentifier)
    await acceptInvitation(request, member, invitation.id)

    // The signed-in fixture page carries the owner's token, so the member
    // gets a fresh page with their own token.
    const memberPage = await page.context().newPage()
    await memberPage.addInitScript(
      (token) => localStorage.setItem("accessToken", token),
      member.accessToken
    )
    await memberPage.goto(`/organization/${org.id}/crm/opportunities`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") })
    ).toHaveCount(0)
    await expect(memberPage.getByText(title)).toBeVisible()
  })
})

// #1176: a failed submit on the create-deal form shows the validation
// messages in the variant's language (expected strings come from the
// opportunity locale files, so Arabic variants assert the Arabic strings
// themselves after a real validation failure).
const VALIDATION_BOOT = { timeout: 30_000 }
const validationDesktop = { width: 1440, height: 900 }
const validationMobile = { width: 390, height: 844 }

const validationVariants = [
  {
    name: "en-light-desktop",
    locale: "en",
    theme: "light",
    viewport: validationDesktop,
  },
  {
    name: "en-dark-desktop",
    locale: "en",
    theme: "dark",
    viewport: validationDesktop,
  },
  {
    name: "ar-light-desktop",
    locale: "ar",
    theme: "light",
    viewport: validationDesktop,
  },
  {
    name: "ar-dark-desktop",
    locale: "ar",
    theme: "dark",
    viewport: validationDesktop,
  },
  {
    name: "en-light-mobile",
    locale: "en",
    theme: "light",
    viewport: validationMobile,
  },
  {
    name: "en-dark-mobile",
    locale: "en",
    theme: "dark",
    viewport: validationMobile,
  },
  {
    name: "ar-light-mobile",
    locale: "ar",
    theme: "light",
    viewport: validationMobile,
  },
  {
    name: "ar-dark-mobile",
    locale: "ar",
    theme: "dark",
    viewport: validationMobile,
  },
] as const

for (const v of validationVariants) {
  const localeCopy = copyLocale("opportunity", v.locale)

  test.describe(`crm deal validation, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("create deal with a blank title and an invalid amount shows the localized validation messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)

      await page.goto(`/organization/${org.id}/crm/opportunities`)
      await expect(
        page.getByRole("heading", { name: localeCopy("list.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await page
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // Title starts blank and the amount is not a number for the EGP
      // currency, so a failed submit must surface both localized messages.
      await dialog
        .getByLabel(localeCopy("fields.amount.label"))
        .fill("not-a-number")
      await dialog.getByLabel(localeCopy("fields.currency.label")).fill("EGP")
      await dialog
        .getByRole("button", { name: localeCopy("create.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.titleRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await expect(
        dialog.getByText(localeCopy("validation.amountInvalid"))
      ).toBeVisible(VALIDATION_BOOT)
      await testInfo.attach(`crm-deal-validation-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}
