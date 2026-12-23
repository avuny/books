import { expect, test } from "../fixtures.ts"
import type { Page, TestInfo } from "@playwright/test"
import {
  createApplicant,
  createJobOpening,
  createOrganization,
  createPosition,
  hireApplication,
  listApplicants,
  listApplications,
  listJobOpenings,
  moveApplication,
  openJobOpening,
  switchModuleOff,
  uniqueId,
} from "../support/api.ts"
import { copy, copyLocale } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"
import { enableHrModulesForE2E } from "../support/hr-modules.ts"

const t = copy("recruitment")
const tAr = copyLocale("recruitment", "ar")

/** Attach a full-page screenshot to the test report (CI artifacts). */
async function snap(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png",
  })
}

// HR 08 Recruitment (#472): real browser, real API, real database.
// The org is enabled for hr_core + hr_recruitment through the e2e-only
// DB helper (no HTTP endpoint, no plan change). The journey covers the
// pipeline end to end: opening → applicant → application → move → hire,
// plus the duplicate-contact warning and the consent-required refusal.
//
// Screenshots: the journey attaches the openings list, the pipeline board
// and the applicants list in en and ar (snap helper, leave precedent — the
// Playwright config only screenshots on failure); Bot-001 inspects the
// set on the PR before merge (screenshot rule).
test.describe("hr recruitment (real browser, real API, real database)", () => {
  test("recruitment journey: opening → applicant → application → move → hire", async ({
    signedInPage: page,
    account,
    request,
  }, testInfo) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const position = await createPosition(request, account, org.id, {
      code: `E2E-${uniqueId().slice(0, 8).toUpperCase()}`,
      titleEn: `E2E Engineer ${uniqueId()}`,
      titleAr: `مهندس اختبار ${uniqueId()}`,
    })
    const opening = await createJobOpening(request, account, org.id, {
      positionId: position.id,
      headcount: 2,
    })
    await openJobOpening(request, account, org.id, opening.id)

    const applicantName = `E2E Applicant ${uniqueId()}`
    const { applicant } = await createApplicant(request, account, org.id, {
      fullName: applicantName,
      email: `e2e-${uniqueId()}@example.com`,
    })

    // Openings list shows the opening with its position title.
    await page.goto(`/organization/${org.id}/hr/recruitment`)
    await expect(
      page.getByRole("heading", { name: t("list.jobOpenings.title") })
    ).toBeVisible()
    await expect(page.getByText(position.titleEn)).toBeVisible()

    // Add the application through the opening's own entry point (#1434):
    // pick the applicant, capture consent, submit.
    await page.goto(`/organization/${org.id}/hr/recruitment/${opening.id}`)
    await page
      .getByRole("button", { name: t("actions.addApplication") })
      .click()
    const addDialog = page.getByRole("dialog")
    await addDialog
      .getByRole("combobox", { name: t("fields.applicant.label") })
      .click()
    await page.getByRole("option", { name: applicantName }).click()
    await addDialog
      .getByRole("checkbox", { name: t("fields.consentGiven.label") })
      .check()
    await addDialog
      .getByRole("button", { name: t("application.create.submitLabel") })
      .click()
    await expect(addDialog).toBeHidden()

    const application = (
      await listApplications(request, account, org.id, opening.id)
    ).items.find((item) => item.applicantId === applicant.id)
    expect(application).toBeTruthy()
    if (!application) throw new Error("application was not created via the UI")

    // Pipeline board shows the application in APPLIED. The stage label
    // also renders as a filter tab above the board, so scope the
    // assertion to the application's own row.
    await expect(page.getByText(applicantName)).toBeVisible()
    await expect(
      page
        .locator("li", { hasText: applicantName })
        .getByText(t("labels.applicationStages.APPLIED"))
    ).toBeVisible()

    // Move through the pipeline via the API, then the board reflects it.
    await moveApplication(request, account, org.id, application.id, {
      stage: "SCREENING",
    })
    await moveApplication(request, account, org.id, application.id, {
      stage: "INTERVIEW",
    })
    await moveApplication(request, account, org.id, application.id, {
      stage: "OFFER",
    })
    await page.reload()
    await expect(
      page
        .locator("li", { hasText: applicantName })
        .getByText(t("labels.applicationStages.OFFER"))
    ).toBeVisible()

    // Hire creates the DRAFT employee exactly once (AC3).
    const hired = await hireApplication(
      request,
      account,
      org.id,
      application.id,
      {
        firstNameEn: "E2E",
        lastNameEn: "Hired",
        firstNameAr: "اختبار",
        lastNameAr: "معين",
        hireDate: "2026-12-09",
      }
    )
    expect(hired.employeeId).toBeTruthy()
    expect(hired.application.stage).toBe("HIRED")

    // Second hire returns the same employee (idempotent by application id).
    const hiredAgain = await hireApplication(
      request,
      account,
      org.id,
      application.id,
      {
        firstNameEn: "E2E",
        lastNameEn: "Hired",
        firstNameAr: "اختبار",
        lastNameAr: "معين",
        hireDate: "2026-12-09",
      }
    )
    expect(hiredAgain.employeeId).toBe(hired.employeeId)

    // Side effects verified through the API, not the UI.
    await expect
      .poll(
        async () =>
          (await listJobOpenings(request, account, org.id)).items.find(
            (item) => item.id === opening.id
          )?.hiredCount
      )
      .toBe(1)
    await expect
      .poll(
        async () =>
          (
            await listApplications(request, account, org.id, opening.id)
          ).items.find((item) => item.id === application.id)?.stage
      )
      .toBe("HIRED")

    // Applicants list shows the applicant.
    await page.goto(`/organization/${org.id}/hr/applicants`)
    await expect(
      page.getByRole("heading", { name: t("list.applicants.title") })
    ).toBeVisible()
    await expect(page.getByText(applicantName)).toBeVisible()
    await expect
      .poll(async () => (await listApplicants(request, account, org.id)).total)
      .toBe(1)

    // Review screenshots (en + ar): openings list, pipeline board,
    // applicants list.
    for (const variant of [
      { name: "en-light-desktop", locale: "en" },
      { name: "ar-light-desktop", locale: "ar" },
    ] as const) {
      const variantPage = await page.context().newPage()
      await variantPage.setViewportSize({ width: 1280, height: 720 })
      await variantPage.addInitScript(
        ([token, locale]) => {
          localStorage.setItem("accessToken", token)
          localStorage.setItem("i18nextLng", locale)
          localStorage.setItem("theme", "light")
        },
        [account.accessToken, variant.locale]
      )
      await variantPage.goto(`/organization/${org.id}/hr/recruitment`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.jobOpenings.title")
              : t("list.jobOpenings.title"),
        })
      ).toBeVisible()
      // Wait for the row, not just the heading: the list renders
      // skeleton rows while its query is in flight, and a snap taken
      // on the heading alone catches empty placeholders.
      await expect(
        variantPage.getByText(
          variant.locale === "ar" ? position.titleAr : position.titleEn
        )
      ).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `recruitment-openings-list-${variant.name}`
      )
      await variantPage.goto(
        `/organization/${org.id}/hr/recruitment/${opening.id}`
      )
      await expect(variantPage.getByText(applicantName)).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `recruitment-pipeline-board-${variant.name}`
      )
      await variantPage.goto(`/organization/${org.id}/hr/applicants`)
      await expect(
        variantPage.getByRole("heading", {
          name:
            variant.locale === "ar"
              ? tAr("list.applicants.title")
              : t("list.applicants.title"),
        })
      ).toBeVisible()
      await expect(variantPage.getByText(applicantName)).toBeVisible()
      await snap(
        variantPage,
        testInfo,
        `recruitment-applicants-list-${variant.name}`
      )
      await variantPage.close()
    }
  })

  test("duplicate contact warns instead of refusing; application without consent is refused", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    await enableHrModulesForE2E(org.id)

    const position = await createPosition(request, account, org.id, {
      code: `E2E-${uniqueId().slice(0, 8).toUpperCase()}`,
      titleEn: `E2E Engineer ${uniqueId()}`,
      titleAr: `مهندس اختبار ${uniqueId()}`,
    })
    const opening = await createJobOpening(request, account, org.id, {
      positionId: position.id,
    })
    await openJobOpening(request, account, org.id, opening.id)

    const email = `e2e-${uniqueId()}@example.com`
    const first = await createApplicant(request, account, org.id, {
      fullName: `E2E First ${uniqueId()}`,
      email,
    })
    expect(first.applicant.id).toBeTruthy()

    // Same email again: created, with a duplicate warning (D-REC-9).
    const second = await createApplicant(request, account, org.id, {
      fullName: `E2E Second ${uniqueId()}`,
      email,
    })
    expect(second.applicant.id).toBeTruthy()
    expect(second.duplicateWarning.length).toBeGreaterThan(0)

    // Application without consent is refused 422 (D-REC-12).
    const res = await request.post(
      `${API_URL}/api/recruitment/organizations/${org.id}/hr/applications`,
      {
        data: {
          applicantId: first.applicant.id,
          openingId: opening.id,
          consentGiven: false,
        },
        headers: { authorization: `Bearer ${account.accessToken}` },
      }
    )
    expect(res.status()).toBe(422)

    // Applicants list shows both rows.
    await page.goto(`/organization/${org.id}/hr/applicants`)
    await expect
      .poll(async () => (await listApplicants(request, account, org.id)).total)
      .toBe(2)
  })

  test("with hr_recruitment disabled the list renders empty and create is rejected", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    // hr_core on so a position exists to pick; hr_recruitment stays
    // disabled, so the create must be refused by the module gate.
    await enableHrModulesForE2E(org.id, ["hr_core"])
    // The e2e default plan carries every module and the catalog switches
    // hr_recruitment on for a new organization, so the journey states the
    // state it needs: switched off. That leaves it winding down, the screen
    // still renders, and the server refuses the create below.
    await switchModuleOff(request, account, org.id, "hr_recruitment")

    const position = await createPosition(request, account, org.id, {
      code: `E2E-${uniqueId().slice(0, 8).toUpperCase()}`,
      titleEn: `E2E Engineer ${uniqueId()}`,
      titleAr: `مهندس اختبار ${uniqueId()}`,
    })

    await page.goto(`/organization/${org.id}/hr/recruitment`)
    await expect(
      page.getByRole("heading", { name: t("list.jobOpenings.title") })
    ).toBeVisible()
    // Reads are not gated by the module, so the list renders empty; the
    // sidebar (server-driven) must not offer Recruitment while it is locked.
    await page.waitForLoadState("networkidle")
    await expect(
      page.getByRole("link", { name: t("list.jobOpenings.title"), exact: true })
    ).toHaveCount(0)
    await expect(
      page.getByText(t("jobOpening.empty.title")).first()
    ).toBeVisible()

    // Create is attempted as the owner; the server rejects it. The
    // position field is an async combobox, not a text input: filling a
    // raw UUID leaves the form value empty and the submit disabled, so
    // pick the real position created above (leave precedent — the
    // popup renders in a Base UI portal on document.body, outside the
    // dialog, so the option is scoped to the page).
    await page.getByRole("button", { name: t("actions.create") }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(t("fields.position.label")).click()
    await page.getByRole("option", { name: position.titleEn }).first().click()
    await dialog
      .getByRole("button", { name: t("jobOpening.create.submitLabel") })
      .click()
    await expect(dialog.getByRole("alert")).toContainText(
      t("errors.HR_RECRUITMENT_MODULE_DISABLED")
    )

    // Nothing was created.
    await expect
      .poll(async () => (await listJobOpenings(request, account, org.id)).total)
      .toBe(0)
  })
})
