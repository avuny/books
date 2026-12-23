import type { ReactNode } from "react"

/**
 * A settings form reads at a bounded width. At 1440 the admin stretched a form across the viewport,
 * which turned a one-line input into a box wider than most paragraphs anyone types into it and an
 * en/ar pair into something like 1300px across (#1007). One container so the next settings screen
 * inherits the width instead of repeating a max-width and getting it wrong.
 *
 * Below `md` the viewport is already narrower than the column, so the width does nothing there.
 * Spacing stays with the caller: this owns the width, not the rhythm.
 */
export function FormColumn({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={
        className ? `w-full max-w-[760px] ${className}` : "w-full max-w-[760px]"
      }
    >
      {children}
    </div>
  )
}
