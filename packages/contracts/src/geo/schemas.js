import { z } from "@avuny/zod";
import { COUNTRY_CODE_LENGTH, CURRENCY_CODE_LENGTH, COUNTRY_CODE_REGEX, CURRENCY_CODE_REGEX, } from "./constants.js";
// ── Identifiers & Codes ─────────────────────────────────────────────────────
export const CountryCodeSchema = z
    .string()
    .length(COUNTRY_CODE_LENGTH)
    .regex(COUNTRY_CODE_REGEX, "Country code must be 2 uppercase ISO letters");
export const CurrencyCodeSchema = z
    .string()
    .length(CURRENCY_CODE_LENGTH)
    .regex(CURRENCY_CODE_REGEX, "Currency code must be 3 uppercase ISO letters");
// ── DTOs ───────────────────────────────────────────────────────────────────
export const CountryDtoSchema = z.object({
    code: z.string().length(COUNTRY_CODE_LENGTH),
    name: z.string(),
    native: z.string().nullable(),
    phoneCode: z.string().nullable(),
    currencyCode: z.string().nullable(),
    emoji: z.string().nullable(),
});
export const CountryDetailDtoSchema = CountryDtoSchema.extend({
    iso3: z.string().nullable(),
    numericCode: z.string().nullable(),
    capital: z.string().nullable(),
    tld: z.string().nullable(),
    region: z.string().nullable(),
    subregion: z.string().nullable(),
    timezones: z.array(z.string()),
});
export const StateDtoSchema = z.object({
    id: z.string().uuid(),
    countryCode: z.string().length(COUNTRY_CODE_LENGTH),
    name: z.string(),
    native: z.string().nullable(),
    code: z.string().nullable(),
});
export const CurrencyDtoSchema = z.object({
    code: z.string().length(CURRENCY_CODE_LENGTH),
    name: z.string(),
    symbol: z.string().nullable(),
});
export const TimezoneDtoSchema = z.object({
    name: z.string(),
});
// ── List Responses ──────────────────────────────────────────────────────────
export const CountryListResponseSchema = z.array(CountryDtoSchema);
export const StateListResponseSchema = z.array(StateDtoSchema);
export const CurrencyListResponseSchema = z.array(CurrencyDtoSchema);
export const TimezoneListResponseSchema = z.array(TimezoneDtoSchema);
// ── Query Schemas ───────────────────────────────────────────────────────────
export const CountryListQuerySchema = z.object({
    search: z.string().optional(),
});
export const StateListQuerySchema = z.object({
    countryCode: z.string().length(COUNTRY_CODE_LENGTH).optional(),
    search: z.string().optional(),
});
export const CurrencyListQuerySchema = z.object({
    search: z.string().optional(),
});
export const TimezoneListQuerySchema = z.object({
    countryCode: z.string().length(COUNTRY_CODE_LENGTH).optional(),
    search: z.string().optional(),
});
