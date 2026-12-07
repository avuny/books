import { and, asc, eq, isNull } from "drizzle-orm"
import {
  organizationPaymentMethods,
  paymentMethodDefinitions,
  type DB,
  type NewOrganizationPaymentMethod,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"

export function createPaymentMethodRepository({ db }: { db: DB }) {
  const ex = (conn?: DB | Tx) => conn ?? db

  return {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /** Pack definitions (global reference data). `countryCode` undefined = every pack; null = generic only. */
    async listDefinitions(countryCode?: string | null, conn?: DB | Tx) {
      const query = ex(conn).select().from(paymentMethodDefinitions)
      const rows = await (countryCode === undefined
        ? query.where(eq(paymentMethodDefinitions.isActive, true))
        : countryCode === null
          ? query.where(
              and(
                isNull(paymentMethodDefinitions.countryCode),
                eq(paymentMethodDefinitions.isActive, true),
              ),
            )
          : query.where(
              and(
                eq(paymentMethodDefinitions.countryCode, countryCode),
                eq(paymentMethodDefinitions.isActive, true),
              ),
            ))
      return rows.sort((a, b) => a.methodKey.localeCompare(b.methodKey))
    },

    async findDefinition(countryCode: string | null, methodKey: string, conn?: DB | Tx) {
      const [row] = await ex(conn)
        .select()
        .from(paymentMethodDefinitions)
        .where(
          and(
            countryCode === null
              ? isNull(paymentMethodDefinitions.countryCode)
              : eq(paymentMethodDefinitions.countryCode, countryCode),
            eq(paymentMethodDefinitions.methodKey, methodKey),
          ),
        )
        .limit(1)
      return row ?? null
    },

    async listOrgMethods(orgId: string, conn?: DB | Tx) {
      return ex(conn)
        .select()
        .from(organizationPaymentMethods)
        .where(eq(organizationPaymentMethods.orgId, orgId))
        .orderBy(asc(organizationPaymentMethods.methodKey))
    },

    async findOrgMethod(orgId: string, methodKey: string, conn?: DB | Tx) {
      const [row] = await ex(conn)
        .select()
        .from(organizationPaymentMethods)
        .where(
          and(
            eq(organizationPaymentMethods.orgId, orgId),
            eq(organizationPaymentMethods.methodKey, methodKey),
          ),
        )
        .limit(1)
      return row ?? null
    },

    async insertOrgMethod(
      orgId: string,
      values: Omit<NewOrganizationPaymentMethod, "orgId" | "id">,
      conn?: DB | Tx,
    ) {
      try {
        const [row] = await ex(conn)
          .insert(organizationPaymentMethods)
          .values({ ...values, orgId })
          .returning()
        if (!row) throw new Error("Payment method insert returned no row")
        return { ok: true as const, row }
      } catch (err) {
        if (isUniqueViolation(err, "ux_organization_payment_method_org_key")) {
          return { ok: false as const, reason: "key_taken" as const }
        }
        throw err
      }
    },

    async updateOrgMethod(
      orgId: string,
      methodKey: string,
      patch: Partial<
        Omit<NewOrganizationPaymentMethod, "orgId" | "id" | "methodKey" | "isCustom">
      >,
      conn?: DB | Tx,
    ) {
      const [row] = await ex(conn)
        .update(organizationPaymentMethods)
        .set({ ...patch, updatedAt: new Date() })
        .where(
          and(
            eq(organizationPaymentMethods.orgId, orgId),
            eq(organizationPaymentMethods.methodKey, methodKey),
          ),
        )
        .returning()
      return row ?? null
    },
  }
}
