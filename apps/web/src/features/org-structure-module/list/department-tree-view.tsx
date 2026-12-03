import { useMemo } from "react"

import {
  buildDepartmentTree,
  getOrgDisplayName,
  type DepartmentTreeNode,
} from "../lib/org-structure-preview.js"
import {
  OrgChartTreeView,
  type OrgChartTreeViewCopy,
  type OrgTreeNode,
} from "../components/index.js"
import type { DepartmentListItemDto } from "../types.js"

export type DepartmentTreeViewProps = {
  departments: DepartmentListItemDto[]
  copy: OrgChartTreeViewCopy
  /** Already-localized. Shown when the tree is empty. */
  emptyLabel: string
}

// Pure view: the flat department list, nested by parentId, rendered as
// the shared org tree. The tree is read-only — a department is opened
// from the table view.
export function DepartmentTreeView({
  departments,
  copy,
  emptyLabel,
}: DepartmentTreeViewProps) {
  const nodes = useMemo<OrgTreeNode[]>(() => {
    const toNode = (department: DepartmentListItemDto): OrgTreeNode => ({
      id: department.id,
      label: getOrgDisplayName(department),
      secondary: department.code,
      children: [],
    })
    const tree = buildDepartmentTree(departments)
    const convert = (
      nodes: DepartmentTreeNode<DepartmentListItemDto>[],
    ): OrgTreeNode[] =>
      nodes.map((node) => ({
        ...toNode(node),
        children: convert(node.children),
      }))
    return convert(tree)
  }, [departments])

  if (nodes.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>
  }

  return <OrgChartTreeView nodes={nodes} copy={copy} />
}
