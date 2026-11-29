import type { WidgetHandler } from "./dashboard.service.js"

/**
 * Widget handlers by id. Empty in phase 1: the permission and entitlement filter ships first, so
 * `/layout` lists nothing and every widget id answers 404 until a later phase registers its
 * handler here (P2 money widgets, P3 the rest).
 */
export const DASHBOARD_HANDLERS: Partial<Record<string, WidgetHandler>> = {}
