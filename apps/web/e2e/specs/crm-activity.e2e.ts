import { expect, test } from "../fixtures.ts"
import {
  completeActivity,
  createActivity,
  createLead,
  createOrganization,
  listActivities,
  uniqueId,
} from "../support/api.ts"
import { copy } from "../support/copy.ts"

const t = copy("activity")

// BLOCKED on CRM entitlement: no system plan includes `module.crm` and no
// endpoint enables a module per-org, so every `createActivity` arrange below
// answers 403 CRM_MODULE_DISABLED. The module-disabled journey runs as a
// normal test; the rest are `test.fixme` with this reason. Remove the
// `.fixme` once CRM is entitled (a fixme test that passes fails the suite,
// which is the tripwire that the flag must come off).

test.describe("crm activities (real browser, real API, real database)", () => {
  test("with CRM disabled the follow-ups view is empty and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)

    await page.goto(`/organization/${org.id}/crm/follow-ups`)
    await expect(
      page.getByRole("heading", { name: t("followUps.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the queue renders empty; the
    // sidebar (server-driven) must not offer Follow-ups while CRM is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("followUps.title"), exact: true })
    ).toHaveCount(0)
    await expect(page.getByText(t("empty.title")).first()).toBeVisible()

    // The create dialog opens, but the form cannot be submitted without a
    // parent — and no parent can exist while CRM is locked. The server
    // rejection is verified through the API instead.
    await page
      .getByRole("button", { name: t("actions.create") })
      .click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByLabel(t("fields.title.label"))).toBeVisible()

    // Create is attempted as the owner; the server rejects it.
    await expect(
      createActivity(request, account, org.id, {
        leadId: "11111111-1111-4111-8111-111111111111",
        type: "TASK",
        title: `E2E Task ${uniqueId()}`,
        dueAt: "2999-01-01T10:00:00.000Z",
        assigneeId: account.id,
      })
    ).rejects.toThrow("CRM_MODULE_DISABLED")

    // Nothing was created.
    await expect
      .poll(async () => (await listActivities(request, account, org.id)).total)
      .toBe(0)
  })

  test.fixme(
    "follow-up journey: task on a lead shows in the queue, completes in place",
    async ({ signedInPage: page, account, request }) => {
      const org = await createOrganization(request, account)
      const lead = await createLead(request, account, org.id, {
        ownerId: account.id,
        contactName: `E2E Lead ${uniqueId()}`,
      })
      const title = `E2E Task ${uniqueId()}`
      const task = await createActivity(request, account, org.id, {
        leadId: lead.id,
        type: "TASK",
        title,
        dueAt: "2999-01-01T10:00:00.000Z",
        assigneeId: account.id,
      })

      await page.goto(`/organization/${org.id}/crm/follow-ups`)
      await expect(page.getByText(title)).toBeVisible()
      await expect(
        page.getByRole("heading", { name: t("followUps.groups.later") })
      ).toBeVisible()

      // Completing happens in place: the queue stays on screen.
      await page
        .getByRole("button", { name: t("actions.complete") })
        .first()
        .click()
      const dialog = page.getByRole("dialog")
      await dialog
        .getByRole("button", { name: t("complete.submitLabel") })
        .click()
      await expect(page.getByText(title)).toHaveCount(0)

      // Side effect verified through the API, not the UI.
      await expect
        .poll(async () =>
          (await listActivities(request, account, org.id)).items.find(
            (item) => item.id === task.id
          )?.status
        )
        .toBe("COMPLETED")
    }
  )

  test.fixme(
    "activity timeline on the lead detail shows the note",
    async ({ signedInPage: page, account, request }) => {
      const org = await createOrganization(request, account)
      const contactName = `E2E Lead ${uniqueId()}`
      const lead = await createLead(request, account, org.id, {
        ownerId: account.id,
        contactName,
      })
      const title = `E2E Note ${uniqueId()}`
      await createActivity(request, account, org.id, {
        leadId: lead.id,
        type: "NOTE",
        title,
        body: "Called, left a voicemail.",
        assigneeId: account.id,
      })

      await page.goto(`/organization/${org.id}/crm/leads/${lead.id}`)
      await expect(
        page.getByRole("heading", { name: t("timeline.title") })
      ).toBeVisible()
      await expect(page.getByText(title)).toBeVisible()

      // Completing a TASK through the API never moves the parent lead.
      const task = await createActivity(request, account, org.id, {
        leadId: lead.id,
        type: "TASK",
        title: `E2E Task ${uniqueId()}`,
        dueAt: "2999-01-01T10:00:00.000Z",
        assigneeId: account.id,
      })
      await completeActivity(request, account, org.id, task.id, {
        outcome: "Done",
      })
      await page.reload()
      await expect(page.getByText(title)).toBeVisible()
    }
  )
})
