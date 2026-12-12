import type { OperationalBranch } from "@avuny/db"
import type { OperationalBranchDto, OperationalBranchOptionDto } from "@avuny/contracts"

/** Pure row -> DTO conversion. Dates become ISO strings; nothing internal leaks. */
export function toOperationalBranchDto(row: OperationalBranch): OperationalBranchDto {
  return {
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    type: row.type as OperationalBranchDto["type"],
    status: row.status as OperationalBranchDto["status"],
    isDefault: row.isDefault,
    addressLine: row.addressLine,
    city: row.city,
    region: row.region,
    postalCode: row.postalCode,
    countryCode: row.countryCode,
    contactName: row.contactName,
    contactPhone: row.contactPhone,
    contactEmail: row.contactEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Picker item. The label is the English name plus the code, which is what the warehouse picker does;
 * the Arabic name is in the DTO for a screen that renders its own label.
 */
export function toOperationalBranchOptionDto(
  row: Pick<OperationalBranch, "id" | "code" | "nameEn" | "isDefault">
): OperationalBranchOptionDto {
  return { id: row.id, code: row.code, name: `${row.nameEn} (${row.code})`, isDefault: row.isDefault }
}
