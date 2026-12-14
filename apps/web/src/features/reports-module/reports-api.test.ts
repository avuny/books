import { describe, expect, it } from "vitest"

import {
  buildReportParams,
  extractReportErrorCode,
  filenameFromContentDisposition,
  normalizeStatement,
  reportErrorMessageKey,
} from "./reports-api.js"
import { EMPTY_REPORT_FILTERS } from "./types.js"

describe("normalizeStatement", () => {
  it("maps an allow statement, defaulting resourceId to *", () => {
    expect(
      normalizeStatement({
        resource: "hr-report",
        action: "read_headcount",
      }),
    ).toEqual({
      effect: "allow",
      resource: "hr-report",
      action: "read_headcount",
      resourceId: "*",
    })
  })

  it("keeps a deny effect and an explicit resourceId", () => {
    expect(
      normalizeStatement({
        effect: "deny",
        resource: "hr-report",
        action: "export",
        resourceId: "report-1",
      }),
    ).toEqual({
      effect: "deny",
      resource: "hr-report",
      action: "export",
      resourceId: "report-1",
    })
  })
})

describe("buildReportParams", () => {
  it("strips empty filters and keeps pagination", () => {
    expect(buildReportParams(EMPTY_REPORT_FILTERS, 2, 20, "headcount")).toEqual(
      { page: 2, pageSize: 20 },
    )
  })

  it("sends set filters; withinDays only for certificates", () => {
    const filters = {
      ...EMPTY_REPORT_FILTERS,
      from: "2026-11-01",
      to: "2026-11-30",
      departmentId: "dept-1",
      withinDays: 45,
    }
    expect(buildReportParams(filters, 1, 20, "absence")).toEqual({
      page: 1,
      pageSize: 20,
      from: "2026-11-01",
      to: "2026-11-30",
      departmentId: "dept-1",
    })
    expect(buildReportParams(filters, 1, 20, "certificates")).toMatchObject({
      withinDays: 45,
    })
  })
})

describe("extractReportErrorCode", () => {
  it("reads the code from envelope and bare shapes", () => {
    expect(
      extractReportErrorCode({
        response: {
          data: { error: { code: "HR_REPORT_SOURCE_UNAVAILABLE" } },
        },
      }),
    ).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    expect(extractReportErrorCode({ error: "HR_REPORT_FORBIDDEN" })).toBe(
      "HR_REPORT_FORBIDDEN",
    )
    // The live envelope shape: top-level code under data /
    // response.data (module-gate journey, CI fix round 2).
    expect(
      extractReportErrorCode({
        status: 403,
        data: { success: false, code: "HR_REPORT_MODULE_DISABLED" },
      }),
    ).toBe("HR_REPORT_MODULE_DISABLED")
    expect(
      extractReportErrorCode({
        response: {
          data: { success: false, code: "HR_REPORT_SOURCE_UNAVAILABLE" },
        },
      }),
    ).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    expect(
      reportErrorMessageKey({
        data: { success: false, code: "HR_REPORT_MODULE_DISABLED" },
      }),
    ).toBe("errors.HR_REPORT_MODULE_DISABLED")
    // The live AxiosError shape: its own transport code at the top
    // level must not shadow the server code in response.data
    // (CI fix round 3).
    expect(
      extractReportErrorCode({
        code: "ERR_BAD_RESPONSE",
        response: {
          status: 503,
          data: { success: false, code: "HR_REPORT_SOURCE_UNAVAILABLE" },
        },
      }),
    ).toBe("HR_REPORT_SOURCE_UNAVAILABLE")
    expect(
      reportErrorMessageKey({
        code: "ERR_BAD_REQUEST",
        response: {
          status: 403,
          data: { success: false, code: "HR_REPORT_MODULE_DISABLED" },
        },
      }),
    ).toBe("errors.HR_REPORT_MODULE_DISABLED")
    expect(extractReportErrorCode(new Error("boom"))).toBeNull()
    expect(extractReportErrorCode(null)).toBeNull()
  })

  it("maps only known codes to a localized message key", () => {
    expect(
      reportErrorMessageKey({ error: { code: "HR_REPORT_PERIOD_TOO_LONG" } }),
    ).toBe("errors.HR_REPORT_PERIOD_TOO_LONG")
    expect(reportErrorMessageKey({ error: { code: "OTHER" } })).toBeNull()
  })
})

describe("filenameFromContentDisposition", () => {
  it("parses quoted, bare and RFC 5987 filenames", () => {
    expect(
      filenameFromContentDisposition('attachment; filename="headcount.csv"'),
    ).toBe("headcount.csv")
    expect(filenameFromContentDisposition("attachment; filename=a.csv")).toBe(
      "a.csv",
    )
    expect(
      filenameFromContentDisposition(
        "attachment; filename*=UTF-8''absence.csv",
      ),
    ).toBe("absence.csv")
    expect(filenameFromContentDisposition(null)).toBeNull()
    expect(filenameFromContentDisposition("attachment")).toBeNull()
  })
})
