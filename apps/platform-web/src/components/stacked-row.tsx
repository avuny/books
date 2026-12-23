import type { ReactNode } from "react"

/**
 * One row of an admin list: what it is, the fields it holds, and the controls that act on it.
 *
 * Below `sm` the three parts stack. A phone cannot hold a key or a type name, a form button, a
 * checkbox and three icon buttons on one line, and the row used to keep its desktop line at every
 * width, so the controls ran off the right edge (#1027, #1036). From `sm` up the row is one line
 * again with the controls at the end, which is what the desktop screens already looked like.
 *
 * `leading` stays a group rather than a single node because a row's identity is often two things
 * (an index and a type, a key and its status) that must not be separated by a wrap.
 */
export function StackedRow({
  leading,
  children,
  controls,
  className,
}: {
  leading: ReactNode
  /** The row's fields. Omit when the row only labels something and acts on it. */
  children?: ReactNode
  controls: ReactNode
  className?: string
}) {
  return (
    <div
      className={[
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3",
        className ?? "",
      ]
        .join(" ")
        .trim()}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
        {leading}
      </div>
      {children ? <div className="min-w-0 sm:flex-1">{children}</div> : null}
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:flex-nowrap">
        {controls}
      </div>
    </div>
  )
}
