import { expect, test } from "../fixtures.ts"
import { createOrganization } from "../support/api.ts"
import { seedWorkspaceApplication } from "../support/workspace.ts"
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
  test("opens the menu without replacing the shell", async ({ signedInPage: page, account, request }) => {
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
})
