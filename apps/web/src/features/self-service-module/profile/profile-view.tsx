import { formatDateOnly } from "@/lib/format-date"
import type { MeProfileDto } from "../types.js"

export type ProfileViewCopy = {
  fields: {
    code: string
    name: string
    hireDate: string
    status: string
  }
  statuses: Record<string, string>
  empty: string
}

export type ProfileViewProps = {
  copy: ProfileViewCopy
  profile: MeProfileDto
  /** BCP 47 locale ("en" / "ar") for formatting the hire date. */
  locale: string
}

// Pure view: copy + profile only. No sensitive fields exist on the DTO
// (masked per D-EMP-3), so none can leak here. EmployeeDto carries no
// email/phone and no position/department/branch names — only uuids —
// so the view shows code, name, hire date and status only.
export function ProfileView({ copy, profile, locale }: ProfileViewProps) {
  const employee = profile.employee
  const rows: { label: string; value: string }[] = [
    { label: copy.fields.code, value: employee.code },
    {
      label: copy.fields.name,
      value: `${employee.firstNameEn} ${employee.lastNameEn}`,
    },
    {
      label: copy.fields.hireDate,
      value: formatDateOnly(employee.hireDate, locale),
    },
    {
      label: copy.fields.status,
      value: copy.statuses[employee.status] ?? employee.status,
    },
  ]
  return (
    <dl className="grid grid-cols-1 gap-2 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="text-right font-medium text-foreground">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
