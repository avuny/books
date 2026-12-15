import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  activateCampaign,
  addCampaignRecipient,
  completeCampaign,
  createCampaign,
  createLead,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  listCampaigns,
  listSalesOrders,
  registerAccount,
  switchModuleOff,
  uniqueId,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"

const t = copy("campaign")
const leadT = copy("lead")

// The e2e default plan includes CRM (apps/server/src/api/test-support/database.ts), so the
// module-disabled journey switches `crm` off itself instead of inheriting an organization whose
// plan lacks it; every `createCampaign` arrange below still answers 403 CRM_MODULE_DISABLED.
// The rest are `test.fixme` on their own arrange, not on entitlement.

test.describe("crm campaigns (real browser, real API, real database)", () => {
  test("with CRM disabled the sidebar has no Campaigns entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "crm")

    await page.goto(`/organization/${org.id}/crm/campaigns`)
    await expect(
      page.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Campaigns while CRM is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("list.title"), exact: true })
    ).toHaveCount(0)
    // The shared DataTable renders the empty state twice (desktop table +
    // `md:hidden` mobile block); exactly one is visible per viewport.
    await expect(page.getByText(t("empty.title")).first()).toBeVisible()

    // Create is attempted as the owner; the server rejects it.
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByLabel(t("fields.name.label"))
      .fill(`E2E Campaign ${uniqueId()}`)
    await dialog.getByRole("button", { name: t("create.submitLabel") }).click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.CRM_MODULE_DISABLED")
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listCampaigns(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("campaign journey: activate → enrol → attribute → complete → report renders", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const campaignName = `E2E Campaign ${uniqueId()}`
    const campaign = await createCampaign(request, account, org.id, {
      ownerId: account.id,
      name: campaignName,
      channel: "EMAIL",
    })
    await activateCampaign(request, account, org.id, campaign.id)

    const companyName = `E2E Corp ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
      companyName,
      campaignId: campaign.id,
    })
    await addCampaignRecipient(request, account, org.id, campaign.id, {
      leadId: lead.id,
    })

    await page.goto(`/organization/${org.id}/crm/campaigns/${campaign.id}`)
    await expect(
      page.getByRole("heading", { name: campaignName })
    ).toBeVisible()
    await expect(
      page.getByText(t("labels.statuses.ACTIVE"), { exact: true })
    ).toBeVisible()
    // The enrolled lead shows in the recipient list; the report counts it
    // as a sourced lead (recipients are never counted twice).
    await expect(page.getByText(companyName)).toBeVisible()
    await expect(
      page.getByText(t("report.title"), { exact: true })
    ).toBeVisible()
    await expect(page.getByText(t("report.noRevenue"))).toBeVisible()

    // Complete through the UI: only the legal move is offered.
    await page.getByRole("button", { name: t("actions.complete") }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText(t("complete.title"))).toBeVisible()
    await dialog
      .getByRole("button", { name: t("complete.submitLabel") })
      .click()
    await expect(
      page.getByText(t("labels.statuses.COMPLETED"), { exact: true })
    ).toBeVisible()
    await expect(
      page.getByText(t("report.title"), { exact: true })
    ).toBeVisible()

    // Side effects verified through the API, not the UI.
    await expect
      .poll(
        async () =>
          (await listCampaigns(request, account, org.id)).items.find(
            (item) => item.id === campaign.id
          )?.status
      )
      .toBe("COMPLETED")
    await expect
      .poll(
        async () =>
          (await listCampaigns(request, account, org.id)).items.find(
            (item) => item.id === campaign.id
          )?.attributedLeadCount
      )
      .toBe(1)
  })

  test.fixme("attributed lead shows its campaign; the picker is hidden on edit", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const campaignName = `E2E Campaign ${uniqueId()}`
    const campaign = await createCampaign(request, account, org.id, {
      ownerId: account.id,
      name: campaignName,
      channel: "EVENT",
    })
    const contactName = `E2E Lead ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName,
      campaignId: campaign.id,
    })

    // The lead detail shows the campaign name as a link to the campaign.
    await page.goto(`/organization/${org.id}/crm/leads/${lead.id}`)
    await expect(page.getByRole("heading", { name: contactName })).toBeVisible()
    await page.getByRole("link", { name: campaignName }).click()
    await expect(page).toHaveURL(new RegExp(`/crm/campaigns/${campaign.id}$`))
    await expect(
      page.getByRole("heading", { name: campaignName })
    ).toBeVisible()

    // Back on the lead, the edit form has no campaign picker: first-touch
    // attribution is set at creation and never overwritten.
    await page.goto(`/organization/${org.id}/crm/leads/${lead.id}`)
    await page.getByRole("button", { name: leadT("actions.edit") }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByLabel(leadT("fields.campaign.label"))).toHaveCount(
      0
    )
  })

  test.fixme("campaign journey with Sales disabled: full flow runs and no sales order is created (CAM-AC7)", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // A fresh e2e org has Sales disabled (as well as CRM locked), so this
    // journey exercises the Sales-disabled path once CRM is entitled.
    const org = await createOrganization(request, account)
    const campaignName = `E2E Campaign ${uniqueId()}`
    const campaign = await createCampaign(request, account, org.id, {
      ownerId: account.id,
      name: campaignName,
      channel: "EMAIL",
    })
    await activateCampaign(request, account, org.id, campaign.id)

    const companyName = `E2E Corp ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
      companyName,
      campaignId: campaign.id,
    })
    await addCampaignRecipient(request, account, org.id, campaign.id, {
      leadId: lead.id,
    })

    await page.goto(`/organization/${org.id}/crm/campaigns/${campaign.id}`)
    await expect(
      page.getByRole("heading", { name: campaignName })
    ).toBeVisible()
    await expect(page.getByText(companyName)).toBeVisible()
    await expect(
      page.getByText(t("report.title"), { exact: true })
    ).toBeVisible()

    await completeCampaign(request, account, org.id, campaign.id)
    await page.goto(`/organization/${org.id}/crm/campaigns/${campaign.id}`)
    await expect(
      page.getByText(t("labels.statuses.COMPLETED"), { exact: true })
    ).toBeVisible()

    // The whole flow ran with Sales disabled and created no Sales document.
    await expect
      .poll(async () => (await listSalesOrders(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("a viewer sees the campaign list but no create button (CAM-AC5)", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // The invite/accept arrange below is unrun (this test is fixme on the
    // CRM arrange); verify it when the fixme is lifted.
    const org = await createOrganization(request, account)
    const campaignName = `E2E Campaign ${uniqueId()}`
    await createCampaign(request, account, org.id, {
      ownerId: account.id,
      name: campaignName,
      channel: "EVENT",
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
    await memberPage.goto(`/organization/${org.id}/crm/campaigns`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") })
    ).toHaveCount(0)
    await expect(memberPage.getByText(campaignName)).toBeVisible()
  })
})

/**
 * #1176: form validation messages render in the user's language. The
 * expected strings come from the campaign locale files, so the Arabic
 * variants assert the Arabic string itself after a real validation
 * failure, not a hard-coded copy.
 */
const validationDesktop = { width: 1440, height: 900 }
const validationMobile = { width: 390, height: 844 }
const VALIDATION_BOOT = { timeout: 30_000 }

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
  const localeCopy = copyLocale("campaign", v.locale)

  test.describe(`crm campaign validation, ${v.name}`, () => {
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

    test("create campaign with a blank name and cost without currency shows the localized validation messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)

      await page.goto(`/organization/${org.id}/crm/campaigns`)
      await expect(
        page.getByRole("heading", { name: localeCopy("list.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await page
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // Name starts blank and cost is entered without a currency, so a
      // failed submit must surface both localized messages.
      await dialog.getByLabel(localeCopy("fields.costMinor.label")).fill("5000")
      await dialog
        .getByRole("button", { name: localeCopy("create.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.nameRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await expect(
        dialog.getByText(localeCopy("validation.costCurrencyTogether"))
      ).toBeVisible(VALIDATION_BOOT)
      await testInfo.attach(`crm-campaign-validation-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}
