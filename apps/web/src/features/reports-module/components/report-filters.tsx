import { Button } from "@workspace/ui/components/button"

import { useReportsLabels } from "../lib/use-reports-labels.js"
import {
  useBranchFilterOptions,
  useDepartmentFilterOptions,
} from "../reports-api.js"
import {
  EMPTY_REPORT_FILTERS,
  REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
  REPORT_CERTIFICATES_WITHIN_DAYS_MIN,
  type ReportFiltersState,
  type ReportKey,
} from "../types.js"

export type ReportFiltersProps = {
  orgId: string
  reportKey: ReportKey
  filters: ReportFiltersState
  onChange: (filters: ReportFiltersState) => void
}

const FIELD_CLASS =
  "min-h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
const LABEL_CLASS = "flex flex-col gap-1 text-xs font-medium text-foreground"

/**
 * Period/as-of, department, HR-branch (work unit) and, for
 * certificates, within-days filters (SPEC section 7, D-REP-12).
 * Department/branch options come from the existing org-structure
 * options endpoints via reports-api; native selects/inputs keep
 * the filters keyboard operable and RTL-safe (logical utilities).
 */
export function ReportFilters({
  orgId,
  reportKey,
  filters,
  onChange,
}: ReportFiltersProps) {
  const { t } = useReportsLabels()
  const departments = useDepartmentFilterOptions(orgId)
  const branches = useBranchFilterOptions(orgId)
  const set = (patch: Partial<ReportFiltersState>) =>
    onChange({ ...filters, ...patch })

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className={LABEL_CLASS}>
        {t("filters.from")}
        <input
          type="date"
          className={FIELD_CLASS}
          value={filters.from}
          onChange={(e) => set({ from: e.target.value })}
        />
      </label>
      <label className={LABEL_CLASS}>
        {t("filters.to")}
        <input
          type="date"
          className={FIELD_CLASS}
          value={filters.to}
          onChange={(e) => set({ to: e.target.value })}
        />
      </label>
      <label className={LABEL_CLASS}>
        {t("filters.asOf")}
        <input
          type="date"
          className={FIELD_CLASS}
          value={filters.asOf}
          onChange={(e) => set({ asOf: e.target.value })}
        />
      </label>
      <label className={LABEL_CLASS}>
        {t("filters.department")}
        <select
          className={FIELD_CLASS}
          value={filters.departmentId}
          onChange={(e) => set({ departmentId: e.target.value })}
        >
          <option value="">{t("filters.allDepartments")}</option>
          {departments.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL_CLASS}>
        {t("filters.branch")}
        <select
          className={FIELD_CLASS}
          value={filters.branchId}
          onChange={(e) => set({ branchId: e.target.value })}
        >
          <option value="">{t("filters.allBranches")}</option>
          {branches.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      {reportKey === "certificates" ? (
        <label className={LABEL_CLASS}>
          {t("filters.withinDays")}
          <input
            type="number"
            inputMode="numeric"
            className={`${FIELD_CLASS} w-24`}
            min={REPORT_CERTIFICATES_WITHIN_DAYS_MIN}
            max={REPORT_CERTIFICATES_WITHIN_DAYS_MAX}
            value={filters.withinDays}
            onChange={(e) =>
              set({
                withinDays: Math.min(
                  REPORT_CERTIFICATES_WITHIN_DAYS_MAX,
                  Math.max(
                    REPORT_CERTIFICATES_WITHIN_DAYS_MIN,
                    Number(e.target.value) || 0,
                  ),
                ),
              })
            }
          />
        </label>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onChange(EMPTY_REPORT_FILTERS)}
      >
        {t("actions.clearFilters")}
      </Button>
    </div>
  )
}
