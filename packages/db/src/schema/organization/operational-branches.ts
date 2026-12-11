import { sql } from "drizzle-orm"
import { boolean, check, index, pgTable, text, unique, uniqueIndex } from "drizzle-orm/pg-core"
import {
    OPERATIONAL_BRANCH_ADDRESS_LINE_MAX_LENGTH,
    OPERATIONAL_BRANCH_CITY_MAX_LENGTH,
    OPERATIONAL_BRANCH_CODE_MAX_LENGTH,
    OPERATIONAL_BRANCH_CODE_MIN_LENGTH,
    OPERATIONAL_BRANCH_CONTACT_EMAIL_MAX_LENGTH,
    OPERATIONAL_BRANCH_CONTACT_NAME_MAX_LENGTH,
    OPERATIONAL_BRANCH_CONTACT_PHONE_MAX_LENGTH,
    OPERATIONAL_BRANCH_COUNTRY_CODE_LENGTH,
    OPERATIONAL_BRANCH_NAME_MAX_LENGTH,
    OPERATIONAL_BRANCH_NAME_MIN_LENGTH,
    OPERATIONAL_BRANCH_POSTAL_CODE_MAX_LENGTH,
    OPERATIONAL_BRANCH_REGION_MAX_LENGTH,
    OPERATIONAL_BRANCH_STATUSES,
    OPERATIONAL_BRANCH_STATUS_ACTIVE,
    OPERATIONAL_BRANCH_TYPES,
} from "@avuny/contracts/operational-branch"
import { lengthBetween, pk, timestamps } from "../_helpers.js"
import { orgRef } from "./organizations.js"

const sqlList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "))
const sqlNum = (n: number) => sql.raw(String(n))

/**
 * OPERATIONAL_BRANCHES: the organization's branch master (#658, phase B1).
 *
 * A branch is an organization-level unit of operation. B1 ships the master only: no warehouse,
 * register, document or session references a branch yet (B2 to B7 add those), so nothing here
 * changes stock, cost or posting behaviour, and an organization that never creates a second branch
 * keeps working exactly as before.
 *
 * Integrity:
 *  - ux_operational_branch_org_id (org_id, id) is the composite FK target for later phases.
 *  - ux_operational_branch_org_code (org_id, lower(code)) makes the code unique per organization,
 *    case-insensitively; the code is client-supplied and stored uppercase by the service.
 *  - ux_operational_branch_org_default (org_id) WHERE is_default enforces exactly one default
 *    branch per organization at the database, not only in the service.
 *  - status and type are text + a CHECK built from the contracts constants (hr_branches does the
 *    same): the values are closed lists, and a migration that adds one changes the constant and the
 *    check together.
 *  - Deactivation is the normal end state; there is no soft delete in B1 and no cascade from the
 *    organization beyond the existing org delete rule.
 */
export const operationalBranches = pgTable(
    "operational_branches",
    {
        id: pk(),
        orgId: orgRef(),
        code: text("code").notNull(),
        nameEn: text("name_en").notNull(),
        nameAr: text("name_ar").notNull(),
        type: text("type").notNull().default("store"),
        status: text("status").notNull().default(OPERATIONAL_BRANCH_STATUS_ACTIVE),
        isDefault: boolean("is_default").notNull().default(false),
        addressLine: text("address_line"),
        city: text("city"),
        region: text("region"),
        postalCode: text("postal_code"),
        countryCode: text("country_code"),
        contactName: text("contact_name"),
        contactPhone: text("contact_phone"),
        contactEmail: text("contact_email"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_operational_branch_org_id").on(t.orgId, t.id),
        uniqueIndex("ux_operational_branch_org_code").on(t.orgId, sql`lower(${t.code})`),
        uniqueIndex("ux_operational_branch_org_default").on(t.orgId).where(sql`${t.isDefault}`),
        index("ix_operational_branch_org_status").on(t.orgId, t.status),
        index("ix_operational_branch_org_created").on(t.orgId, t.createdAt),
        check(
            "ck_operational_branch_code_len",
            lengthBetween(t.code, OPERATIONAL_BRANCH_CODE_MIN_LENGTH, OPERATIONAL_BRANCH_CODE_MAX_LENGTH)
        ),
        check("ck_operational_branch_code_fmt", sql`${t.code} = upper(${t.code}) and position('/' in ${t.code}) = 0`),
        check(
            "ck_operational_branch_name_len",
            sql`${lengthBetween(t.nameEn, OPERATIONAL_BRANCH_NAME_MIN_LENGTH, OPERATIONAL_BRANCH_NAME_MAX_LENGTH)}
                and ${lengthBetween(t.nameAr, OPERATIONAL_BRANCH_NAME_MIN_LENGTH, OPERATIONAL_BRANCH_NAME_MAX_LENGTH)}`
        ),
        check("ck_operational_branch_type", sql`${t.type} IN (${sqlList(OPERATIONAL_BRANCH_TYPES)})`),
        check("ck_operational_branch_status", sql`${t.status} IN (${sqlList(OPERATIONAL_BRANCH_STATUSES)})`),
        check(
            "ck_operational_branch_address_len",
            sql`(${t.addressLine} is null or char_length(${t.addressLine}) <= ${sqlNum(OPERATIONAL_BRANCH_ADDRESS_LINE_MAX_LENGTH)})
                and (${t.city} is null or char_length(${t.city}) <= ${sqlNum(OPERATIONAL_BRANCH_CITY_MAX_LENGTH)})
                and (${t.region} is null or char_length(${t.region}) <= ${sqlNum(OPERATIONAL_BRANCH_REGION_MAX_LENGTH)})
                and (${t.postalCode} is null or char_length(${t.postalCode}) <= ${sqlNum(OPERATIONAL_BRANCH_POSTAL_CODE_MAX_LENGTH)})`
        ),
        check(
            "ck_operational_branch_country_code",
            sql`${t.countryCode} is null or char_length(${t.countryCode}) = ${sqlNum(OPERATIONAL_BRANCH_COUNTRY_CODE_LENGTH)}`
        ),
        check(
            "ck_operational_branch_contact_len",
            sql`(${t.contactName} is null or char_length(${t.contactName}) <= ${sqlNum(OPERATIONAL_BRANCH_CONTACT_NAME_MAX_LENGTH)})
                and (${t.contactPhone} is null or char_length(${t.contactPhone}) <= ${sqlNum(OPERATIONAL_BRANCH_CONTACT_PHONE_MAX_LENGTH)})
                and (${t.contactEmail} is null or char_length(${t.contactEmail}) <= ${sqlNum(OPERATIONAL_BRANCH_CONTACT_EMAIL_MAX_LENGTH)})`
        ),
    ]
)

export type OperationalBranch = typeof operationalBranches.$inferSelect
export type NewOperationalBranch = typeof operationalBranches.$inferInsert
