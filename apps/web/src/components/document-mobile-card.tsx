import type { ReactNode } from "react"

import { cn } from "@workspace/ui/lib/utils"

export interface DocumentMobileCardField {
  label: string
  value: ReactNode
  /** Let a long value use the full card width instead of half of it. */
  wide?: boolean
}

export interface DocumentMobileCardProps {
  /** The document number: the first thing a reader looks for, so it is never clipped. */
  title: ReactNode
  /** Usually the party. */
  subtitle?: ReactNode
  /** Usually a status badge. */
  badge?: ReactNode
  fields: DocumentMobileCardField[]
  /** The row's actions, under the fields so they never squeeze the title. */
  actions?: ReactNode
  onClick?: () => void
}

/**
 * One document row as a card on a phone (#2173).
 *
 * Written once and shared by the five sales document lists rather than five times, because five
 * copies of a card drift apart: one keeps truncating a value the others wrap, and the difference
 * is only visible on a phone. The block card `DataTableMobileCard` was the first attempt and the
 * frame at 390px showed why it is the wrong container here - its field grid truncates, so a money
 * value read `EGP 98,...`, and its action slot sits beside the title, so three buttons cut the
 * document number to `INV-2026-01...`. Nothing here truncates: values wrap, and the actions get
 * their own row under the fields.
 *
 * Arabic is checked as its own case, not as a mirror of the English one: a truncated value in RTL
 * shows its ellipsis at the start, which reads as a number with something in front of it rather
 * than as a clipped one, so no field is allowed to clip in either direction.
 */
export function DocumentMobileCard({
  title,
  subtitle,
  badge,
  fields,
  actions,
  onClick,
}: DocumentMobileCardProps) {
  return (
    <div
      className={cn(
        "space-y-3 p-4",
        onClick && "cursor-pointer active:bg-muted/60"
      )}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="text-sm font-medium break-words text-foreground">
            {title}
          </div>
          {subtitle ? (
            <div className="text-xs break-words text-muted-foreground">
              {subtitle}
            </div>
          ) : null}
        </div>
        {badge ? <div className="shrink-0">{badge}</div> : null}
      </div>

      {fields.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {fields.map((field) => (
            <div
              key={field.label}
              className={cn("min-w-0", field.wide && "col-span-2")}
            >
              <dt className="text-xs text-muted-foreground">{field.label}</dt>
              <dd className="break-words text-foreground">{field.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {actions ? (
        <div className="border-t border-border pt-3">
          {/* The row sizes to its content (#2173): a single action sits in a row the height of
              that action instead of stretching across an empty band. One rule for every card -
              the alternative, a second mode for cards with one action, is how five shared cards
              turn back into five behaviours. */}
          <div className="flex w-fit flex-wrap items-center gap-2">
            {actions}
          </div>
        </div>
      ) : null}
    </div>
  )
}
