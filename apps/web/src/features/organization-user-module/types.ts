import type {
  OrganizationUserDto,
  PrimaryIdentifierDto,
  TransferOrganizationOwnershipInput,
  UpdateOrganizationUserInput,
} from "@avuny/contracts"

export type {
  OrganizationUserDto,
  PrimaryIdentifierDto,
  TransferOrganizationOwnershipInput,
  UpdateOrganizationUserInput,
}

/** One role the member-roles dialog can offer. */
export type MemberRoleOption = {
  id: string
  name: string
  description: string | null
  isSystem: boolean
}

/** Derived from `isActive`. */
export type MemberStatus = "active" | "inactive"

export type MemberStatusFilter = "all" | MemberStatus
