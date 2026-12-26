import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import {
  seedWorkspaceApplication,
  WORKSPACE_MODE_LABELS,
} from "../support/workspace.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * The App Mode switcher opens without taking the shell down (#1711).
 *
 * The control sits in the header of every tenant screen. Its menu rendered a Base UI `Menu.Label` outside a
 * `Menu.Group`, so the first click threw "MenuGroupContext is missing", the error boundary replaced the page and
 * the shell was gone until reload. Nothing in CI could see it: the page renders, the button renders, and only
 * opening the menu reaches the bad tree.
 *
 * What this proves, and why each part matters:
 *  - the menu opens at all, which is the crash;
 *  - it carries the label and every option, so the fix did not quietly drop the grouping the label was for;
 *  - the shell is still there afterwards, which is the difference between a fixed menu and a menu that merely
 *    moved the failure;
 *  - no error overlay text appears at any point, so a regression fails here rather than in someone's session.
 */
const t = copyLocale("navigation", "en")

test.describe("app mode switcher", () => {
  test("opens the menu without replacing the shell", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    // The switcher renders only when the organization has a published application to offer modes from.
    seedWorkspaceApplication(org.id)
    await page.goto(`/organization/${org.id}/workspace`)

    const trigger = page.getByTestId("mode-switcher")
    await expect(trigger).toBeVisible({ timeout: 30_000 })

    // The crash state, if it comes back: the shell's error boundary swaps the page for this overlay.
    const errorOverlay = page.getByText("Something went wrong!")

    await trigger.click()
    const menu = page.getByRole("menu")
    await expect(menu).toBeVisible({ timeout: 30_000 })
    await expect(errorOverlay).toHaveCount(0)

    // The label the group exists for, and an option under it.
    await expect(menu).toContainText(t("switcherLabel"))
    const options = menu.getByRole("menuitem")
    await expect(options.first()).toBeVisible({ timeout: 30_000 })

    // The label names the group, which is what Base UI was refusing before the fix.
    await expect(menu.getByRole("group")).toHaveCount(1)

    // Escape closes it and the shell is intact - the header control, the page heading, no overlay.
    await page.keyboard.press("Escape")
    await expect(menu).toHaveCount(0, { timeout: 30_000 })
    await expect(errorOverlay).toHaveCount(0)
    await expect(trigger).toBeVisible()
    await expect(page.getByRole("heading").first()).toBeVisible()
  })

  test("post-creation landing enters the server-selected default mode (#1917)", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    // API-created organization, landed the way the UI creation success lands:
    // naming no mode, the workspace routes into the server default.
    const org = await createOrganization(request, account)
    seedWorkspaceApplication(org.id)
    await page.goto(`/organization/${org.id}/workspace?landing=default`)

    // The landing replaces itself with the explicit default-mode entry.
    await expect(page).toHaveURL(/\/workspace\?mode=[^&]+$/, {
      timeout: 30_000,
    })
    const trigger = page.getByTestId("mode-switcher")
    await expect(trigger).toBeVisible({ timeout: 30_000 })
    await expect(trigger).toContainText(WORKSPACE_MODE_LABELS.default.en)
    await expect(trigger).not.toContainText(t("outsideMode"))
    // The default mode's sections are present with no by-hand switch: its
    // destinations render on the workspace and in the sidebar.
    await expect(
      page.getByRole("link", {
        name: WORKSPACE_MODE_LABELS.default.en,
        exact: true,
      })
    ).toHaveAttribute("aria-current", "page", { timeout: 30_000 })
    await expect(page.getByText("Something went wrong!")).toHaveCount(0)
  })
})

/**
 * Keyboard + accessibility-tree evidence for the mode surfaces (#2018,
 * SPEC §15 item 15). What this pins, in en and ar: the switcher is
 * reachable by Tab alone with its accessible name intact, Enter/Space
 * open the menu, arrow keys move between menuitems, Enter selects the
 * second mode (URL `?mode=`, exactly one `aria-current="page"`), Escape
 * closes the menu and returns focus to the trigger, the modes landmark
 * carries its name, and axe (wcag2a/aa) reports no violations on the
 * workspace page or with the switcher menu open.
 *
 * Bound, stated plainly: this is automated keyboard/focus/roles/names/
 * states + axe evidence. It is NOT screen-reader verification — no
 * NVDA/VoiceOver/TalkBack announcement, browse-mode reading, or
 * live-region speech is exercised here; a manual screen-reader pass
 * remains owed before the release gate.
 */
async function expectAxeClean(page: Page, where: string) {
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
    `axe violations ${where}`
  ).toEqual([])
}

/** Tab from wherever focus is until the switcher trigger holds it. */
async function tabToTrigger(page: Page) {
  const trigger = page.getByTestId("mode-switcher")
  for (let i = 0; i < 80; i++) {
    const focused = await page.evaluate(
      () =>
        document.activeElement?.getAttribute("data-testid") === "mode-switcher"
    )
    if (focused) return trigger
    await page.keyboard.press("Tab")
  }
  await expect(trigger).toBeFocused()
  return trigger
}

for (const locale of ["en", "ar"] as const) {
  test(`keyboard-only mode switcher journey and axe, ${locale} (#2018)`, async ({
    signedInPage: page,
    account,
    request,
  }) => {
    test.setTimeout(150_000)
    const lt = copyLocale("navigation", locale)
    const defaultLabel = WORKSPACE_MODE_LABELS.default[locale]
    const secondLabel = WORKSPACE_MODE_LABELS.second[locale]

    const org = await createOrganization(request, account)
    seedWorkspaceApplication(org.id, { secondMode: true })
    await page.addInitScript(
      (l) => localStorage.setItem("i18nextLng", l!),
      locale
    )
    await page.goto(`/organization/${org.id}/workspace`)

    const trigger = page.getByTestId("mode-switcher")
    await expect(trigger).toBeVisible({ timeout: 30_000 })
    expect(await page.evaluate(() => document.documentElement.dir)).toBe(
      locale === "ar" ? "rtl" : "ltr"
    )

    // The modes landmark is named, lists both modes, and exactly one
    // link inside it is marked current: the default mode. (Scoped to
    // the landmark: the shell sidebar marks its own current page too,
    // so a page-wide count is 2 — ready-tier run 51054255047.)
    const modesNav = page.getByRole("navigation", {
      name: lt("modes"),
      exact: true,
    })
    await expect(modesNav).toHaveCount(1)
    await expect(modesNav.getByRole("link")).toHaveCount(2)
    await expect(modesNav.locator('[aria-current="page"]')).toHaveCount(1)
    await expect(
      modesNav.getByRole("link", { name: defaultLabel, exact: true })
    ).toHaveAttribute("aria-current", "page")

    await expectAxeClean(page, `on the ${locale} mode workspace page`)

    // Keyboard only from here: Tab reaches the trigger, which names
    // itself and reports the menu closed. On the bare workspace URL the
    // shell reads as outside app modes (#1866), and the accessible name
    // says so.
    await page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur()
    )
    await tabToTrigger(page)
    await expect(trigger).toBeFocused()
    await expect(trigger).toHaveAccessibleName(lt("outsideModeAria"))
    await expect(trigger).toHaveAttribute("aria-expanded", "false")

    // Enter opens the menu onto the first (default) item; arrows move
    // between the two menuitems and back.
    await page.keyboard.press("Enter")
    const menu = page.getByRole("menu")
    await expect(menu).toBeVisible({ timeout: 30_000 })
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(menu.getByRole("group")).toHaveCount(1)
    const defaultItem = menu.getByRole("menuitem", {
      name: defaultLabel,
      exact: true,
    })
    const secondItem = menu.getByRole("menuitem", {
      name: secondLabel,
      exact: true,
    })
    await expect(defaultItem).toBeFocused()
    await expectAxeClean(page, `with the ${locale} switcher menu open`)
    await page.keyboard.press("ArrowDown")
    await expect(secondItem).toBeFocused()
    await page.keyboard.press("ArrowUp")
    await expect(defaultItem).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(secondItem).toBeFocused()

    // Enter selects the second mode: explicit entry in the URL, the
    // menu closes, exactly one current marker inside the modes
    // landmark (now the second mode), and the trigger names it.
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/workspace\?mode=[^&]+$/, {
      timeout: 30_000,
    })
    await expect(menu).toHaveCount(0, { timeout: 30_000 })
    await expect(modesNav.locator('[aria-current="page"]')).toHaveCount(1, {
      timeout: 30_000,
    })
    await expect(
      modesNav.getByRole("link", { name: secondLabel, exact: true })
    ).toHaveAttribute("aria-current", "page")
    await expect(trigger).toHaveAccessibleName(
      lt("switcherAria").replace("{mode}", secondLabel),
      { timeout: 30_000 }
    )
    await expect(page.getByText("Something went wrong!")).toHaveCount(0)

    // Reopen by keyboard (Space this time), then Escape closes the
    // menu and focus returns to the trigger.
    await tabToTrigger(page)
    await expect(trigger).toBeFocused()
    await page.keyboard.press("Space")
    await expect(menu).toBeVisible({ timeout: 30_000 })
    await page.keyboard.press("Escape")
    await expect(menu).toHaveCount(0, { timeout: 30_000 })
    await expect(trigger).toBeFocused()
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
  })
}
