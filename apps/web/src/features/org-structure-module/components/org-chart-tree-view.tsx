import { useCallback, useMemo, useState } from "react"
import { ChevronRight } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

/** One node of a tree (org chart, or the department parent tree). */
export interface OrgTreeNode {
  id: string
  /** Already-localized display label. */
  label: string
  /** Secondary line under the label (code, kind, headcount). */
  secondary?: string
  children: OrgTreeNode[]
}

export type OrgChartTreeViewCopy = {
  /** Accessible name of the tree itself. */
  treeLabel: string
  expandLabel: (label: string) => string
  collapseLabel: (label: string) => string
  expandAllLabel: string
  collapseAllLabel: string
  leafLabel: (label: string) => string
}

export interface OrgChartTreeViewProps {
  nodes: OrgTreeNode[]
  copy: OrgChartTreeViewCopy
  /** Depth of the first level (1-based, for aria-level). */
  level?: number
}

// Pure view. No i18n, API, auth or navigation knowledge. Keyboard path:
// every expandable node is a button (Enter/Space toggles), ArrowRight
// expands and ArrowLeft collapses the focused node, and Expand/Collapse
// all covers the whole tree.
export function OrgChartTreeView({
  nodes,
  copy,
  level = 1,
}: OrgChartTreeViewProps) {
  const allIds = useMemo(() => {
    const ids: string[] = []
    const walk = (list: OrgTreeNode[]) => {
      for (const node of list) {
        ids.push(node.id)
        walk(node.children)
      }
    }
    walk(nodes)
    return ids
  }, [nodes])

  // First level expanded by default; deeper levels collapsed.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => {
    return new Set(nodes.map((node) => node.id))
  })

  const toggle = useCallback((id: string) => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const expandAll = useCallback(() => setExpanded(new Set(allIds)), [allIds])
  const collapseAll = useCallback(() => setExpanded(new Set()), [])

  if (nodes.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={expandAll}>
          {copy.expandAllLabel}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={collapseAll}>
          {copy.collapseAllLabel}
        </Button>
      </div>

      <ul
        role="tree"
        aria-label={copy.treeLabel}
        className="flex flex-col gap-1"
      >
        {nodes.map((node) => (
          <OrgTreeNodeItem
            key={node.id}
            node={node}
            copy={copy}
            level={level}
            expandedIds={expanded}
            onToggle={toggle}
          />
        ))}
      </ul>
    </div>
  )
}

function OrgTreeNodeItem({
  node,
  copy,
  level,
  expandedIds,
  onToggle,
}: {
  node: OrgTreeNode
  copy: OrgChartTreeViewCopy
  level: number
  expandedIds: ReadonlySet<string>
  onToggle: (id: string) => void
}) {
  const expanded = expandedIds.has(node.id)
  const hasChildren = node.children.length > 0
  const label = hasChildren
    ? expanded
      ? copy.collapseLabel(node.label)
      : copy.expandLabel(node.label)
    : copy.leafLabel(node.label)

  return (
    <li
      role="treeitem"
      aria-expanded={hasChildren ? expanded : undefined}
      aria-level={level}
    >
      <div className="flex items-center gap-1">
        {hasChildren ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={label}
            onClick={() => onToggle(node.id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" && !expanded) {
                event.preventDefault()
                onToggle(node.id)
              } else if (event.key === "ArrowLeft" && expanded) {
                event.preventDefault()
                onToggle(node.id)
              }
            }}
            className="justify-start gap-1 px-2"
          >
            <ChevronRight
              className={`size-4 shrink-0 transition-transform rtl:rotate-180 ${
                expanded ? "rotate-90 rtl:-rotate-90" : ""
              }`}
              aria-hidden
            />
            <span className="text-start font-medium text-foreground">
              {node.label}
            </span>
          </Button>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-sm text-foreground">
            <span className="size-4 shrink-0" aria-hidden />
            <span className="font-medium">{node.label}</span>
          </span>
        )}
        {node.secondary ? (
          <span className="text-xs text-muted-foreground">
            {node.secondary}
          </span>
        ) : null}
      </div>
      {hasChildren && expanded ? (
        <ul
          role="group"
          className="ms-6 flex flex-col gap-1 border-s border-border ps-3"
        >
          {node.children.map((child) => (
            <OrgTreeNodeItem
              key={child.id}
              node={child}
              copy={copy}
              level={level + 1}
              expandedIds={expandedIds}
              onToggle={onToggle}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}
