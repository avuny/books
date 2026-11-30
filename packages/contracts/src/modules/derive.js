import { MODULES } from "./registry.js";
export const hyphenate = (s) => s.replace(/_/g, "-");
export const camel = (s) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
const specs = MODULES;
/** The registry as plain data. The typed views live next to their consumers. */
export const MODULE_LIST = Object.keys(specs).map((key) => {
    const actions = Object.values(specs[key].actions);
    const permissions = Object.entries(specs[key].actions)
        .filter(([, a]) => a.permission)
        .map(([name]) => name);
    return {
        key,
        spec: specs[key],
        permissions,
        permissionKeys: permissions.map((a) => `${a}:${hyphenate(key)}`),
        events: actions.flatMap((a) => (a.event ? [a.event] : [])),
    };
});
