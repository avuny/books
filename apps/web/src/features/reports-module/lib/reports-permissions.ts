import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type { ReportKey, ReportsAbilities } from "../types.js"

/**
 * Pure permission derivation for the reports UI. Hiding is cosmetic
 * only; the server enforces every report permission and its refusal
 * is surfaced, never hidden. Keys are hyphenated (D-REP-3): plain
 * `read:hr-report` opens the hub/sidebar and grants no data, each
 * report has its own `read_*:hr-report`, snapshot capture is
 * `create:hr-report`, CSV export is `export:hr-report` plus the
 * matching per-report key (D-REP-15), and payroll cost additionally
 * requires `read_sensitive:hr-report` until payroll lands
 * (D-REP-4, AC2).
 */
export function deriveReportsAbilities(
  snapshot: PermissionSnapshot,
): ReportsAbilities {
  const canReadPayrollCost = hasPermission(
    snapshot,
    "read_payroll_cost:hr-report",
  )
  const canReadSensitive = hasPermission(
    snapshot,
    "read_sensitive:hr-report",
  )
  return {
    canReadHub: hasPermission(snapshot, "read:hr-report"),
    canReadHeadcount: hasPermission(snapshot, "read_headcount:hr-report"),
    canReadTurnover: hasPermission(snapshot, "read_turnover:hr-report"),
    canReadAbsence: hasPermission(snapshot, "read_absence:hr-report"),
    canReadLeaveLiability: hasPermission(
      snapshot,
      "read_leave_liability:hr-report",
    ),
    canReadPayrollCost,
    canReadCertificates: hasPermission(
      snapshot,
      "read_certificates:hr-report",
    ),
    canReadSensitive,
    canOpenPayrollCost: canReadPayrollCost && canReadSensitive,
    canCaptureSnapshot: hasPermission(snapshot, "create:hr-report"),
    canExport: hasPermission(snapshot, "export:hr-report"),
  }
}

/** Whether the caller may open one report (payroll needs both legs). */
export function canReadReport(
  abilities: ReportsAbilities,
  reportKey: ReportKey,
): boolean {
  switch (reportKey) {
    case "headcount":
      return abilities.canReadHeadcount
    case "turnover":
      return abilities.canReadTurnover
    case "absence":
      return abilities.canReadAbsence
    case "leave_liability":
      return abilities.canReadLeaveLiability
    case "payroll_cost":
      return abilities.canOpenPayrollCost
    case "certificates":
      return abilities.canReadCertificates
  }
}

/**
 * Whether the export action shows for one report: `export:hr-report`
 * plus the matching per-report key (D-REP-15); payroll export also
 * needs the sensitive leg, same as opening it (D-REP-4).
 */
export function canExportReport(
  abilities: ReportsAbilities,
  reportKey: ReportKey,
): boolean {
  return abilities.canExport && canReadReport(abilities, reportKey)
}
