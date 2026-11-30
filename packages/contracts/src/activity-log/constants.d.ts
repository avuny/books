import { type EventOf, type ModuleKey } from "../modules/index.js";
/** Modules that log at least one event. */
export type ActivityLogResource = {
    [K in ModuleKey]: [EventOf<K>] extends [never] ? never : K;
}[ModuleKey];
/** "organization.created" | "organization_user.username_changed" | ... */
export type ActivityLogAction = {
    [K in ModuleKey]: `${K}.${EventOf<K>}`;
}[ModuleKey];
export declare const ACTIVITY_LOG_RESOURCES: [ActivityLogResource, ...ActivityLogResource[]];
export declare const ACTIVITY_LOG_ACTIONS: [ActivityLogAction, ...ActivityLogAction[]];
/** "organization_user.joined" -> "ORGANIZATION_USER_JOINED" */
type ConstantName<A extends string> = A extends `${infer R}.${infer E}` ? Uppercase<`${R}_${E}`> : never;
/** `ActivityLogResource.ORGANIZATION_USER === "organization_user"` */
export declare const ActivityLogResource: { readonly [R in ActivityLogResource as Uppercase<R>]: R; };
/** `ActivityLogAction.ORGANIZATION_USER_JOINED === "organization_user.joined"` */
export declare const ActivityLogAction: { readonly [A in ActivityLogAction as ConstantName<A>]: A; };
export declare const ACTIVITY_LOG_DEFAULT_PAGE_SIZE = 20;
export declare const ACTIVITY_LOG_MAX_PAGE_SIZE = 100;
export {};
//# sourceMappingURL=constants.d.ts.map