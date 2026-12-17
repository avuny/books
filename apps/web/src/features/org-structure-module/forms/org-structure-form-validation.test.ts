import { describe, expect, it } from "vitest"

import {
  orgStructureTranslationsAr,
  orgStructureTranslationsEn,
} from "@avuny/contracts/org-structure"

import {
  createBranchFormSchema,
  createDepartmentFormSchema,
  createGradeFormSchema,
  createPositionFormSchema,
  updateDepartmentFormSchema,
} from "./org-structure-form-schema"
import type { OrgStructureFormValidationStrings } from "./org-structure-form-validation"

/** The locale files are the source of the messages, never literals here. */
const EN: OrgStructureFormValidationStrings =
  orgStructureTranslationsEn.validation
const AR: OrgStructureFormValidationStrings =
  orgStructureTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL = Object.fromEntries(
  (Object.keys(EN) as (keyof OrgStructureFormValidationStrings)[]).map(
    (key) => [key, `SENTINEL_${key}`]
  )
) as OrgStructureFormValidationStrings

type Case = [
  string,
  (validation: OrgStructureFormValidationStrings) => {
    safeParse: (value: unknown) => {
      success: boolean
      error?: { issues: { message: string; path: PropertyKey[] }[] }
    }
  },
  Record<string, string>,
  keyof OrgStructureFormValidationStrings,
  string?,
]

const departmentBase = {
  code: "FIN",
  nameEn: "Finance",
  nameAr: "المالية",
  parentId: "",
  headEmployeeId: "",
}

const positionBase = {
  code: "ACC",
  titleEn: "Accountant",
  titleAr: "محاسب",
  departmentId: "",
  gradeId: "",
  headcountPlanned: "1",
}

const branchBase = { code: "HQ", name: "Head office", address: "" }

const gradeBase = {
  code: "G1",
  name: "Grade 1",
  rank: "1",
  salaryBandMin: "",
  salaryBandMax: "",
}

const cases: Case[] = [
  [
    "department: blank code",
    createDepartmentFormSchema,
    { ...departmentBase, code: "  " },
    "textRequired",
    "code",
  ],
  [
    "department: over-long code",
    createDepartmentFormSchema,
    { ...departmentBase, code: "x".repeat(33) },
    "codeTooLong",
    "code",
  ],
  [
    "department: over-long name",
    createDepartmentFormSchema,
    { ...departmentBase, nameEn: "x".repeat(151) },
    "nameTooLong",
    "nameEn",
  ],
  [
    "department: malformed parent id",
    createDepartmentFormSchema,
    { ...departmentBase, parentId: "nope" },
    "invalidId",
    "parentId",
  ],
  [
    "department update: bogus status",
    updateDepartmentFormSchema,
    { ...departmentBase, status: "BOGUS" },
    "statusInvalid",
    "status",
  ],
  [
    "position: non-numeric headcount",
    createPositionFormSchema,
    { ...positionBase, headcountPlanned: "abc" },
    "invalidNumber",
    "headcountPlanned",
  ],
  [
    "position: fractional headcount",
    createPositionFormSchema,
    { ...positionBase, headcountPlanned: "1.5" },
    "notInteger",
    "headcountPlanned",
  ],
  [
    "position: negative headcount",
    createPositionFormSchema,
    { ...positionBase, headcountPlanned: "-1" },
    "numberTooSmall",
    "headcountPlanned",
  ],
  [
    "position: headcount over cap",
    createPositionFormSchema,
    { ...positionBase, headcountPlanned: "10001" },
    "headcountTooBig",
    "headcountPlanned",
  ],
  [
    "branch: over-long address",
    createBranchFormSchema,
    { ...branchBase, address: "x".repeat(501) },
    "addressTooLong",
    "address",
  ],
  [
    "grade: blank rank",
    createGradeFormSchema,
    { ...gradeBase, rank: "" },
    "invalidNumber",
    "rank",
  ],
  [
    "grade: rank below range",
    createGradeFormSchema,
    { ...gradeBase, rank: "0" },
    "rankTooSmall",
    "rank",
  ],
  [
    "grade: rank above range",
    createGradeFormSchema,
    { ...gradeBase, rank: "101" },
    "rankTooBig",
    "rank",
  ],
  [
    "grade: negative salary band",
    createGradeFormSchema,
    { ...gradeBase, salaryBandMin: "-5" },
    "numberTooSmall",
    "salaryBandMin",
  ],
  [
    // The refine must carry a field path, or the error attaches to the
    // root and renders nowhere in the form.
    "grade: salary band max below min",
    createGradeFormSchema,
    { ...gradeBase, salaryBandMin: "200", salaryBandMax: "100" },
    "salaryBandInvalid",
    "salaryBandMax",
  ],
]

describe("org-structure validation messages (#1176)", () => {
  it("en and ar validation keys are identical and every Arabic value differs", () => {
    expect(Object.keys(AR).sort()).toEqual(Object.keys(EN).sort())
    for (const key of Object.keys(
      EN
    ) as (keyof OrgStructureFormValidationStrings)[]) {
      expect(AR[key]).not.toBe(EN[key])
      expect(AR[key].length).toBeGreaterThan(0)
    }
  })

  it.each(cases)(
    "%s shows the sentinel, never a zod default",
    (_label, factory, value, key, path) => {
      const parsed = factory(SENTINEL).safeParse(value)
      expect(parsed.success).toBe(false)
      const issues = parsed.error?.issues ?? []
      expect(issues.map((issue) => issue.message)).toContain(SENTINEL[key])
      // Every issue is a sentinel: no default or literal leaks alongside.
      for (const issue of issues) {
        expect(Object.values(SENTINEL)).toContain(issue.message)
      }
      if (path) {
        const issue = issues.find((i) => i.message === SENTINEL[key])
        expect(issue?.path).toEqual([path])
      }
    }
  )

  it.each(cases)(
    "%s is translated in Arabic",
    (_label, factory, value, key) => {
      const parsed = factory(AR).safeParse(value)
      expect(parsed.success).toBe(false)
      expect(
        (parsed.error?.issues ?? []).map((issue) => issue.message)
      ).toContain(AR[key])
    }
  )
})
