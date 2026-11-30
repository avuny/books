import { z } from "@avuny/zod";
/**
 * Payment gateways screen (A5-04, decision Q25). Gateways are data: enabled per environment, for
 * which countries and currencies, in what order. Credentials are never stored or returned: only the
 * name of the Worker secret (`secretRef`) and whether it is configured (PA-R11).
 */
export declare const PaymentProviderErrorCode: {
    readonly PROVIDER_NOT_FOUND: "PROVIDER_NOT_FOUND";
    readonly PROVIDER_EXISTS: "PROVIDER_EXISTS";
};
export type PaymentProviderErrorCode = (typeof PaymentProviderErrorCode)[keyof typeof PaymentProviderErrorCode];
export declare const PAYMENT_PROVIDER_ENVIRONMENTS: readonly ["test", "live"];
export declare const PaymentProviderSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    environment: z.ZodEnum<{
        test: "test";
        live: "live";
    }>;
    isEnabled: z.ZodBoolean;
    sort: z.ZodNumber;
    countries: z.ZodArray<z.ZodString>;
    currencies: z.ZodArray<z.ZodString>;
    secretRef: z.ZodNullable<z.ZodString>;
    secretStatus: z.ZodEnum<{
        missing: "missing";
        configured: "configured";
    }>;
    config: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;
export declare const PaymentProviderListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        environment: z.ZodEnum<{
            test: "test";
            live: "live";
        }>;
        isEnabled: z.ZodBoolean;
        sort: z.ZodNumber;
        countries: z.ZodArray<z.ZodString>;
        currencies: z.ZodArray<z.ZodString>;
        secretRef: z.ZodNullable<z.ZodString>;
        secretStatus: z.ZodEnum<{
            missing: "missing";
            configured: "configured";
        }>;
        config: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PaymentProviderList = z.infer<typeof PaymentProviderListSchema>;
export declare const PaymentProviderParamsSchema: z.ZodObject<{
    providerId: z.ZodString;
}, z.core.$strip>;
export declare const CreatePaymentProviderSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    environment: z.ZodDefault<z.ZodEnum<{
        test: "test";
        live: "live";
    }>>;
    sort: z.ZodDefault<z.ZodNumber>;
    countries: z.ZodDefault<z.ZodArray<z.ZodString>>;
    currencies: z.ZodDefault<z.ZodArray<z.ZodString>>;
    secretRef: z.ZodDefault<z.ZodNullable<z.ZodString>>;
    config: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
export type CreatePaymentProvider = z.infer<typeof CreatePaymentProviderSchema>;
export declare const UpdatePaymentProviderSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    isEnabled: z.ZodOptional<z.ZodBoolean>;
    sort: z.ZodOptional<z.ZodNumber>;
    countries: z.ZodOptional<z.ZodArray<z.ZodString>>;
    currencies: z.ZodOptional<z.ZodArray<z.ZodString>>;
    secretRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    config: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    reason: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type UpdatePaymentProvider = z.infer<typeof UpdatePaymentProviderSchema>;
//# sourceMappingURL=payment-providers.d.ts.map