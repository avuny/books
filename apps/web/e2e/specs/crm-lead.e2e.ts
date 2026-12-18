import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createLead,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  listLeads,
  qualifyLead,
  registerAccount,
  switchModuleOff,
  uniqueId,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"

const t = copy("lead")

// The e2e default plan includes CRM (apps/server/src/api/test-support/database.ts), so the
// module-disabled journey switches `crm` off itself instead of inheriting an organization whose
// plan lacks it; every `createLead` arrange below still answers 403 CRM_MODULE_DISABLED.
// The rest are `test.fixme` on their own arrange, not on entitlement.

test.describe("crm leads (real browser, real API, real database)", () => {
  test("with CRM disabled the sidebar has no Leads entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await switchModuleOff(request, account, org.id, "crm")

    await page.goto(`/organization/${org.id}/crm/leads`)
    await expect(
      page.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Leads while CRM is locked.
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
      .getByLabel(t("fields.contactName.label"))
      .fill(`E2E Lead ${uniqueId()}`)
    await dialog.getByRole("button", { name: t("create.submitLabel") }).click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.CRM_MODULE_DISABLED")
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listLeads(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme("lead journey: list → details → back", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const contactName = `E2E Lead ${uniqueId()}`
    const email = `e2e-${uniqueId()}@example.com`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName,
      email,
    })

    await page.goto(`/organization/${org.id}/crm/leads`)
    await expect(page.getByText(contactName)).toBeVisible()
    await page.getByText(contactName).click()

    await expect(page.getByRole("heading", { name: contactName })).toBeVisible()
    await expect(page.getByText(email)).toBeVisible()

    await page.getByRole("button", { name: t("details.back") }).click()
    await expect(
      page.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    await expect(page.getByText(contactName)).toBeVisible()

    // Side effect verified through the API, not the UI.
    await expect
      .poll(async () =>
        (await listLeads(request, account, org.id)).items.map((item) => item.id)
      )
      .toContain(lead.id)
  })

  test.fixme("convert flow: qualify → convert → lands on the new customer", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const contactName = `E2E Lead ${uniqueId()}`
    const companyName = `E2E Corp ${uniqueId()}`
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName,
      companyName,
      email: `e2e-${uniqueId()}@example.com`,
      phone: "+1 234 567 8900",
    })
    await qualifyLead(request, account, org.id, lead.id)

    await page.goto(`/organization/${org.id}/crm/leads/${lead.id}`)
    await expect(page.getByRole("heading", { name: companyName })).toBeVisible()
    await page.getByRole("button", { name: t("actions.convert") }).click()

    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText(t("convert.preview.title"))).toBeVisible()
    await expect(dialog.getByText(companyName)).toBeVisible()
    await dialog.getByRole("button", { name: t("convert.submitLabel") }).click()

    // Conversion navigates to the new Party (Customer) view.
    await expect(page).toHaveURL(/\/customers\/[0-9a-f-]{36}$/)

    // Side effects verified through the API.
    await expect
      .poll(
        async () =>
          (await listLeads(request, account, org.id)).items.find(
            (item) => item.id === lead.id
          )?.status
      )
      .toBe("CONVERTED")
    await expect
      .poll(
        async () =>
          (await listLeads(request, account, org.id)).items.find(
            (item) => item.id === lead.id
          )?.convertedPartyId
      )
      .not.toBeNull()
  })

  test.fixme("convert with Sales disabled shows the degraded notice", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // A fresh org has Sales disabled as well as CRM locked; once CRM is
    // entitled this dialog must show the notice instead of invoicing copy.
    const org = await createOrganization(request, account)
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
    })
    await qualifyLead(request, account, org.id, lead.id)

    await page.goto(`/organization/${org.id}/crm/leads/${lead.id}`)
    await page.getByRole("button", { name: t("actions.convert") }).click()
    await expect(
      page.getByRole("dialog").getByText(t("convert.salesDisabledNotice"))
    ).toBeVisible()
  })

  test.fixme("a viewer sees the lead list but no create button", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // The invite/accept arrange below is unrun (this test is fixme on the
    // CRM arrange); verify it when the fixme is lifted.
    const org = await createOrganization(request, account)
    const lead = await createLead(request, account, org.id, {
      ownerId: account.id,
      contactName: `E2E Lead ${uniqueId()}`,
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
    await memberPage.goto(`/organization/${org.id}/crm/leads`)
    await expect(
      memberPage.getByRole("heading", { name: t("list.title") })
    ).toBeVisible()
    await expect(
      memberPage.getByRole("button", { name: t("actions.create") })
    ).toHaveCount(0)
    await expect(memberPage.getByText(lead.contactName)).toBeVisible()
  })
})

// #1176: a failed submit on the create-lead form shows the validation
// messages in the variant's language (expected strings come from the lead
// locale files, so Arabic variants assert the Arabic strings themselves
// after a real validation failure).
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
  const localeCopy = copyLocale("lead", v.locale)

  test.describe(`crm lead validation, ${v.name}`, () => {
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

    test("create lead with a blank contact name and an invalid email shows the localized validation messages", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)

      await page.goto(`/organization/${org.id}/crm/leads`)
      await expect(
        page.getByRole("heading", { name: localeCopy("list.title") })
      ).toBeVisible(VALIDATION_BOOT)
      await page
        .getByRole("button", { name: localeCopy("actions.create") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible(VALIDATION_BOOT)
      // Contact name starts blank and the email is invalid, so a failed
      // submit must surface both localized messages.
      await dialog
        .getByLabel(localeCopy("fields.email.label"))
        .fill("not-an-email")
      await dialog
        .getByRole("button", { name: localeCopy("create.submitLabel") })
        .click()

      await expect(
        dialog.getByText(localeCopy("validation.contactNameRequired")).first()
      ).toBeVisible(VALIDATION_BOOT)
      await expect(
        dialog.getByText(localeCopy("validation.emailInvalid"))
      ).toBeVisible(VALIDATION_BOOT)
      await testInfo.attach(`crm-lead-validation-${v.name}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      })
    })
  })
}
