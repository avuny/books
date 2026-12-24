import type { AssemblyAbsorptionResponse } from "@avuny/contracts"

/** The four variance labels the absorption screen can show. */
export type AbsorptionVarianceKey =
  "under" | "over" | "onTarget" | "notComparable"

type VarianceInput = Pick<
  AssemblyAbsorptionResponse,
  "actualComplete" | "absorbedAccount" | "variance"
>

/**
 * Which variance the difference card may claim. "onTarget" says the absorbed and actual totals agree,
 * so it is only allowed when both sides are real: with no absorption mapping nothing was counted as
 * absorbed, and a cost type with no expense account makes the actual a floor. In either case the
 * difference is not a comparison, and calling it "Fully absorbed" would state something the data
 * does not support.
 */
export function absorptionVarianceKey(
  report: VarianceInput | null
): AbsorptionVarianceKey {
  if (!report || !report.actualComplete || !report.absorbedAccount) {
    return "notComparable"
  }
  if (report.variance === "UNDER") return "under"
  if (report.variance === "OVER") return "over"
  return "onTarget"
}
