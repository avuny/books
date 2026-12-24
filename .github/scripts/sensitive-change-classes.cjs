/**
 * The classes of change that need two review records instead of one (#2109).
 *
 * The owner ruled on 2026-12-24 that pricing and plan edits are sensitive, alongside payments,
 * entitlements, money columns and migrations, because #2098 changed what a plan costs and merged
 * on the suite alone. The rule is written as classes of change rather than file globs on purpose:
 * the thing that matters is the kind of change, so a price edited from a file nobody thought of is
 * still a price edit.
 *
 * Two signals, in this order:
 *   1. the patch itself - the added and removed lines - which is what catches a price edit in a
 *      file whose path says nothing about money;
 *   2. the path, for the files whose patch GitHub does not send (binary, or too large), so a
 *      change there is classified on where it lives instead of being silently skipped.
 *
 * A file with no patch and a path that matches no class is not classified. That is a limit, not a
 * pass: the gate prints the classes it matched and the files it matched them on, so whoever reads
 * the row can see exactly what the gate saw.
 */

/**
 * @typedef {{id: string, label: string, why: string,
 *   pathAloneIsEnough: boolean, path: RegExp[], text: RegExp[]}} ChangeClass
 */

/** @type {ChangeClass[]} */
const CLASSES = [
  {
    id: "migrations",
    label: "migrations",
    why: "a migration changes stored data, and reverting the code does not revert the data",
    // The whole directory: the SQL, the snapshot and the journal all move together, and a head
    // that touches any of them is a schema change whatever the diff says.
    pathAloneIsEnough: true,
    textAloneIsEnough: false,
    path: [/^packages\/db\/drizzle\//],
    text: [],
  },
  {
    id: "gate-policy",
    label: "gate and CI policy",
    // Not in the owner's list, and added deliberately: a change here decides what the gate demands
    // of every other pull request, so a single bot's reading is the one class of change that can
    // quietly undo the rule this file exists to enforce.
    why: "a change here decides what merges and what the gate demands of everything else",
    pathAloneIsEnough: true,
    textAloneIsEnough: false,
    path: [/^\.github\/(?:scripts|workflows)\//],
    text: [],
  },
  {
    id: "money-columns",
    label: "money columns",
    why: "a column that holds an amount decides how money is kept, in minor units or not",
    // A schema file is not automatically a money change - most of them are not - so this one needs
    // the patch to name an amount-ish column.
    pathAloneIsEnough: false,
    // Both signals: a schema file is not automatically a money change, so the patch has to name an
    // amount-ish column as well.
    textAloneIsEnough: false,
    path: [/^packages\/db\/src\/schema\//],
    text: [
      /\b[\w]*_(?:minor|amount|price|cost|total|subtotal|tax|discount)\b/i,
      /\b(?:amountMinor|priceMinor|totalMinor|subtotalMinor|unitAmount|unitPrice|currencyCode)\b/,
      // The bare names count too: `amount: integer("amount")` is a column that holds an amount
      // whether or not it says `_minor`, and #2109's own list names them without a suffix.
      /\b(?:amount|price|cost|total|subtotal|tax|discount|currency)\b/i,
    ],
  },
  {
    id: "money-arithmetic",
    label: "money arithmetic",
    // Raised by agent-028 on #2110, and it is a real hole: a minor-unit change in server code has no
    // schema path, so a path-gated class would let #2096's opening-stock exponent change merge on
    // one record. This class reads the change itself, wherever it lives, and skips test files so a
    // corrected assertion is not mistaken for a corrected computation.
    why: "how an amount is computed and stored decides what a customer is charged, to the minor unit",
    pathAloneIsEnough: false,
    textAloneIsEnough: true,
    skipTestFiles: true,
    path: [],
    text: [
      /\b\w*Minor\b/,
      /\b\w*_minor\b/i,
      /\bcurrencyMinorUnitExponent\b/,
      /\bminorUnits?\b/i,
    ],
  },
  {
    id: "tax",
    label: "tax",
    // Added after watching #2118 (the platform admin's organization tax section) merge one class
    // outside the rule while two seats recorded it out of habit. A tax rate decides what a customer
    // is charged as surely as a plan price does, and a wrong rate is wrong quietly.
    //
    // The write paths matter more than the display ones: a tax code or rate being created, edited,
    // signed off, retired or activated is the change that moves money, while a component that only
    // renders rates is the weaker half. The identifiers below name both, and the verb forms
    // (`createTaxRate`, `deleteTaxRate`, `taxRate.update`, `activateTaxCode`) are there so a service
    // that changes a rate is caught even when its path says nothing about tax.
    //
    // The first version of this class did not catch #2118, the PR it was written for: its path rule
    // needed a segment starting with "tax" (the real segment is `platform-tax-module`) and its text
    // rules were word-boundary anchored (the real identifiers are `usePlatformListTaxCodes` and
    // `TAX_READ_PERMISSION`). The regression case is now that PR's real six-file list, so the class
    // is measured against the miss that produced it rather than a line that resembles it.
    why: "a tax rate or code decides what a customer is charged, and a wrong one is wrong quietly",
    // A file in a tax path is a tax change (#2118's files sit under platform-tax-module/, a segment
    // that does not start with "tax", which is why the first path rule missed the whole PR).
    pathAloneIsEnough: true,
    textAloneIsEnough: true,
    skipTestFiles: true,
    path: [
      // A segment that carries tax as a word: tax/, taxes/, tax-rates/, platform-tax-module/,
      // organization-tax-section.tsx. "taxonomy" is not tax, and neither is "taxi".
      /(?:^|\/)(?:[^/]*[-_.])?tax(?:es)?(?:[-_.][^/]*)?(?:\/|$)/i,
      // A camelCase segment that carries Tax: platformTaxModule/, appTaxRates.
      /(?:^|\/)[^/]*[a-z]Tax[A-Za-z]*(?:\/|$)/,
    ],
    text: [
      /\btaxRate\b|\btax_rate\b|\btaxRateId\b|\btax_rate_id\b/,
      /\btaxCode\b|\btax_code\b|\btaxCodeId\b|\btax_code_id\b/,
      /\btaxAmount\b|\btax_amount\b|\btaxPercent\b|\btax_percent\b/,
      /\btaxInclusive\b|\btaxExclusive\b|\btax_inclusive\b|\btax_exclusive\b/,
      // The shapes #2118 actually contained: the generated hooks are compounds
      // (usePlatformListTaxCodes, usePlatformListTaxRates), the permission is a constant
      // (TAX_READ_PERMISSION), and the locale keys are dotted (organizations.tax.title). A
      // word-boundary pattern anchored on "tax" sees none of those, which is how the first version
      // of this class missed its own motivating case.
      /\b\w*[Tt]ax(?:Codes?|Rates?)\b/,
      /\bTAX_[A-Z_]+\b/,
      /\borganizations?\.tax\./,
      // The write verbs, so a rate changed in a service is caught and a rate merely listed is not
      // the only thing this class can see. Delete and remove are here because retiring a rate moves
      // money the same way creating one does.
      /\b(?:create|update|edit|set|activate|deactivate|approve|signOff|publish|delete|remove)[A-Za-z]*Tax(?:Rate|Code|RateId|CodeId)\b/,
      /\btax(?:Rate|Code)(?:Create|Update|Set|Activate|Deactivate|Approve|SignOff|Publish|Delete|Remove)\b/,
      /\btax(?:Rate|Code)\.(?:create|update|delete|remove|activate|deactivate|approve)\b/,
    ],
  },
  {
    id: "pricing",
    label: "pricing and plan edits",
    why: "what a plan costs is money the owner charges, not a display detail",
    pathAloneIsEnough: true,
    textAloneIsEnough: true,
    path: [/(?:^|\/)(?:pricing|plans?|plan-prices?|system-plans)[^/]*(?:\/|$)/i],
    text: [
      /\bplanPrice|\bplan_price|\bpriceMinor|\bprice_minor|\bpriceCents|\bprice_cents/,
      /\bunitPrice|\bunit_price|\bbasePrice|\bbase_price|\blistPrice|\blist_price/,
      /\bPLAN_PRICE|\bNEW_ORG_PLAN_CODE|\bpriceId\b|\bprice_id\b/,
      /\b(?:plan|subscription)[\w]*\s*(?:price|cost|amount)\b/i,
      /\b(?:price|cost)\s*[:=]\s*[0-9]/i,
    ],
  },
  {
    id: "payments",
    label: "payments",
    why: "a payment path moves real money, and its failures are the owner's",
    pathAloneIsEnough: true,
    textAloneIsEnough: true,
    path: [/(?:^|\/)(?:payments?|checkout|billing|gateways?|refunds?|stripe)[^/]*(?:\/|$)/i],
    text: [
      /\bpayment(?:s|Intent|Method|Provider|Gateway)?\b/i,
      /\bcheckout\b|\brefund(?:s|ed|Amount)?\b/i,
      /\bstripe\b|\btender(?:s|ed)?\b/i,
    ],
  },
  {
    id: "entitlements",
    label: "entitlements",
    why: "an entitlement decides what a paying customer is allowed to use",
    pathAloneIsEnough: true,
    textAloneIsEnough: true,
    path: [/(?:^|\/)(?:entitlements?|feature-gates?|subscriptions?|quotas?)[^/]*(?:\/|$)/i],
    text: [
      /\bentitlement(?:s)?\b/i,
      /\bfeatureGate|\bfeature_gate|\bfeature-gate/,
      /\bsubscription(?:s)?\b/i,
      /\bplanLimit|\bplan_limit|\bseatCount|\bseat_count|\bquota\b/i,
    ],
  },
]

/** The lines a patch adds or removes, without the diff marker. */
const changedLines = (patch) =>
  (patch || "")
    .split("\n")
    .filter((line) => /^[+-]/.test(line) && !/^(?:\+\+\+|---)/.test(line))
    .map((line) => line.slice(1))

/**
 * Classify a pull request's changed files.
 *
 * @param {Array<{filename: string, patch?: string|null}>} files
 * @returns {{sensitive: boolean, classes: Array<{id: string, label: string, why: string,
 *   evidence: string[]}>}}
 */
function classifyChangedFiles(files) {
  const found = new Map()
  for (const file of files || []) {
    const filename = file.filename || ""
    // Documentation cannot change behaviour, and a doc that mentions a price is not a price edit.
    if (/^(?:docs\/|.*\.md$)/.test(filename)) continue
    const lines = changedLines(file.patch)
    const hasPatch = lines.length > 0
    // A corrected assertion is not a corrected computation. Test files keep every other class -
    // a migration is a migration wherever it is - but they never satisfy money-arithmetic on their
    // own, which is why the class is checked with this flag rather than being path-gated.
    const isTestFile =
      /(?:^|\/)(?:__tests__|__mocks__)\//.test(filename) || /[._-](?:test|spec|int\.test)\./.test(filename)
    for (const klass of CLASSES) {
      if (found.has(klass.id)) continue
      const pathMatches = klass.path.some((re) => re.test(filename))
      const textMatches =
        hasPatch &&
        klass.text.some((re) => lines.some((line) => re.test(line))) &&
        !(klass.skipTestFiles && isTestFile)
      let evidence = null
      if (textMatches && (klass.textAloneIsEnough || pathMatches)) {
        evidence = `${filename} (the change itself touches ${klass.label})`
      } else if (klass.pathAloneIsEnough && pathMatches && !(klass.skipTestFiles && isTestFile)) {
        evidence = `${filename} (path is a ${klass.label} file)`
      } else if (!hasPatch && pathMatches) {
        // No patch to read - binary or too large - so the path is the only signal there is.
        evidence = `${filename} (no patch sent, path is a ${klass.label} file)`
      }
      if (evidence) found.set(klass.id, { ...klass, evidence: [evidence] })
    }
  }
  const classes = [...found.values()].map(({ id, label, why, evidence }) => ({
    id,
    label,
    why,
    evidence,
  }))
  return { sensitive: classes.length > 0, classes }
}

module.exports = { CLASSES, classifyChangedFiles }
