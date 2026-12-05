/**
 * Pure sidebar → More-section grouping. RN-free so vitest can test it
 * without React Native mocks.
 *
 * Source of truth: the server's sidebar response (`GET
 * /sidebar/{orgId}/sidebar`, `SidebarDto` from `@avuny/contracts/sidebar`).
 * The response already carries its own headings — the seven registry groups
 * (`SIDEBAR_GROUPS` in `packages/contracts/src/modules/registry.ts`:
 * `users`, `sales`, `crm`, `hr`, `purchases`, `inventory`, `accounting`), each
 * with the server-localised heading label and the permission- +
 * module-filtered options, in display order. Nothing is invented here:
 * a module appears only if the sidebar returned it, and the map below
 * only re-buckets the server's seven headings into the brief's five
 * sections — it never adds a module.
 *
 * Heading → section map (from the registry's module list):
 * - `sales` + `crm` + `purchases` → Business (customers/vendors, CRM,
 *   sales, purchases). The `customer` option (path `/customers`) sits in
 *   the `sales` group and `vendor` in `purchases`; both land in Business.
 * - `inventory` → Inventory (items, categories, units, warehouses,
 *   stock movements, adjustments, transfers, assemblies).
 * - `accounting` → Finance. The registry has a single `accounting`
 *   option ("Accounting"); banking/cash, chart of accounts, journals,
 *   expenses and reports are all inside it on the server. The
 *   launcher shows the `accounting` row (→ chart of accounts) plus
 *   the three orphan accounting screens as sub-rows (banking,
 *   journal entries, reports) — synthesised by `./lib/launcher.ts`,
 *   not by this grouping.
 * - `users` → Administration (Roles, Members, Organization invitations).
 *   Organisation settings / preferences / subscription have no sidebar
 *   option in the registry, so they do not appear.
 * - `peopleOperations` is fed by the `hr` heading. The heading exists
 *   in the registry, but no HR module has a sidebar entry yet, so the
 *   server returns no `hr` heading today and the section stays empty
 *   (and therefore hidden) until one ships.
 *
 * Within a section, options keep the sidebar response order (the
 * server's display order). Sections render in `MORE_SECTION_ORDER`,
 * and empty sections are omitted — never rendered with a fake row.
 */
import type {
  SidebarDto,
  SidebarHeadingType,
} from '@avuny/contracts/sidebar';
import type { MoreModuleRow, MoreSection, MoreSectionId } from '../types';

/** Display order of the brief's sections. */
export const MORE_SECTION_ORDER: readonly MoreSectionId[] = [
  'business',
  'inventory',
  'finance',
  'peopleOperations',
  'administration',
];

/**
 * Server sidebar heading → brief section. Exhaustive over
 * `SidebarHeadingType`: a new server group is a type error here until
 * the brief's sections cover it. (A genuinely unknown heading could
 * not reach this code today anyway — `normalizeSidebar` validates the
 * response against `SidebarDtoSchema`, whose heading enum rejects it.)
 */
export const SIDEBAR_HEADING_TO_MORE_SECTION: Record<
  SidebarHeadingType,
  MoreSectionId
> = {
  users: 'administration',
  sales: 'business',
  crm: 'business',
  hr: 'peopleOperations',
  purchases: 'business',
  inventory: 'inventory',
  accounting: 'finance',
};

/**
 * Bucket the sidebar response into the brief's sections. Only options
 * the server returned appear; only non-empty sections are returned.
 */
export function groupSidebar(sidebar: SidebarDto): MoreSection[] {
  const bySection = new Map<MoreSectionId, MoreModuleRow[]>();
  for (const heading of sidebar) {
    const sectionId = SIDEBAR_HEADING_TO_MORE_SECTION[heading.name];
    if (!sectionId) continue;
    const rows = bySection.get(sectionId) ?? [];
    for (const option of heading.options) {
      rows.push({
        key: option.name,
        label: option.label,
        path: option.path,
        icon: option.icon,
      });
    }
    bySection.set(sectionId, rows);
  }
  return MORE_SECTION_ORDER.flatMap((id) => {
    const modules = bySection.get(id);
    return modules && modules.length > 0 ? [{ id, modules }] : [];
  });
}
