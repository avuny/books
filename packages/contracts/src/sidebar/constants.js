import { camel, MODULE_LIST, SIDEBAR_GROUPS, } from "../modules/index.js";
/** The whole sidebar, in display order. The seed, the column types and the labels all read this. */
export const SIDEBAR_TREE = Object.entries(SIDEBAR_GROUPS).map(([name, group]) => ({
    name: name,
    label: group.label,
    icon: group.icon,
    options: MODULE_LIST.flatMap(({ key, spec, permissionKeys }) => spec.sidebar?.group === name
        ? [
            {
                name: camel(key),
                label: spec.sidebar.label,
                icon: spec.sidebar.icon,
                path: spec.sidebar.path,
                permissionKeys: permissionKeys,
            },
        ]
        : []),
}));
/** Values (and, through the same-named types, the column types) of the sidebar tables' `name`. */
export const SidebarHeadingType = SIDEBAR_TREE.map((h) => h.name);
export const SidebarOptionName = SIDEBAR_TREE.flatMap((h) => h.options.map((o) => o.name));
