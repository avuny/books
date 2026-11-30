import type { PermissionKey } from "../role/permission-catalog.js";
import { type Camel, type Localized, type SidebarGroup, type SidebarModuleKey } from "../modules/index.js";
export type SidebarHeadingType = SidebarGroup;
/** "organization_user" -> "organizationUser" */
export type SidebarOptionName = Camel<SidebarModuleKey>;
export interface SidebarTreeOption {
    name: SidebarOptionName;
    label: Localized;
    /** Icon key understood by the web app (lucide names). */
    icon: string;
    /** Org-relative path; the web app prefixes it with the active organization. */
    path: string;
    /**
     * The option is visible to anyone holding AT LEAST ONE of these (every grantable action
     * of its module).
     */
    permissionKeys: readonly PermissionKey[];
}
export interface SidebarTreeHeading {
    name: SidebarHeadingType;
    label: Localized;
    icon: string;
    options: readonly SidebarTreeOption[];
}
/** The whole sidebar, in display order. The seed, the column types and the labels all read this. */
export declare const SIDEBAR_TREE: readonly SidebarTreeHeading[];
/** Values (and, through the same-named types, the column types) of the sidebar tables' `name`. */
export declare const SidebarHeadingType: [SidebarHeadingType, ...SidebarHeadingType[]];
export declare const SidebarOptionName: [SidebarOptionName, ...SidebarOptionName[]];
//# sourceMappingURL=constants.d.ts.map