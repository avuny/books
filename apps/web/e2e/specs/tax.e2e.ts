import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures.ts"
import {
  createActiveTestTaxCode,
  createDraftTestTaxCode,
  createOrganization,
  createSignedOffActiveTestTaxCode,
  getTaxCode,
  listTaxNamed,
} from "../support/api.ts"
import { copyLocale } from "../support/copy.ts"

/**
 * Layout evidence for the tax settings screens (T4, issue #581): English and Arabic (RTL),
 * light and dark, desktop and phone width, for codes, the rates panel, groups, classes, rules,
 * party profiles, policy and the calculation preview. Each case attaches screenshots to the
 * report and fails if the page scrolls sideways or has an axe violation. Screenshots are the
 * evidence a person reads; these assertions only catch gross breakage.
 * Arrange uses TEST fixtures only (TEST-VAT at 1000 bps), never statutory figures.
 */
const desktop = { width: 1280, height: 720 }
const mobile = { width: 390, height: 844 }
const variants = [
  { name: "en-light", locale: "en", theme: "light", viewport: desktop },
  { name: "en-dark", locale: "en", theme: "dark", viewport: desktop },
  { name: "ar-light", locale: "ar", theme: "light", viewport: desktop },
  { name: "ar-dark", locale: "ar", theme: "dark", viewport: desktop },
  { name: "en-light-mobile", locale: "en", theme: "light", viewport: mobile },
  { name: "en-dark-mobile", locale: "en", theme: "dark", viewport: mobile },
  { name: "ar-light-mobile", locale: "ar", theme: "light", viewport: mobile },
  { name: "ar-dark-mobile", locale: "ar", theme: "dark", viewport: mobile },
] as const

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  )
  expect(overflow, "page does not scroll sideways").toBeLessThanOrEqual(1)
  const axe = await new AxeBuilder({ page })
    .include('[data-testid="tax-page"]')
    .withTags(["wcag2a", "wcag2aa"])
    .analyze()
  expect(
    axe.violations.map((v) => ({ id: v.id, first: v.nodes[0]?.target }))
  ).toEqual([])
}

async function attach(
  page: Page,
  testInfo: import("@playwright/test").TestInfo,
  name: string
) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true, animations: "disabled" }),
    contentType: "image/png",
  })
}

for (const v of variants) {
  const isMobile = v.name.endsWith("mobile")

  test.describe(`tax settings, ${v.name}`, () => {
    test.use({ viewport: v.viewport })

    test.beforeEach(async ({ signedInPage: page }) => {
      await page.addInitScript(
        ([locale, theme]) => {
          localStorage.setItem("i18nextLng", locale!)
          localStorage.setItem("theme", theme!)
        },
        [v.locale, v.theme]
      )
    })

    test("codes list, form and rates panel", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      await page.goto(`/organization/${org.id}/tax`)
      const screen = page.getByTestId("tax-page")
      await expect(screen).toBeVisible()
      await expect(page.getByTestId("tax-code-TEST-VAT")).toBeVisible()
      // #2075: the row name reads in the reader's locale (map, then legacy).
      await expect(page.getByTestId("tax-code-TEST-VAT")).toContainText(
        v.locale === "ar" ? "اختبار TEST-VAT" : "TEST TEST-VAT"
      )
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-codes-${v.name}`)

      if (!isMobile) {
        await page.getByRole("button", { name: t("codes.new") }).click()
        const form = page.getByTestId("tax-code-form")
        await expect(form).toBeVisible()
        await expectNoSidewaysScroll(page)
        await attach(page, testInfo, `tax-code-form-${v.name}`)
        await page.getByRole("button", { name: t("common.cancel") }).click()
      }

      await page.getByRole("button", { name: t("codes.rates") }).click()
      const rates = page.getByTestId("rates-TEST-VAT")
      await expect(rates).toBeVisible()
      await expect(rates).toContainText("10.00%")
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-rates-${v.name}`)
    })

    /**
     * #1743: a rate on a signed-off ACTIVE code revokes the sign-off and drops the code back to
     * DRAFT. The revocation is the rule and it stays; what this checks is that a person is told
     * before it happens and afterwards, and that nothing is written while the question is open.
     * The state is read back through the API, because the badge on the list is a render and the
     * stored row is the fact.
     */
    test("a rate on a signed-off active code warns before it revokes the sign-off", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      const code = await createSignedOffActiveTestTaxCode(
        request,
        account,
        org.id,
        "TEST-VAT",
        1000
      )
      expect(
        code.status,
        "the arranged code starts ACTIVE and signed off"
      ).toBe("ACTIVE")

      await page.goto(`/organization/${org.id}/tax`)
      await expect(page.getByTestId("tax-page")).toBeVisible()
      await page.getByRole("button", { name: t("codes.rates") }).click()
      const rates = page.getByTestId("rates-TEST-VAT")
      await expect(rates).toBeVisible()

      // The rule is on the panel before anybody presses anything.
      await expect(page.getByTestId("rate-signoff-rule-TEST-VAT")).toHaveText(
        t("codes.rateSignoffRuleDraft")
      )
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-rates-signoff-rule-${v.name}`)

      await rates.getByRole("button", { name: t("codes.addRate") }).click()
      await rates.getByLabel(t("codes.ratePercent")).fill("12")
      await rates.getByLabel(t("codes.effectiveFrom")).fill("2026-07-01")

      // An entry that could never be saved is refused before the question is asked: a warning
      // shown for a save that was never going to happen is a warning people learn to dismiss.
      await rates.getByLabel(t("codes.ratePercent")).fill("200")
      await rates.getByRole("button", { name: t("common.save") }).click()
      // The message names the ceiling that was hit, not a constraint the value did not break (#1768).
      await expect(page.getByText(t("codes.rateAboveCeiling"))).toBeVisible()
      await expect(
        page.getByTestId("rate-signoff-confirm-TEST-VAT"),
        "an invalid rate never reaches the revoke question"
      ).toHaveCount(0)
      await attach(page, testInfo, `tax-rate-invalid-${v.name}`)
      await rates.getByLabel(t("codes.ratePercent")).fill("12")

      await rates.getByRole("button", { name: t("common.save") }).click()

      // The first press asks and writes nothing.
      const confirm = page.getByTestId("rate-signoff-confirm-TEST-VAT")
      await expect(confirm).toBeVisible()
      await expect(confirm).toContainText(
        t("codes.rateRevokeConfirmDraft").replace("{code}", "TEST-VAT")
      )
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-rate-signoff-warning-${v.name}`)
      expect(
        (await getTaxCode(request, account, org.id, code.id)).status,
        "the code is untouched while the warning is open"
      ).toBe("ACTIVE")

      await rates
        .getByRole("button", { name: t("codes.saveRateAndRevoke") })
        .click()
      await expect(
        page.getByTestId("rate-signoff-revoked-TEST-VAT")
      ).toBeVisible()
      await expect(rates).toContainText("12.00%")

      const after = await getTaxCode(request, account, org.id, code.id)
      expect(after.status, "the statutory code drops back to DRAFT").toBe(
        "DRAFT"
      )
      expect(after.signedOffAt, "the sign-off is cleared").toBeNull()
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-rate-signoff-revoked-${v.name}`)
    })

    /**
     * #2254: rate entry is in percent, and a mistaken rate on a DRAFT code can
     * be corrected the same day. The arranged code carries 14 bps (0.14%) —
     * what typing "14" used to save — and the correction deletes that row and
     * re-enters 14 as a percent on the same effective date.
     */
    test("a mistaken draft rate is deleted and re-entered as a percent", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      const code = await createDraftTestTaxCode(
        request,
        account,
        org.id,
        "TEST-VAT",
        14
      )
      expect(code.status, "the arranged code is a draft").toBe("DRAFT")

      await page.goto(`/organization/${org.id}/tax`)
      await expect(page.getByTestId("tax-page")).toBeVisible()
      await page.getByRole("button", { name: t("codes.rates") }).click()
      const rates = page.getByTestId("rates-TEST-VAT")
      await expect(rates).toContainText("0.14%")
      await attach(page, testInfo, `tax-rate-mistaken-${v.name}`)

      await rates
        .getByRole("button", {
          name: t("codes.deleteRate").replace("{rate}", "0.14%"),
        })
        .click()
      await expect(rates).not.toContainText("0.14%")

      await rates.getByRole("button", { name: t("codes.addRate") }).click()
      await rates.getByLabel(t("codes.ratePercent")).fill("14")
      await rates.getByLabel(t("codes.effectiveFrom")).fill("2026-01-01")
      await rates.getByRole("button", { name: t("common.save") }).click()
      await expect(rates).toContainText("14.00%")
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-rate-corrected-${v.name}`)
    })

    test("groups, classes, rules, party profiles and policy tabs", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const org = await createOrganization(request, account)
      await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      await page.goto(`/organization/${org.id}/tax`)
      await expect(page.getByTestId("tax-page")).toBeVisible()

      for (const tab of [
        "groups",
        "classes",
        "rules",
        "profiles",
        "policy",
      ] as const) {
        await page.getByTestId(`tax-tab-${tab}`).click()
        const panel = page.getByTestId(`tax-${tab}-tab`)
        await expect(panel).toBeVisible()
        await expectNoSidewaysScroll(page)
        await attach(page, testInfo, `tax-${tab}-${v.name}`)
      }
    })

    test("calculation preview", async ({
      signedInPage: page,
      account,
      request,
    }, testInfo) => {
      const t = copyLocale("tax", v.locale)
      const org = await createOrganization(request, account)
      await createActiveTestTaxCode(request, account, org.id, "TEST-VAT", 1000)
      await page.goto(`/organization/${org.id}/tax`)
      await page.getByTestId("tax-tab-calculate").click()
      await page.locator('input[type="date"]').fill("2026-06-01")
      await page.getByLabel(t("calculate.amount")).fill("10000")
      await page
        .getByLabel(t("calculate.taxCode"))
        .selectOption({ label: "TEST-VAT" })
      await page.getByTestId("tax-calculate-run").click()
      const result = page.getByTestId("tax-calculate-result")
      await expect(result).toBeVisible()
      await expect(result).toContainText("1000")
      await expectNoSidewaysScroll(page)
      await attach(page, testInfo, `tax-calculate-${v.name}`)
    })
  })
}


test.describe("tax name_translations write journey (#2075)", () => {
  test.use({ viewport: desktop })

  test.beforeEach(async ({ signedInPage: page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("i18nextLng", "en")
      localStorage.setItem("theme", "light")
    })
  })

  test("code, group and class forms write the translations map", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const t = copyLocale("tax", "en")
    const org = await createOrganization(request, account)
    await page.goto(`/organization/${org.id}/tax`)
    await expect(page.getByTestId("tax-page")).toBeVisible()

    // Code through the codes tab form.
    await page.getByRole("button", { name: t("codes.new") }).click()
    await page.getByLabel(t("common.code")).fill("TEST-NT")
    await page.getByLabel(t("common.nameEn")).fill("Name test")
    await page.getByLabel(t("common.nameAr")).fill("اختبار الاسم")
    await page.getByRole("button", { name: t("common.save") }).click()
    await expect(page.getByTestId("tax-code-TEST-NT")).toContainText("Name test")

    // Group through the groups tab form, with the new code as member.
    await page.getByTestId("tax-tab-groups").click()
    await page.getByRole("button", { name: t("groups.new") }).click()
    await page.getByLabel(t("common.code")).fill("TEST-NT-G")
    await page.getByLabel(t("common.nameEn")).fill("Group name test")
    await page.getByLabel(t("common.nameAr")).fill("اختبار المجموعة")
    await page.getByRole("checkbox").first().check()
    await page.getByRole("button", { name: t("common.save") }).click()
    await expect(page.getByTestId("tax-group-TEST-NT-G")).toContainText(
      "Group name test"
    )

    // Class through the classes tab form.
    await page.getByTestId("tax-tab-classes").click()
    await page.getByRole("button", { name: t("classes.new") }).click()
    await page.getByLabel(t("common.code")).fill("TEST-NT-C")
    await page.getByLabel(t("common.nameEn")).fill("Class name test")
    await page.getByLabel(t("common.nameAr")).fill("اختبار الفئة")
    await page.getByRole("button", { name: t("common.save") }).click()
    await expect(page.getByTestId("tax-class-TEST-NT-C")).toContainText(
      "Class name test"
    )

    // The stored rows carry the map the forms wrote, legacy column agreeing.
    const codes = await listTaxNamed(request, account, org.id, "codes")
    expect(codes.find((c) => c.code === "TEST-NT")).toMatchObject({
      nameAr: "اختبار الاسم",
      nameTranslations: { ar: "اختبار الاسم" },
    })
    const groups = await listTaxNamed(request, account, org.id, "groups")
    expect(groups.find((g) => g.code === "TEST-NT-G")).toMatchObject({
      nameAr: "اختبار المجموعة",
      nameTranslations: { ar: "اختبار المجموعة" },
    })
    const classes = await listTaxNamed(request, account, org.id, "classes")
    expect(classes.find((c) => c.code === "TEST-NT-C")).toMatchObject({
      nameAr: "اختبار الفئة",
      nameTranslations: { ar: "اختبار الفئة" },
    })
  })
})
