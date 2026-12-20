import type {
  TaxCalculateResponse,
  TaxClassDto,
  TaxCodeDto,
  TaxGroupDto,
  TaxPartyProfileDto,
  TaxPolicyDto,
  TaxRateDto,
  TaxRuleCoverageDto,
  TaxRuleDto,
} from "@avuny/contracts"

export type TaxCode = TaxCodeDto
export type TaxRate = TaxRateDto
export type TaxGroup = TaxGroupDto
export type TaxClass = TaxClassDto
export type TaxRule = TaxRuleDto
export type TaxRuleCoverage = TaxRuleCoverageDto
export type TaxPartyProfile = TaxPartyProfileDto
export type TaxPolicy = TaxPolicyDto
export type TaxCalculation = TaxCalculateResponse

export type TaxTab =
  | "codes"
  | "groups"
  | "classes"
  | "rules"
  | "profiles"
  | "policy"
  | "calculate"
