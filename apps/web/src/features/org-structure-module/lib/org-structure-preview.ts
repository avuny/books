import { resolveTranslation } from "@avuny/contracts"

/**
 * Display name for lists, cards and dialogs: the single `name` for
 * branches/grades, the bilingual names for departments, falling back
 * to code.
 */
export function getOrgDisplayName(
  item: {
    name?: string | null
    nameEn?: string | null
    nameAr?: string | null
    nameTranslations?: Record<string, string> | null
    code: string
  },
  locale?: string,
): string {
  const single = (item.name ?? "").trim()
  if (single) return single
  const latin = (item.nameEn ?? "").trim()
  const arabic = (item.nameAr ?? "").trim()

  // With a locale, resolve through the shared translations contract (#1946):
  // exact locale, then its language-only form, then the English base. The legacy
  // `nameAr` column is folded in as the `ar` entry so a row written before the
  // pilot still resolves. Callers that pass no locale keep the old order.
  if (locale) {
    const map = item.nameTranslations ?? (arabic ? { ar: arabic } : null)
    if (map) {
      const resolved = resolveTranslation(map, locale, latin || arabic).trim()
      if (resolved) return resolved
    }
  }

  if (latin) return latin
  if (arabic) return arabic
  return item.code
}

/** Position display name: titles, falling back to code. */
export function getPositionDisplayName(item: {
  titleEn: string | null
  titleAr: string | null
  code: string
}): string {
  const latin = (item.titleEn ?? "").trim()
  if (latin) return latin
  const arabic = (item.titleAr ?? "").trim()
  if (arabic) return arabic
  return item.code
}

/**
 * Vacancy (SPEC R3), straight from the position DTO: the backend
 * computes `vacancyCount` as planned headcount minus ACTIVE employees
 * in the position, floored at 0 (null when nothing is planned), and
 * `headcountExceeded` when ACTIVE holders exceed the plan. Headcount
 * is advice only — exceeding it warns, it never blocks hiring. The
 * web never recomputes either value from an employee count: there is
 * no `activeEmployeeCount` on the backend.
 */
export function computeVacancy(
  vacancyCount: number | null,
  headcountExceeded: boolean,
): { vacancy: number | null; exceeded: boolean } {
  return {
    vacancy: vacancyCount,
    exceeded: headcountExceeded,
  }
}

/** What a sensitive field renders as: its value, or a lock label. */
export interface SensitiveFieldDisplay {
  display: string
  masked: boolean
}

/** A value the server sent already masked (bullet/asterisk runs). */
export function isMaskedSentinel(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false
  const trimmed = value.trim()
  return trimmed.length > 0 && /^[•*·\-_]+$/.test(trimmed)
}

/**
 * Grade salary-band display. Without `read_sensitive:hr-grade` the client
 * cannot tell "masked" from "unset", and must never show a value: the
 * lock label is the safe display either way (SPEC §7, security R3;
 * D-HR-21). The band is never rendered in lists at all.
 */
export function describeSalaryBand(args: {
  /** Raw DTO values; null when unset or when the server masked them. */
  salaryBandMin: number | null | undefined
  salaryBandMax: number | null | undefined
  canReadSensitive: boolean
  /** Lock label shown when the caller may not read the band. */
  maskedLabel: string
  /** Shown when the caller may read the band but it is unset. */
  emptyLabel: string
  /** Already formatted for the current locale (minor units). */
  formatMoney: (minor: number) => string
}): SensitiveFieldDisplay {
  const {
    salaryBandMin,
    salaryBandMax,
    canReadSensitive,
    maskedLabel,
    emptyLabel,
    formatMoney,
  } = args
  if (!canReadSensitive) {
    return { display: maskedLabel, masked: true }
  }
  if (salaryBandMin == null && salaryBandMax == null) {
    return { display: emptyLabel, masked: false }
  }
  const min = salaryBandMin == null ? "—" : formatMoney(salaryBandMin)
  const max = salaryBandMax == null ? "—" : formatMoney(salaryBandMax)
  return { display: `${min} – ${max}`, masked: false }
}

/** One department with its nested children. */
export type DepartmentTreeNode<T> = T & {
  children: DepartmentTreeNode<T>[]
}

/** A flat department list, nested into a tree by parentId (roots first). */
export function buildDepartmentTree<T extends { id: string; parentId: string | null }>(
  departments: readonly T[],
): DepartmentTreeNode<T>[] {
  const byId = new Map<string, DepartmentTreeNode<T>>()
  for (const department of departments) {
    byId.set(department.id, { ...department, children: [] })
  }
  const roots: DepartmentTreeNode<T>[] = []
  for (const node of byId.values()) {
    // A missing parent (or a self-parent, which the server refuses) is
    // treated as a root so the tree never drops a row.
    const parent = node.parentId ? byId.get(node.parentId) : undefined
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}
