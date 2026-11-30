import { MODULE_LIST } from "../modules/index.js";
const logged = MODULE_LIST.filter((m) => m.events.length > 0);
export const ACTIVITY_LOG_RESOURCES = logged.map((m) => m.key);
export const ACTIVITY_LOG_ACTIONS = logged.flatMap((m) => m.events.map((event) => `${m.key}.${event}`));
/** `ActivityLogResource.ORGANIZATION_USER === "organization_user"` */
export const ActivityLogResource = Object.fromEntries(ACTIVITY_LOG_RESOURCES.map((r) => [r.toUpperCase(), r]));
/** `ActivityLogAction.ORGANIZATION_USER_JOINED === "organization_user.joined"` */
export const ActivityLogAction = Object.fromEntries(ACTIVITY_LOG_ACTIONS.map((a) => [a.replace(".", "_").toUpperCase(), a]));
export const ACTIVITY_LOG_DEFAULT_PAGE_SIZE = 20;
export const ACTIVITY_LOG_MAX_PAGE_SIZE = 100;
