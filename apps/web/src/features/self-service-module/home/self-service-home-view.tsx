import type { ReactNode } from "react"

import type { MeHomeDto } from "../types.js"

export type SelfServiceHomeViewCopy = {
  title: string
  description: string
  unlinkedTitle: string
  unlinkedDescription: string
}

export type SelfServiceHomeViewProps = {
  copy: SelfServiceHomeViewCopy
  home: MeHomeDto
  /** Section containers, rendered by the page container only for sections the home says are present. */
  profile: ReactNode
  leave: ReactNode
  attendance: ReactNode
  expenses: ReactNode
  changeRequests: ReactNode
}

// Pure view: copy + home data only. No i18n, API, auth or navigation
// knowledge. A section slot renders nothing when the page container
// passes null for it (owning module not effective, R2).
export function SelfServiceHomeView({
  copy,
  home,
  profile,
  leave,
  attendance,
  expenses,
  changeRequests,
}: SelfServiceHomeViewProps) {
  if (!home.linked) {
    return (
      <div className="flex flex-col gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">
            {copy.title}
          </h1>
          <p className="text-sm text-muted-foreground">{copy.description}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-base font-semibold text-foreground">
            {copy.unlinkedTitle}
          </h2>
          <p className="text-sm text-muted-foreground">
            {copy.unlinkedDescription}
          </p>
        </div>
      </div>
    )
  }

  const name = home.employee
    ? `${home.employee.firstNameEn} ${home.employee.lastNameEn}`
    : null

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {copy.title}
        </h1>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
        {name ? (
          <p className="text-sm font-medium text-foreground">{name}</p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {profile}
        {leave}
        {attendance}
        {expenses}
        {changeRequests}
      </div>
    </div>
  )
}
