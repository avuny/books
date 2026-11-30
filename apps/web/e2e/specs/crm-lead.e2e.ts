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
  uniqueId,
} from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("lead")

// BLOCKED on CRM entitlement: no system plan includes `module.crm` and no
// endpoint enables a module per-org, so every `createLead` arrange below
// answers 403 CRM_MODULE_DISABLED. The module-disabled journey runs as a
// normal test; the rest are `test.fixme` with this reason. Remove the
// `.fixme` once CRM is entitled (a fixme test that passes fails the suite,
// which is the tripwire that the flag must come off).

test.describe("crm leads (real browser, real API, real database)", () => {
  test("with CRM disabled the sidebar has no Leads entry, the list is empty, and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)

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
    await page
      .getByRole("button", { name: t("actions.create") })
      .click()
    const dialog = page.getByRole("dialog")
    await dialog
      .getByLabel(t("fields.contactName.label"))
      .fill(`E2E Lead ${uniqueId()}`)
    await dialog
      .getByRole("button", { name: t("create.submitLabel") })
      .click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.CRM_MODULE_DISABLED")
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listLeads(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme(
    "lead journey: list → details → back",
    async ({ signedInPage: page, account, request }) => {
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

      await expect(
        page.getByRole("heading", { name: contactName })
      ).toBeVisible()
      await expect(page.getByText(email)).toBeVisible()

      await page
        .getByRole("button", { name: t("details.back") })
        .click()
      await expect(
        page.getByRole("heading", { name: t("list.title") })
      ).toBeVisible()
      await expect(page.getByText(contactName)).toBeVisible()

      // Side effect verified through the API, not the UI.
      await expect
        .poll(async () =>
          (await listLeads(request, account, org.id)).items.map(
            (item) => item.id
          )
        )
        .toContain(lead.id)
    }
  )

  test.fixme(
    "convert flow: qualify → convert → lands on the new customer",
    async ({ signedInPage: page, account, request }) => {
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
      await expect(
        page.getByRole("heading", { name: companyName })
      ).toBeVisible()
      await page
        .getByRole("button", { name: t("actions.convert") })
        .click()

      const dialog = page.getByRole("dialog")
      await expect(
        dialog.getByText(t("convert.preview.title"))
      ).toBeVisible()
      await expect(dialog.getByText(companyName)).toBeVisible()
      await dialog
        .getByRole("button", { name: t("convert.submitLabel") })
        .click()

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
    }
  )

  test.fixme(
    "convert with Sales disabled shows the degraded notice",
    async ({ signedInPage: page, account, request }) => {
      // A fresh org has Sales disabled as well as CRM locked; once CRM is
      // entitled this dialog must show the notice instead of invoicing copy.
      const org = await createOrganization(request, account)
      const lead = await createLead(request, account, org.id, {
        ownerId: account.id,
        contactName: `E2E Lead ${uniqueId()}`,
      })
      await qualifyLead(request, account, org.id, lead.id)

      await page.goto(`/organization/${org.id}/crm/leads/${lead.id}`)
      await page
        .getByRole("button", { name: t("actions.convert") })
        .click()
      await expect(
        page
          .getByRole("dialog")
          .getByText(t("convert.salesDisabledNotice"))
      ).toBeVisible()
    }
  )

  test.fixme(
    "a viewer sees the lead list but no create button",
    async ({ signedInPage: page, account, request }) => {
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
      await expect(
        memberPage.getByText(lead.contactName)
      ).toBeVisible()
    }
  )
})
