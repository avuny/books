import type { APIRequestContext, Page, TestInfo } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import type { Account } from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { PRODUCT_MODULES } from "@avuny/contracts/modules"

/**
 * #1151: journals keep posting while the accounting module is off, so the screen that shows
 * them must stay reachable with the module off — read-only, one permission (read:accounting),
 * and nothing else about accounting opens up.
 *
 * The arrangement never switches accounting on: a fresh organization has it off (switching an
 * enabled module off would land it in `winding_down`, where reads stay open by design). A
 * posted journal is arranged through the real API, then the spec reads it back through the UI
 * in English and Arabic, desktop and phone width. Screenshots are attached and are the
 * evidence a person reads; the assertions catch gross breakage.
 *
 * The e2e server runs with API_MODULE_GATE=off (playwright.config.ts), so this spec proves
 * the UI half: the route guard leaves /journals unguarded while /accounting stays locked, and
 * the screen offers no way to change a journal. The server half — GET list and detail pass
 * the gate with accounting off while create, update, delete, post and reverse stay refused —
 * is proven with the gate on in journal-entries.module-off.int.test.ts.
 */
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
/** First assertion after a navigation waits for the whole app to boot. */
const BOOT = { timeout: 30_000 }

const variants = [
  { name: "en-desktop", locale: "en", viewport: desktop },
  { name: "ar-desktop", locale: "ar", viewport: desktop },
  { name: "en-mobile", locale: "en", viewport: mobile },
  { name: "ar-mobile", locale: "ar", viewport: mobile },
] as const

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

interface PostedJournal {
  entryId: string
  entryNumber: string
  debitAccountName: string
  creditAccountName: string
}

/**
 * Arrange one posted journal in an organization that never had accounting on. Two accounts
 * and the journal itself go through the real API (the e2e server runs with the module gate
 * off, so arranging data does not switch the module on; the module state is asserted off
 * at the end of the test). The dashboard fixture is deliberately not used: it switches
 * accounting on.
 */
async function arrangePostedJournal(
  request: APIRequestContext,
  account: Account
): Promise<{ orgId: string; journal: PostedJournal }> {
  const org = await createOrganization(request, account, {
    switchOnModules: false,
  })
  const headers = { authorization: `Bearer ${account.accessToken}` }
  const accounting = `${API_URL}/api/accounting/organizations/${org.id}`
  const createAccount = async (code: string, name: string, type: string) => {
    const res = await request.post(`${accounting}/accounts`, {
      headers,
      data: { code, name, type },
    })
    expect(res.ok(), await res.text()).toBe(true)
    return (await res.json()).data.id as string
  }
  // A new organization now comes out of creation with the default chart of accounts (#1552), so
  // these must not use a code the chart already owns: 1000 and 4000 are the Assets root and Sales
  // Revenue. 1900 and 4900 are free in `chart-of-accounts.ts`.
  const cashId = await createAccount("1900", "Cash", "ASSET")
  const revenueId = await createAccount("4900", "Sales Revenue", "REVENUE")
  const created = await request.post(`${accounting}/journal-entries`, {
    headers,
    data: {
      date: new Date().toISOString().slice(0, 10),
      description: "Journals with accounting off (#1151)",
      lines: [
        { accountId: cashId, debit: "42000" },
        { accountId: revenueId, credit: "42000" },
      ],
    },
  })
  expect(created.ok(), await created.text()).toBe(true)
  const entry = (await created.json()).data as {
    id: string
    entryNumber: string
  }
  const posted = await request.post(
    `${accounting}/journal-entries/${entry.id}/post`,
    { headers, data: {} }
  )
  expect(posted.ok(), await posted.text()).toBe(true)
  const detail = await request.get(
    `${accounting}/journal-entries/${entry.id}`,
    { headers }
  )
  expect(detail.ok(), await detail.text()).toBe(true)
  const lines = (await detail.json()).data.lines as {
    accountName: string
    debit: string
    credit: string
  }[]
  return {
    orgId: org.id,
    journal: {
      entryId: entry.id,
      entryNumber: entry.entryNumber,
      debitAccountName: lines.find((l) => l.debit !== "0")!.accountName,
      creditAccountName: lines.find((l) => l.credit !== "0")!.accountName,
    },
  }
}

for (const v of variants) {
  const t =
    v.locale === "ar" ? copyLocale("accounting", "ar") : copy("accounting")
  const accountingLabel = PRODUCT_MODULES.accounting.label[v.locale]

  test.describe(`journals with accounting off, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([locale]) => {
          localStorage.setItem("i18nextLng", locale!)
        },
        [v.locale]
      )
    })

    test("a posted journal is visible read-only while accounting is off", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      test.setTimeout(180_000)
      const { orgId, journal } = await arrangePostedJournal(request, account)

      await page.goto(`/organization/${orgId}/journals`)

      // The screen renders instead of the locked panel, in the reader's language.
      await expect(
        page.getByRole("heading", { level: 1, name: t("journals.title") })
      ).toBeVisible(BOOT)
      await expect(page.getByTestId("module-locked-state")).toHaveCount(0)
      await expect(page.getByText(t("journals.readOnlyNote"))).toBeVisible()
      if (v.locale === "ar") {
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
      }

      // The posted journal is listed with its status. The table and the mobile
      // card both mount the row (CSS picks one), so assertions take the visible one.
      const entryCell = page
        .getByText(journal.entryNumber)
        .filter({ visible: true })
      await expect(entryCell).toBeVisible()
      await expect(
        page
          .locator('[data-slot="badge"]', {
            hasText: t("labels.journalStatuses.POSTED"),
          })
          .filter({ visible: true })
      ).toBeVisible()
      if (v.locale === "en") {
        await expect(
          page.getByText("$420.00").filter({ visible: true })
        ).toBeVisible()
      }

      // Accounting itself stays out of the sidebar while it is off (desktop chrome):
      // no sidebar link points at an accounting screen, and none is named for it.
      if (v.viewport === desktop) {
        await expect(
          page.locator(`a[href*="/organization/${orgId}/accounting"]`)
        ).toHaveCount(0)
        await expect(
          page.getByRole("link", { name: accountingLabel })
        ).toHaveCount(0)
      }

      // Read-only, structurally: the row menu offers View and nothing else.
      await page
        .getByRole("button", {
          name: t("journals.table.actionsFor").replace(
            "{name}",
            journal.entryNumber
          ),
        })
        .filter({ visible: true })
        .click()
      const menuItems = page.getByRole("menuitem")
      await expect(menuItems).toHaveCount(1)
      await expect(menuItems.first()).toHaveText(t("journals.actions.view"))
      await page.keyboard.press("Escape")

      await attach(page, testInfo, `journals-list-${v.name}`)

      // The detail names the line accounts and offers no way to change the journal.
      await entryCell.click()
      await expect(
        page.getByRole("heading", { level: 1, name: journal.entryNumber })
      ).toBeVisible(BOOT)
      await expect(page.getByText(journal.debitAccountName)).toBeVisible()
      await expect(page.getByText(journal.creditAccountName)).toBeVisible()
      await expect(page.getByText(t("journals.readOnlyNote"))).toBeVisible()
      await expect(
        page.getByRole("button", { name: t("journals.details.back") })
      ).toBeVisible()
      await attach(page, testInfo, `journals-detail-${v.name}`)

      // The module really is off while all of the above rendered: the screen's
      // reachability comes from the #1151 exemption, not from accounting being on.
      // (Accounting's own screens do not exist on dev yet, so there is no accounting
      // deep link to lock here; the server-side refusal of every other accounting
      // route with the module off is proven in the module-off integration suite.)
      const modules = await request.get(
        `${API_URL}/api/organizationModule/organizations/${orgId}/modules`,
        { headers: { authorization: `Bearer ${account.accessToken}` } }
      )
      expect(modules.ok(), await modules.text()).toBe(true)
      const rows = (await modules.json()).data.modules as {
        key: string
        state: string
      }[]
      expect(rows.find((m) => m.key === "accounting")?.state).toBe("off")
    })
  })
}
