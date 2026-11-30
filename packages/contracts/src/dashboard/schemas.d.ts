import { z } from "@avuny/zod";
export declare const DashboardOrgParamsSchema: z.ZodObject<{
    orgId: z.ZodString;
}, z.core.$strip>;
export declare const DashboardWidgetParamsSchema: z.ZodObject<{
    orgId: z.ZodString;
    widgetId: z.ZodString;
}, z.core.$strip>;
/** `from` and `to` are inclusive whole days in the organization timezone (SPEC 4). */
export declare const DashboardWidgetQuerySchema: z.ZodObject<{
    range: z.ZodDefault<z.ZodEnum<{
        custom: "custom";
        this_month: "this_month";
        last_month: "last_month";
        this_quarter: "this_quarter";
        this_year: "this_year";
        last_12_months: "last_12_months";
    }>>;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
    compare: z.ZodPipe<z.ZodDefault<z.ZodEnum<{
        true: "true";
        false: "false";
    }>>, z.ZodTransform<boolean, "true" | "false">>;
}, z.core.$strip>;
export type DashboardWidgetQuery = z.infer<typeof DashboardWidgetQuerySchema>;
export declare const DashboardLayoutItemSchema: z.ZodObject<{
    id: z.ZodEnum<{
        sales: "sales";
        purchases: "purchases";
        income: "income";
        expenses: "expenses";
        net_profit: "net_profit";
        cash_on_hand: "cash_on_hand";
        main_chart: "main_chart";
        receivables: "receivables";
        payables: "payables";
        cash_breakdown: "cash_breakdown";
        attention: "attention";
        stock_snapshot: "stock_snapshot";
        stock_value: "stock_value";
        recent_activity: "recent_activity";
    }>;
    size: z.ZodEnum<{
        kpi: "kpi";
        wide: "wide";
        half: "half";
        third: "third";
    }>;
}, z.core.$strip>;
export type DashboardLayoutItem = z.infer<typeof DashboardLayoutItemSchema>;
/** Widget ids this caller may see, in display order. Carries no numbers (SPEC 6.1). */
export declare const DashboardLayoutSchema: z.ZodObject<{
    widgets: z.ZodArray<z.ZodObject<{
        id: z.ZodEnum<{
            sales: "sales";
            purchases: "purchases";
            income: "income";
            expenses: "expenses";
            net_profit: "net_profit";
            cash_on_hand: "cash_on_hand";
            main_chart: "main_chart";
            receivables: "receivables";
            payables: "payables";
            cash_breakdown: "cash_breakdown";
            attention: "attention";
            stock_snapshot: "stock_snapshot";
            stock_value: "stock_value";
            recent_activity: "recent_activity";
        }>;
        size: z.ZodEnum<{
            kpi: "kpi";
            wide: "wide";
            half: "half";
            third: "third";
        }>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type DashboardLayout = z.infer<typeof DashboardLayoutSchema>;
/** Envelope every widget response carries. `data` is widget specific and added per phase. */
export declare const DashboardWidgetResponseSchema: z.ZodObject<{
    id: z.ZodEnum<{
        sales: "sales";
        purchases: "purchases";
        income: "income";
        expenses: "expenses";
        net_profit: "net_profit";
        cash_on_hand: "cash_on_hand";
        main_chart: "main_chart";
        receivables: "receivables";
        payables: "payables";
        cash_breakdown: "cash_breakdown";
        attention: "attention";
        stock_snapshot: "stock_snapshot";
        stock_value: "stock_value";
        recent_activity: "recent_activity";
    }>;
    scope: z.ZodEnum<{
        organization: "organization";
        partial: "partial";
    }>;
    data: z.ZodRecord<z.ZodString, z.ZodUnknown>;
}, z.core.$strip>;
export type DashboardWidgetResponse = z.infer<typeof DashboardWidgetResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map