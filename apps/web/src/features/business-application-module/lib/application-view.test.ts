import { describe, expect, it } from "vitest"

import type { AssignedBusinessApplication } from "@avuny/contracts/business-application"

import { toApplicationView } from "./application-view"

const application: AssignedBusinessApplication = {
  applicationId: "11111111-1111-4111-8111-111111111111",
  applicationKey: "general-business",
  applicationNameEn: "General Business",
  applicationNameAr: "أعمال عامة",
  versionId: "22222222-2222-4222-8222-222222222222",
  versionNumber: 3,
  assignedAt: "2026-12-15T00:00:00.000Z",
  source: "admin",
  modes: [
    {
      key: "sales",
      labelEn: "Sales",
      labelAr: "المبيعات",
      icon: null,
      sortOrder: 20,
      sections: [
        {
          key: "orders",
          labelEn: "Sales orders",
          labelAr: "أوامر البيع",
          icon: null,
          sortOrder: 2,
          moduleKeys: ["sales_order"],
        },
        {
          key: "invoices",
          labelEn: "Sales invoices",
          labelAr: "",
          icon: "receipt",
          sortOrder: 1,
          moduleKeys: ["sales_invoice", "sales_credit_note"],
        },
      ],
    },
    {
      key: "inventory",
      labelEn: "Inventory",
      labelAr: "المخزون",
      icon: "boxes",
      sortOrder: 10,
      sections: [],
    },
  ],
}

describe("toApplicationView", () => {
  it("orders modes and sections by sortOrder, not by payload order", () => {
    const view = toApplicationView(application, "en")
    expect(view.modes.map((mode) => mode.key)).toEqual(["inventory", "sales"])
    expect(view.modes[1]!.sections.map((section) => section.key)).toEqual([
      "invoices",
      "orders",
    ])
  })

  it("uses the Arabic labels for an Arabic reader and keeps the module keys", () => {
    const view = toApplicationView(application, "ar")
    expect(view.modes[1]!.label).toBe("المبيعات")
    expect(view.modes[1]!.sections[1]!.label).toBe("أوامر البيع")
    expect(view.modes[1]!.sections[0]!.moduleKeys).toEqual([
      "sales_invoice",
      "sales_credit_note",
    ])
  })

  it("falls back to the other language when a label is empty", () => {
    const view = toApplicationView(application, "ar")
    expect(view.modes[1]!.sections[0]!.label).toBe("Sales invoices")
  })

  it("carries the assignment facts the header shows", () => {
    const view = toApplicationView(application, "en")
    expect(view.name).toBe("General Business")
    expect(view.versionNumber).toBe(3)
    expect(view.source).toBe("admin")
    expect(view.assignedAt).toBe("2026-12-15T00:00:00.000Z")
  })

  it("names the application in the reader's language, falling back to the other", () => {
    // #1575: the card's own title was the one English string on an Arabic screen.
    expect(toApplicationView(application, "en").name).toBe("General Business")
    expect(toApplicationView(application, "ar").name).toBe("أعمال عامة")
    const untranslated: AssignedBusinessApplication = {
      ...application,
      applicationNameAr: "",
    }
    expect(toApplicationView(untranslated, "ar").name).toBe("General Business")
  })

  it("keeps the `creation` origin of an application assigned by the configured default", () => {
    // #1551 writes this origin on organization creation. The screen must say so rather than
    // falling back to "assigned by an administrator", which would be a false statement.
    const created: AssignedBusinessApplication = {
      ...application,
      source: "creation",
    }
    const view = toApplicationView(created, "en")
    expect(view.source).toBe("creation")
  })
})
