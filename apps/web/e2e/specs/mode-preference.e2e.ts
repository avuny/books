import type { Page, TestInfo } from "@playwright/test"

import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"
import {
  seedWorkspaceApplication,
  WORKSPACE_MODE_LABELS,
} from "../support/workspace.ts"

/**
 * The saved-mode preference journey (#622 slice 4, scope items 6-8).
 *
 * Selection is driven through the switcher UI throughout, never by seeding the preference
 * key: the key shape is the app's own business, and a spec that constructs it would pass
 * against a preference the app itself never wrote. The one storage touch is mutating the
 * value of the entry the app already wrote, which is how a mode the member chose last week
 * becomes a mode that no longer exists.
 *
 * What this proves, in order:
 *  - choosing a non-default mode, then opening the canonical workspace URL with no `?mode=`
 *    (and reloading it), restores the chosen mode rather than the server default;
 *  - an explicit deep link wins for that view but writes nothing: `?mode=pos` shows the
 *    register, and the canonical URL afterwards still restores the saved mode. Explicit
 *    entry into a mode through its workspace URL names that mode in the switcher (#624,
 *    extended by #1917 to standard modes): frame, switcher and sidebar agree on the
 *    mode the member explicitly entered. That is the one exception to the bare
 *    workspace shell reading as outside app modes (#1866) — remembered and fallback
 *    selections on the bare shell route still read outside;
 *  - a stale deep link falls back to the configured default with the fallback notice, no
 *    error state, and the saved preference untouched;
 *  - choosing POS through the UI never persists it: the previous preference survives and
 *    the canonical URL restores that, not the register;
 *  - a saved mode that no longer exists falls back with the notice, and the preference is
 *    cleared rather than overwritten with the fallback, so the next load is the plain
 *    server default with no notice;
 *  - the preference is per organization: a second organization opens on its own default,
 *    not on the first organization's saved mode.
 */
const t = copyLocale("navigation", "en")
const labels = WORKSPACE_MODE_LABELS

async function selectMode(
  page: Page,
  label: string,
  options: { explicitEntry?: boolean } = {}
) {
  const trigger = page.getByTestId("mode-switcher")
  await expect(trigger).toBeVisible({ timeout: 30_000 })
  await trigger.click()
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible({ timeout: 30_000 })
  await menu.getByRole("menuitem", { name: label }).click()
  // Choosing in the switcher is explicit entry (`?mode=<id>`), so it names the mode.
  await expectSelected(page, label, { explicitEntry: true, ...options })
}

async function expectSelected(
  page: Page,
  label: string,
  options: { explicitEntry?: boolean } = {}
) {
  // The workspace page marks its mode link current: that is the server-selected mode, not
  // the requested one. On the bare workspace URL the switcher trigger must not name it —
  // the workspace itself is a shell destination belonging to no mode, so the control
  // reads outside app modes (#1866) while staying operable for choosing a mode. The one
  // exception is explicit entry through `?mode=<id>` (#624, #1917), reached by deep
  // link, by choosing a mode in the switcher, or by the post-creation landing: that
  // names the entered mode in the switcher alongside its sidebar sections. Callers
  // state that entry explicitly rather than this helper inferring it from the label, so
  // a remembered or fallback selection would still be asserted as outside app modes.
  await expect(
    page.getByRole("link", { name: label, exact: true })
  ).toHaveAttribute("aria-current", "page", { timeout: 30_000 })
  const trigger = page.getByTestId("mode-switcher")
  if (options.explicitEntry) {
    await expect(trigger).toContainText(label, { timeout: 30_000 })
    await expect(trigger).not.toContainText(t("outsideMode"))
    await expect(trigger).toHaveAttribute(
      "aria-label",
      t("switcherAria").replace("{mode}", label)
    )
  } else {
    await expect(trigger).toContainText(t("outsideMode"), { timeout: 30_000 })
    await expect(trigger).not.toContainText(label)
    await expect(trigger).toHaveAttribute("aria-label", t("outsideModeAria"))
  }
  await expect(page.getByText("Something went wrong!")).toHaveCount(0)
}

async function preferenceEntries(page: Page): Promise<[string, string][]> {
  return page.evaluate(() =>
    Object.entries(localStorage).filter(([key]) =>
      key.startsWith("avuny:mode-pref:")
    )
  )
}

async function attach(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot(),
    contentType: "image/png",
  })
}

test.describe("app mode saved preference", () => {
  test("restores the chosen mode, never persists POS, and clears a stale preference", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    seedWorkspaceApplication(org.id, { secondMode: true, posMode: true })
    const workspace = `/organization/${org.id}/workspace`

    // First visit: no preference, so the server's configured default.
    await page.goto(workspace)
    await expectSelected(page, labels.default.en)

    // Choose the non-default mode through the UI, then open the canonical URL with no
    // `?mode=`: only the saved preference can explain the second mode still showing.
    await selectMode(page, labels.second.en)
    await page.goto(workspace)
    await expectSelected(page, labels.second.en)
    await page.reload()
    await expectSelected(page, labels.second.en)
    await attach(page, testInfo, "mode-preference-restored")

    // A deep link wins for that view and writes nothing. Explicit POS entry names POS
    // in the switcher (#624), unlike the shell selections asserted above (#1866).
    await page.goto(`${workspace}?mode=pos`)
    await expectSelected(page, labels.pos.en, { explicitEntry: true })
    await page.goto(workspace)
    await expectSelected(page, labels.second.en)

    // A stale deep link falls back to the configured default with the notice, no error,
    // and the saved preference still intact afterwards.
    await page.goto(`${workspace}?mode=retired-mode`)
    await expectSelected(page, labels.default.en)
    await expect(
      page.getByText(t("fallback").replace("{mode}", labels.default.en))
    ).toBeVisible({ timeout: 30_000 })
    await page.goto(workspace)
    await expectSelected(page, labels.second.en)

    // Choosing POS through the UI navigates to the register but persists nothing: the
    // stored preference is still the second mode, and the canonical URL restores it.
    await selectMode(page, labels.pos.en, { explicitEntry: true })
    const entries = await preferenceEntries(page)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.[1]).not.toBe("pos")
    await page.goto(workspace)
    await expectSelected(page, labels.second.en)

    // The saved mode stops existing: mutate the value the app wrote, reload the canonical
    // URL, and the fallback shows with its notice. The preference is cleared, not
    // overwritten with the fallback, so the next load is the plain default, no notice.
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("avuny:mode-pref:"))
          localStorage.setItem(key, "retired-mode")
      }
    })
    await page.goto(workspace)
    await expectSelected(page, labels.default.en)
    await expect(
      page.getByText(t("fallback").replace("{mode}", labels.default.en))
    ).toBeVisible({ timeout: 30_000 })
    await attach(page, testInfo, "mode-preference-stale-fallback")
    await expect
      .poll(() => preferenceEntries(page), { timeout: 30_000 })
      .toEqual([])
    await page.reload()
    await expectSelected(page, labels.default.en)
    await expect(
      page.getByText(t("fallback").replace("{mode}", labels.default.en))
    ).toHaveCount(0)
  })

  test("does not carry a saved mode across organizations", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const first = await createOrganization(request, account)
    seedWorkspaceApplication(first.id, { secondMode: true, posMode: true })
    await page.goto(`/organization/${first.id}/workspace`)
    await selectMode(page, labels.second.en)

    // The second organization has the same modes on offer but no saved preference, so it
    // opens on its own configured default rather than the first organization's choice.
    const second = await createOrganization(request, account)
    seedWorkspaceApplication(second.id, { secondMode: true, posMode: true })
    await page.goto(`/organization/${second.id}/workspace`)
    await expectSelected(page, labels.default.en)

    // And the first organization's preference is still its own.
    await page.goto(`/organization/${first.id}/workspace`)
    await expectSelected(page, labels.second.en)
  })
})
