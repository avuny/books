import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { useOrgChart } from "../org-structure-api.js"
import {
  OrgChartTreeView,
  type OrgTreeNode,
} from "../components/index.js"
import type {
  OrgChartDepartmentNode,
  OrgChartEmployeeNode,
} from "../types.js"

// Composition only: strings + API behavior wired into the pure tree view.
// Read-only: the chart is built from the org-chart endpoint (department
// parents + employee managers), never edited here.
//
// Backend shape (OrgChartResponse): `{ departments,
// unassignedEmployees, depth, depthCap, truncated }` — there is no
// generic kind/nodes tree. The `orgChart.node.department` /
// `orgChart.node.employee` locale keys are no longer used by this page
// (they stay in the locales, untouched); the secondary line now carries
// the code / head / position title instead.
export function OrgChartPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("org-structure")
  const { chart, isLoading, error } = useOrgChart(orgId)

  const nodes = useMemo<OrgTreeNode[]>(() => {
    if (!chart) return []
    const convertEmployee = (node: OrgChartEmployeeNode): OrgTreeNode => ({
      id: `employee:${node.id}`,
      label: node.name,
      secondary: node.positionTitle ?? node.code,
      children: node.reports.map(convertEmployee),
    })
    const convertDepartment = (
      node: OrgChartDepartmentNode,
    ): OrgTreeNode => ({
      id: `department:${node.id}`,
      label: node.nameEn || node.nameAr,
      secondary: node.headEmployee
        ? `${node.code} · ${node.headEmployee.name}`
        : node.code,
      // Child departments first, then the department's employees.
      children: [
        ...node.children.map(convertDepartment),
        ...node.employees.map(convertEmployee),
      ],
    })
    return [
      ...chart.departments.map(convertDepartment),
      ...chart.unassignedEmployees.map(convertEmployee),
    ]
  }, [chart])

  const isEmpty =
    !chart ||
    (chart.departments.length === 0 &&
      chart.unassignedEmployees.length === 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {t("orgChart.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("orgChart.description")}
        </p>
      </div>

      {isLoading ? (
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {parseApiError(error).message}
        </p>
      ) : isEmpty ? (
        <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {t("orgChart.empty.title")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("orgChart.empty.description")}
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-border bg-card p-5 text-card-foreground">
            <OrgChartTreeView
              nodes={nodes}
              copy={{
                treeLabel: t("orgChart.tree.label"),
                expandLabel: (label) =>
                  t("orgChart.tree.expand", { name: label }),
                collapseLabel: (label) =>
                  t("orgChart.tree.collapse", { name: label }),
                expandAllLabel: t("orgChart.tree.expandAll"),
                collapseAllLabel: t("orgChart.tree.collapseAll"),
                leafLabel: (label) => t("orgChart.tree.leaf", { name: label }),
              }}
            />
          </div>
          {chart?.truncated ? (
            <p className="text-sm text-muted-foreground">
              {t("orgChart.truncated", { depth: chart?.depth ?? 0 })}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
