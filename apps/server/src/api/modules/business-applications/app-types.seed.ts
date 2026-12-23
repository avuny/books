import { eq, isNull, and } from "drizzle-orm"
import {
  APP_TYPE_ERP_KEY,
  APP_TYPE_SEEDS,
  BA_GENERAL_BUSINESS_KEY,
} from "@avuny/contracts/platform-admin"
import { appTypes, businessApplications, type DB, type Tx } from "@avuny/db"

/**
 * The app types a deploy creates: ERP, GYM and Dental (#1772).
 *
 * Idempotent, and it never overwrites an admin's work: a type that exists keeps its names even if the
 * seed's differ, because the admin owns the wording and a deploy that renamed a live category would
 * be a silent edit of configuration. Adding a fourth type is an admin action, not a seed change.
 *
 * **It classifies no organisation.** The organisations that existed before the type did stay null
 * until the backfill runs with its own dry run and its own go; null means "not classified yet", which
 * is the honest value for them. What it does classify is the seeded application: General Business is
 * the ERP application, and leaving it untyped would leave the picker unable to offer it to an ERP
 * organisation.
 */
export interface AppTypeSeedSummary {
  /** `created` when at least one type was written, `unchanged` when every type already existed. */
  status: "created" | "unchanged"
  created: number
  /** General Business classified as ERP on this run, false when it already was. */
  classifiedGeneralBusiness: boolean
}

export async function seedAppTypes(
  db: DB | Tx,
  /**
   * The application to classify as ERP. Defaults to the seeded General Business application; a test
   * passes its own key so it can prove both orders without touching rows another file owns.
   */
  { applicationKey = BA_GENERAL_BUSINESS_KEY }: { applicationKey?: string } = {}
): Promise<AppTypeSeedSummary> {
  let created = 0
  for (const seed of APP_TYPE_SEEDS) {
    const [existing] = await db
      .select({ id: appTypes.id })
      .from(appTypes)
      .where(eq(appTypes.key, seed.key))
    if (existing) continue
    await db.insert(appTypes).values({
      key: seed.key,
      nameEn: seed.nameEn,
      nameAr: seed.nameAr,
      // Dual-write (#2073): the seed definition carries the map shape.
      nameTranslations: { ...seed.nameTranslations },
    })
    created += 1
  }

  const [erp] = await db
    .select({ id: appTypes.id })
    .from(appTypes)
    .where(eq(appTypes.key, APP_TYPE_ERP_KEY))
  let classifiedGeneralBusiness = false
  if (erp) {
    const classified = await db
      .update(businessApplications)
      .set({ appTypeId: erp.id })
      .where(
        and(
          eq(businessApplications.key, applicationKey),
          isNull(businessApplications.appTypeId)
        )
      )
      .returning({ id: businessApplications.id })
    classifiedGeneralBusiness = classified.length > 0
  }

  return {
    status: created > 0 ? "created" : "unchanged",
    created,
    classifiedGeneralBusiness,
  }
}
