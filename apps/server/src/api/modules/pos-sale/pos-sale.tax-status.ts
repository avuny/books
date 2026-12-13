/**
 * What a sales document does with the classifier's answer (#1041, #1390). The behaviour is the proposal
 * recorded in `docs/modules/tax/CLASSIFICATION.md` section 3 and on #1041 (comment 7614216731): the
 * attribution that used to sit here cited a message that cannot be opened from this repository or from
 * any channel linked to this account, so it is withdrawn rather than repeated.
 *
 *  - the classifier resolved a code: the document carries it and prices it;
 *  - the organization has no tax configuration at all: the document is allowed and records that state
 *    rather than a zero that looks rated;
 *  - tax is configured and the line is unmapped: the document stops with the resolver's own code.
 *
 * The conversion and the resolution now live in the tax module (`document-tax.ts`) because they are not
 * POS-specific; these names are kept so the POS call site and its spec read the same as before.
 */
export type { DocumentTaxResolution as PosTaxResolution } from "../tax/document-tax.js"
export { documentTaxFromClassification as posTaxFromClassification } from "../tax/document-tax.js"
