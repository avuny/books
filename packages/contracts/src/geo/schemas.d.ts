import { z } from "@avuny/zod";
export declare const CountryCodeSchema: z.ZodString;
export declare const CurrencyCodeSchema: z.ZodString;
export declare const CountryDtoSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    native: z.ZodNullable<z.ZodString>;
    phoneCode: z.ZodNullable<z.ZodString>;
    currencyCode: z.ZodNullable<z.ZodString>;
    emoji: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type CountryDto = z.infer<typeof CountryDtoSchema>;
export declare const CountryDetailDtoSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    native: z.ZodNullable<z.ZodString>;
    phoneCode: z.ZodNullable<z.ZodString>;
    currencyCode: z.ZodNullable<z.ZodString>;
    emoji: z.ZodNullable<z.ZodString>;
    iso3: z.ZodNullable<z.ZodString>;
    numericCode: z.ZodNullable<z.ZodString>;
    capital: z.ZodNullable<z.ZodString>;
    tld: z.ZodNullable<z.ZodString>;
    region: z.ZodNullable<z.ZodString>;
    subregion: z.ZodNullable<z.ZodString>;
    timezones: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type CountryDetailDto = z.infer<typeof CountryDetailDtoSchema>;
export declare const StateDtoSchema: z.ZodObject<{
    id: z.ZodString;
    countryCode: z.ZodString;
    name: z.ZodString;
    native: z.ZodNullable<z.ZodString>;
    code: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type StateDto = z.infer<typeof StateDtoSchema>;
export declare const CurrencyDtoSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    symbol: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type CurrencyDto = z.infer<typeof CurrencyDtoSchema>;
export declare const TimezoneDtoSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>;
export type TimezoneDto = z.infer<typeof TimezoneDtoSchema>;
export declare const CountryListResponseSchema: z.ZodArray<z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    native: z.ZodNullable<z.ZodString>;
    phoneCode: z.ZodNullable<z.ZodString>;
    currencyCode: z.ZodNullable<z.ZodString>;
    emoji: z.ZodNullable<z.ZodString>;
}, z.core.$strip>>;
export type CountryListResponse = z.infer<typeof CountryListResponseSchema>;
export declare const StateListResponseSchema: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    countryCode: z.ZodString;
    name: z.ZodString;
    native: z.ZodNullable<z.ZodString>;
    code: z.ZodNullable<z.ZodString>;
}, z.core.$strip>>;
export type StateListResponse = z.infer<typeof StateListResponseSchema>;
export declare const CurrencyListResponseSchema: z.ZodArray<z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    symbol: z.ZodNullable<z.ZodString>;
}, z.core.$strip>>;
export type CurrencyListResponse = z.infer<typeof CurrencyListResponseSchema>;
export declare const TimezoneListResponseSchema: z.ZodArray<z.ZodObject<{
    name: z.ZodString;
}, z.core.$strip>>;
export type TimezoneListResponse = z.infer<typeof TimezoneListResponseSchema>;
export declare const CountryListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type CountryListQuery = z.infer<typeof CountryListQuerySchema>;
export declare const StateListQuerySchema: z.ZodObject<{
    countryCode: z.ZodOptional<z.ZodString>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type StateListQuery = z.infer<typeof StateListQuerySchema>;
export declare const CurrencyListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type CurrencyListQuery = z.infer<typeof CurrencyListQuerySchema>;
export declare const TimezoneListQuerySchema: z.ZodObject<{
    countryCode: z.ZodOptional<z.ZodString>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type TimezoneListQuery = z.infer<typeof TimezoneListQuerySchema>;
//# sourceMappingURL=schemas.d.ts.map