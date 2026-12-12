import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

/**
 * Production scope-resolver wiring (#464 follow-up).
 *
 * The scope resolver is a required dependency in every HR service:
 * omitting it must never silently widen an actor to "all". The type
 * system enforces that at construction sites it can see, but it
 * cannot see that production wiring passes the shared resolver
 * (rather than some other object), nor that a future edit has not
 * reintroduced an absent-resolver fallback inside a service. This
 * fs-scan (module-deps.test.ts style; no runtime imports, so no DB)
 * pins both halves for the ten scoped HR modules:
 *
 *  1. each module's deps.ts imports `hrScopeResolver` from
 *     ../hr-security/index.js and wires it through the module's
 *     adapter as `scope: as<Adapter>ScopeResolver(hrScopeResolver)`;
 *  2. each module's types file declares the resolver field required
 *     (`scope:`), never optional (`scope?:`);
 *  3. each listed service file contains no omission fallback
 *     (`deps.scope?.`, `!deps.scope`, a resolved-scope `?? "all"`,
 *     or a `!resolved || resolved.scope === "all"` branch).
 *
 * Self-service and dashboard construct no scoped service of their
 * own; they must keep delegating to the production singleton
 * getters, whose wiring is pinned above.
 */

const MODULES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
)

interface ScopedModule {
  dir: string
  adapter: string
  typesFile: string
  serviceFiles: readonly string[]
}

const SCOPED_MODULES: readonly ScopedModule[] = [
  {
    dir: "employee",
    adapter: "asEmployeeScopeResolver",
    typesFile: "employee.types.ts",
    serviceFiles: ["employee.service.ts"],
  },
  {
    dir: "org-structure",
    adapter: "asEmployeeScopeResolver",
    typesFile: "org-structure.types.ts",
    serviceFiles: ["org-structure.service.ts"],
  },
  {
    dir: "attendance",
    adapter: "asEmployeeScopeResolver",
    typesFile: "attendance.types.ts",
    serviceFiles: ["attendance.service.ts"],
  },
  {
    dir: "leave",
    adapter: "asEmployeeScopeResolver",
    typesFile: "leave.types.ts",
    serviceFiles: ["leave.service.ts"],
  },
  {
    dir: "expenses",
    adapter: "asEmployeeScopeResolver",
    typesFile: "expenses.types.ts",
    serviceFiles: ["expenses.service.ts"],
  },
  {
    dir: "reports",
    adapter: "asEmployeeScopeResolver",
    typesFile: "reports.types.ts",
    serviceFiles: ["reports.service.ts"],
  },
  {
    dir: "onboarding",
    adapter: "asOnboardingScopeResolver",
    typesFile: "onboarding.types.ts",
    serviceFiles: [
      "checklist-instance.service.ts",
      "final-settlement.service.ts",
      "checklist-template.service.ts",
    ],
  },
  {
    dir: "performance",
    adapter: "asEmployeeScopeResolver",
    typesFile: "performance.types.ts",
    serviceFiles: ["goal.service.ts", "review.service.ts"],
  },
  {
    dir: "recruitment",
    adapter: "asUserIdsScopeResolver",
    typesFile: "recruitment.types.ts",
    serviceFiles: [
      "opening.service.ts",
      "applicant.service.ts",
      "application.service.ts",
      "interview.service.ts",
      "offer.service.ts",
    ],
  },
  {
    dir: "training",
    adapter: "asEmployeeScopeResolver",
    typesFile: "training.types.ts",
    serviceFiles: ["enrollment.service.ts", "certification.service.ts"],
  },
]

const OMISSION_FALLBACKS: readonly RegExp[] = [
  /deps\.scope\?\./,
  /!deps\.scope\b/,
  /resolved\?\.[^\n]*\?\?\s*["']all["']/,
  /!resolved\s*\|\|\s*resolved\.scope\s*===\s*["']all["']/,
]

const readModuleFile = (dir: string, file: string): string =>
  readFileSync(path.join(MODULES_DIR, dir, file), "utf8")

describe("HR scope-resolver production wiring (#464)", () => {
  for (const mod of SCOPED_MODULES) {
    it(`${mod.dir} wires hrScopeResolver through ${mod.adapter}`, () => {
      const deps = readModuleFile(mod.dir, "deps.ts")

      const importBlock = deps.match(
        /import\s*\{([^}]*)\}\s*from\s*["']\.\.\/hr-security\/index\.js["']/
      )
      expect(
        importBlock,
        `${mod.dir}/deps.ts must import from ../hr-security/index.js`
      ).not.toBeNull()
      const imported = importBlock?.[1] ?? ""
      expect(
        new RegExp(`\\b${mod.adapter}\\b`).test(imported),
        `${mod.dir}/deps.ts must import ${mod.adapter} ` +
          "from ../hr-security/index.js"
      ).toBe(true)
      expect(
        /\bhrScopeResolver\b/.test(imported),
        `${mod.dir}/deps.ts must import hrScopeResolver ` +
          "from ../hr-security/index.js"
      ).toBe(true)

      expect(
        new RegExp(
          `scope:\\s*${mod.adapter}\\(\\s*hrScopeResolver\\s*\\)`
        ).test(deps),
        `${mod.dir}/deps.ts must wire ` +
          `scope: ${mod.adapter}(hrScopeResolver)`
      ).toBe(true)
    })

    it(`${mod.dir} declares the scope resolver required`, () => {
      const types = readModuleFile(mod.dir, mod.typesFile)
      expect(
        /^\s*scope:\s*\w*ScopeResolver\b/m.test(types),
        `${mod.dir}/${mod.typesFile} must declare a required ` +
          "scope resolver field (scope: ...ScopeResolver)"
      ).toBe(true)
      expect(
        types,
        `${mod.dir}/${mod.typesFile} must not declare the scope ` +
          "resolver optional (scope?: ...ScopeResolver); an omitted " +
          'resolver must never widen an actor to "all"'
      ).not.toMatch(/scope\?:\s*\w*ScopeResolver\b/)
    })

    for (const serviceFile of mod.serviceFiles) {
      it(`${mod.dir}/${serviceFile} has no omission fallback`, () => {
        const service = readModuleFile(mod.dir, serviceFile)
        for (const pattern of OMISSION_FALLBACKS) {
          expect(
            service,
            `${mod.dir}/${serviceFile} must not contain the ` +
              `absent-resolver fallback ${pattern}; the resolver is ` +
              "required and its resolution is authoritative"
          ).not.toMatch(pattern)
        }
      })
    }
  }

  it("self-service delegates to the production singleton getters", () => {
    const deps = readModuleFile("self-service", "deps.ts")
    const delegations: readonly (readonly [string, string])[] = [
      ["employee", "getEmployeeService"],
      ["attendance", "getAttendanceService"],
      ["leave", "getLeaveService"],
      ["expenses", "getExpensesService"],
    ]
    for (const [property, getter] of delegations) {
      expect(
        new RegExp(`${property}:\\s*${getter}\\(\\s*\\)`).test(deps),
        `self-service/deps.ts must delegate ${property} to the ` +
          `production singleton ${getter}()`
      ).toBe(true)
    }
    expect(
      deps,
      "self-service/deps.ts must not construct a scoped HR service " +
        "itself; it delegates to the production singletons whose " +
        "scope wiring is pinned above"
    ).not.toMatch(
      /create(Employee|Attendance|Leave|Expenses)Service\s*\(/
    )
  })

  it("dashboard delegates to the production reports singleton", () => {
    const deps = readModuleFile("dashboard", "deps.ts")
    expect(
      /hrReports:\s*getReportsService\(\s*\)/.test(deps),
      "dashboard/deps.ts must delegate hrReports to the production " +
        "singleton getReportsService()"
    ).toBe(true)
    expect(
      deps,
      "dashboard/deps.ts must not construct the reports service " +
        "itself; it delegates to the production singleton whose " +
        "scope wiring is pinned above"
    ).not.toMatch(/createReportsService\s*\(/)
  })
})
