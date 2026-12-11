import { describe, expect, it } from "vitest"
import {
  CreateOperationalBranchSchema,
  OperationalBranchListQuerySchema,
  OperationalBranchOptionsQuerySchema,
  UpdateOperationalBranchSchema,
} from "./schemas.js"
import {
  OPERATIONAL_BRANCH_CODE_MAX_LENGTH,
  OPERATIONAL_BRANCH_LIST_DEFAULT_PAGE_SIZE,
  OPERATIONAL_BRANCH_OPTIONS_MAX_LIMIT,
} from "./constants.js"

const valid = { code: "cairo", nameEn: "Cairo", nameAr: "القاهرة" }

describe("CreateOperationalBranchSchema", () => {
  it("accepts a minimal branch and uppercases the code", () => {
    const parsed = CreateOperationalBranchSchema.parse(valid)
    expect(parsed.code).toBe("CAIRO")
    expect(parsed.type).toBe("store")
    expect(parsed.isDefault).toBe(false)
  })

  it("accepts every closed type and rejects anything else (OD-9)", () => {
    for (const type of ["store", "distribution_center", "office", "showroom", "workshop", "other"]) {
      expect(CreateOperationalBranchSchema.safeParse({ ...valid, type }).success).toBe(true)
    }
    expect(CreateOperationalBranchSchema.safeParse({ ...valid, type: "warehouse" }).success).toBe(false)
  })

  it("rejects a code longer than the database check allows", () => {
    const code = "A".repeat(OPERATIONAL_BRANCH_CODE_MAX_LENGTH + 1)
    expect(CreateOperationalBranchSchema.safeParse({ ...valid, code }).success).toBe(false)
  })

  it("rejects a code with a slash or a leading symbol", () => {
    expect(CreateOperationalBranchSchema.safeParse({ ...valid, code: "A/B" }).success).toBe(false)
    expect(CreateOperationalBranchSchema.safeParse({ ...valid, code: "-A" }).success).toBe(false)
  })

  it("requires both names", () => {
    expect(CreateOperationalBranchSchema.safeParse({ code: "X", nameEn: "X" }).success).toBe(false)
    expect(CreateOperationalBranchSchema.safeParse({ code: "X", nameAr: "س" }).success).toBe(false)
  })

  it("rejects a malformed contact email", () => {
    expect(CreateOperationalBranchSchema.safeParse({ ...valid, contactEmail: "nope" }).success).toBe(false)
  })
})

describe("UpdateOperationalBranchSchema", () => {
  it("takes a partial patch and clears an optional field with null", () => {
    const parsed = UpdateOperationalBranchSchema.parse({ city: null, nameEn: "Cairo 2" })
    expect(parsed.city).toBeNull()
    expect(parsed.nameEn).toBe("Cairo 2")
  })

  it("does not accept isDefault: the default moves through its own route", () => {
    expect(UpdateOperationalBranchSchema.safeParse({ isDefault: true }).success).toBe(false)
  })
})

describe("list and options queries", () => {
  it("defaults paging and caps the page size", () => {
    const parsed = OperationalBranchListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(OPERATIONAL_BRANCH_LIST_DEFAULT_PAGE_SIZE)
    expect(OperationalBranchListQuerySchema.safeParse({ pageSize: 1000 }).success).toBe(false)
  })

  it("caps the options limit", () => {
    expect(OperationalBranchOptionsQuerySchema.safeParse({ limit: OPERATIONAL_BRANCH_OPTIONS_MAX_LIMIT }).success).toBe(true)
    expect(OperationalBranchOptionsQuerySchema.safeParse({ limit: OPERATIONAL_BRANCH_OPTIONS_MAX_LIMIT + 1 }).success).toBe(false)
  })
})
