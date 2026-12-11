import { and, eq, sql } from "drizzle-orm"
import { OPERATIONAL_BRANCH_MAIN_CODE, OPERATIONAL_BRANCH_STATUS_ACTIVE } from "@avuny/contracts"
import { operationalBranches, type Tx } from "@avuny/db"

/**
 * The branch every new organization starts with (B1-PLAN section 6). MAIN is the code the system
 * owns: users cannot create or take it, and the branch it names cannot be deleted, so a one-branch
 * organization never has to configure anything and B2 has something to attach its warehouse to.
 *
 * The type is descriptive only (OD-9) and the owner can change it; MAIN is a store by default because
 * that is what most organizations are.
 */
export const MAIN_BRANCH = {
  code: OPERATIONAL_BRANCH_MAIN_CODE,
  nameEn: "Main branch",
  nameAr: "الفرع الرئيسي",
  type: "store",
} as const

/**
 * Creates the MAIN branch of an organization.
 * INTERNAL: no actor and no permission check; call it from the organization create service inside
 * the same transaction that inserts the organization, so a failure rolls everything back.
 * Idempotent: a second run finds MAIN and leaves it alone, and an organization that already has a
 * default keeps it. A MAIN a user created earlier is never rewritten into a system-owned row: the
 * insert does nothing when the code is taken, exactly like seedInventoryDefaults for warehouse codes.
 */
export async function seedOperationalBranchDefaults(tx: Tx, orgId: string): Promise<void> {
  const [existingMain] = await tx
    .select({ id: operationalBranches.id })
    .from(operationalBranches)
    .where(and(eq(operationalBranches.orgId, orgId), sql`lower(${operationalBranches.code}) = lower(${MAIN_BRANCH.code})`))
    .limit(1)
  if (existingMain) return

  const [existingDefault] = await tx
    .select({ id: operationalBranches.id })
    .from(operationalBranches)
    .where(and(eq(operationalBranches.orgId, orgId), eq(operationalBranches.isDefault, true)))
    .limit(1)

  await tx
    .insert(operationalBranches)
    .values({
      orgId,
      code: MAIN_BRANCH.code,
      nameEn: MAIN_BRANCH.nameEn,
      nameAr: MAIN_BRANCH.nameAr,
      type: MAIN_BRANCH.type,
      status: OPERATIONAL_BRANCH_STATUS_ACTIVE,
      isDefault: !existingDefault,
    })
    .onConflictDoNothing()
}
