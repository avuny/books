/**
 * The capture list (#1291): the one place a screen this app photographs is declared, and the one
 * place the set the artifact must contain is derived from.
 *
 * Both sides read it here - the captures job takes its screens from `SCREENS` and
 * `EXTRA_CAPTURES`, and `scripts/capture-coverage.real.test.ts` checks the file against the same
 * declarations - so a screen is declared once and a second list of screens has nothing to live in.
 * This module is plain data and functions: importing it must never register a test.
 */

export const LOCALES = ["en", "ar"] as const
export const SCHEMES = ["light", "dark"] as const
export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const

export type CaptureScreen = {
  slug: string
  path: (ctx: { orgId: string; warehouseId: string }) => string
  ready: string
  /** Shoots this screen on another organization; defaults to the captured one (#1075). */
  orgId?: string
  /**
   * The files this screen renders, relative to `apps/web/src` (#1385). A pull request that touches
   * one of them in a module already mapped here needs this screen in the artifact, or a reason in
   * `UNPHOTOGRAPHED`: a green check must mean the changed screen was photographed, not that some
   * other screen was.
   */
  covers?: string[]
}

export const SCREENS: CaptureScreen[] = [
  {
    slug: "dashboard",
    path: ({ orgId }) => `/organization/${orgId}`,
    // The screen's own page heading, not the app shell: `#root > *` resolves as soon as React
    // mounts and would photograph a skeleton (review on #1055).
    ready: "h1",
  },
  // #218 gap 3: the dashboard with data in it. `dashboard` above is the fresh organization a new
  // customer meets first, which is the right picture for the empty state and proves nothing about
  // a populated one. PROGRESS.md recorded populated coverage for English/light desktop and
  // Arabic/dark phone (#394) and posted sales/purchase/aging cards in English/light desktop (#396)
  // - representative, not the full grid. This entry shoots the populated dashboard at every
  // combination, which is what closes that gap rather than widening it by one more pair.
  {
    slug: "dashboard-populated",
    path: ({ orgId }) => `/organization/${orgId}`,
    ready: "h1",
  },

  // The mode workspace screen (P5 #736): the application an organization is assigned, rendered as
  // a mode with its sections and destinations. #1075 asked for the populated layout rather than
  // the empty state, so this screen is shot on its own organization, seeded with a published
  // application, while every other screen keeps the fresh organization a new customer sees first.
  // The items list on the capture's fresh organization is always the first-run empty state
  // (#955): the screen a new organization meets first, and the one #955 changed.
  {
    slug: "items",
    path: ({ orgId }) => `/organization/${orgId}/items`,
    ready: "h1",
  },
  {
    slug: "workspace",
    path: ({ orgId }) => `/organization/${orgId}/workspace`,
    ready: "h1",
  },
  // #1866: a path under the organization that no route declares belongs to no app mode, and the
  // catch-all route says so inside the shell instead of dropping to a bare router not-found. The
  // capture path is a real undeclared segment: the route pattern it exercises is
  // `/organization/$orgId/$`, but a literal `$` cannot be navigated to - the browser
  // percent-encodes it to `%24`, so the landed URL never equals the declared path and the
  // rendered-screen check fails the shot. The splat pattern itself is accounted for in
  // `NOT_CAPTURED` in ui.capture.ts, because the capture-coverage guard matches capture paths
  // against route patterns exactly and no concrete path equals the splat. Shot in every
  // combination, so the belongs-to-nothing state is on record in en and ar at desktop and
  // phone widths, beside the outside-app-modes shell state the workspace capture above already
  // photographs.
  {
    slug: "route-no-mode",
    path: ({ orgId }) => `/organization/${orgId}/not-a-mode`,
    ready: "h1",
  },
  // The sales invoices list is where a user picks between creating an invoice and ringing up a
  // quick sale, so a change to which header action does what has to be visible here (#952).
  {
    slug: "sales-invoices",
    path: ({ orgId }) => `/organization/${orgId}/sales-invoices`,
    ready: "h1",
  },
  // #1554: both lists gained a create path (an invoice picker) and an empty-state
  // table shell; neither screen was photographed before, so the change had no pixels.
  {
    slug: "sales-credit-notes",
    path: ({ orgId }) => `/organization/${orgId}/sales-credit-notes`,
    ready: "h1",
  },
  // #2170: the sales-returns list had no captured path at all, so every change to it landed on a
  // written exemption instead of a picture. This entry photographs the routed screen itself - its
  // headings, its table and its empty state, in every combination - which is the half a route
  // capture can carry. The row action and the dialog it opens are the other half, and they need a
  // posted return to exist at all: `salesReturnCreditNote` below seeds one and captures them.
  {
    slug: "sales-returns",
    path: ({ orgId }) => `/organization/${orgId}/sales-returns`,
    ready: "h1",
    covers: ["features/sales-return-module/list/sales-return-list.tsx"],
  },
  {
    slug: "customer-payments",
    path: ({ orgId }) => `/organization/${orgId}/customer-payments`,
    ready: "h1",
  },
  // Both module screens. `modules` is where a module is switched off, and the refusal is the thing
  // a reviewer has to see when an entitlement rule changes; `features` is the per-feature switches
  // beside it. One did not replace the other: both routes exist.
  {
    slug: "modules",
    path: ({ orgId }) => `/organization/${orgId}/settings/modules`,
    ready: "h1",
  },
  {
    slug: "features",
    path: ({ orgId }) => `/organization/${orgId}/settings/features`,
    ready: "h1",
  },
  // #1435: the tenant's read of the application it is assigned. Shot on the populated organization
  // (see `buildScreens`), because the assigned state is what this screen exists to show; the fresh
  // organization's "nothing assigned yet" message is the paired `application-not-assigned` capture,
  // and both states are the point of the change rather than one of them being a corner case.
  {
    slug: "application",
    path: ({ orgId }) => `/organization/${orgId}/settings/application`,
    ready: "h1",
  },
  // #1546: the billing screen offers a payable currency distinct from the organization's own.
  // Shot in the settings group after `seedBillingCapture` writes a priced currency a provider
  // accepts, because the reference seed carries no plan prices or providers and the selector
  // and pay buttons this change is about would not render at all.
  {
    slug: "billing",
    path: ({ orgId }) => `/organization/${orgId}/settings/billing`,
    ready: "h1",
    // #2253: the trial badge and end date render here for a trialing subscription, but the
    // capture org is on the e2e default Max plan, active rather than trialing, so this screen
    // photographs the non-trialing state; the trial state is the billing-trial scene below.
    covers: ["features/billing-module/billing-page.tsx"],
  },

  // The five inventory master-data lists (#1177). Each one now says a request failed and offers a
  // retry instead of rendering its first-run copy, so a change to that wiring has to be visible
  // here. The normal-state picture is unchanged by that wiring: the failure itself is photographed
  // by the e2e cases in `query-error-states.e2e.ts`, which attach one screenshot per screen.
  {
    slug: "units",
    path: ({ orgId }) => `/organization/${orgId}/units`,
    ready: "h1",
  },
  {
    slug: "unit-collections",
    path: ({ orgId }) => `/organization/${orgId}/unit-collections`,
    ready: "h1",
  },
  {
    slug: "item-categories",
    path: ({ orgId }) => `/organization/${orgId}/item-categories`,
    ready: "h1",
  },
  {
    slug: "warehouses",
    path: ({ orgId }) => `/organization/${orgId}/warehouses`,
    ready: "h1",
  },
  {
    slug: "locations",
    path: ({ orgId, warehouseId }) =>
      `/organization/${orgId}/warehouses/${warehouseId}/locations`,
    ready: "h1",
  },
  // The two inventory operations lists (#1177 slice 2). Both now say a request failed and offer a
  // retry instead of rendering their empty copy, so a change to that wiring has to be visible here.
  {
    slug: "stock-movements",
    path: ({ orgId }) => `/organization/${orgId}/stock-movements`,
    ready: "h1",
  },
  {
    slug: "inventory-adjustments",
    path: ({ orgId }) => `/organization/${orgId}/inventory-adjustments`,
    ready: "h1",
  },
  // The two order lists that share the pagination block (#1236). Both passed literal English copy
  // into `DataTablePagination`, so a change to that copy has to be visible in both languages. The
  // pagination block renders on an empty list too, which is what these two screens photograph.
  //
  // They are also the first two of the five document lists wired for #1177 slice 3: each says the
  // request failed and offers a retry instead of rendering its empty copy, so a change to that
  // wiring has to be visible here as well.
  {
    slug: "purchase-orders",
    path: ({ orgId }) => `/organization/${orgId}/purchase-orders`,
    ready: "h1",
  },
  {
    slug: "sales-orders",
    path: ({ orgId }) => `/organization/${orgId}/sales-orders`,
    ready: "h1",
  },
  // #2185: #2178 moved the five sales-document lists onto an organization seeded with one of each
  // document, so the artifact could show a populated list and nothing else - and a change to an
  // empty state had no picture at all. These five are the same routes on the organization that is
  // kept empty on purpose, so each list is photographed in both states rather than one instead of
  // the other. No `orgId`: the empty organization is the default one (#1075 is the mechanism the
  // populated five use in the other direction).
  {
    slug: "purchase-orders-empty",
    path: ({ orgId }) => `/organization/${orgId}/purchase-orders`,
    ready: "h1",
  },
  {
    slug: "sales-orders-empty",
    path: ({ orgId }) => `/organization/${orgId}/sales-orders`,
    ready: "h1",
  },
  {
    slug: "sales-invoices-empty",
    path: ({ orgId }) => `/organization/${orgId}/sales-invoices`,
    ready: "h1",
  },
  {
    slug: "sales-credit-notes-empty",
    path: ({ orgId }) => `/organization/${orgId}/sales-credit-notes`,
    ready: "h1",
  },
  {
    slug: "customer-payments-empty",
    path: ({ orgId }) => `/organization/${orgId}/customer-payments`,
    ready: "h1",
  },
  // #1936: the customer statement screen. The API has served this report since it was written and no
  // screen rendered it, so the screen is the new surface here; the document behind its Statement action
  // gets its own capture once the screen is reviewed.
  {
    slug: "customer-statement",
    path: ({ orgId }) => `/organization/${orgId}/ar-reports/customer-statement`,
    ready: "h1",
  },
  {
    slug: "boms",
    path: ({ orgId }) => `/organization/${orgId}/boms`,
    ready: "h1",
  },
  {
    // The create form, not just the list: #1541 is a change to the component line controls, and the list screen
    // would photograph none of it.
    slug: "boms-new",
    path: ({ orgId }) => `/organization/${orgId}/boms/new`,
    ready: "h1",
  },
  {
    slug: "assembly-orders",
    path: ({ orgId }) => `/organization/${orgId}/assembly-orders`,
    ready: "h1",
  },
  {
    slug: "assembly-cost-types",
    path: ({ orgId }) => `/organization/${orgId}/assembly-cost-types`,
    ready: "h1",
  },
  // The organization and access screens (#1177 slice 4). Each list now says a request failed and
  // offers a retry instead of its empty copy, and each was added to the capture set here because
  // the wiring is per screen. The party list is one component behind two routes.
  {
    slug: "customers",
    path: ({ orgId }) => `/organization/${orgId}/customers`,
    ready: "h1",
  },
  {
    slug: "vendors",
    path: ({ orgId }) => `/organization/${orgId}/vendors`,
    ready: "h1",
  },
  {
    slug: "roles",
    path: ({ orgId }) => `/organization/${orgId}/roles`,
    ready: "h1",
  },
  {
    slug: "users",
    path: ({ orgId }) => `/organization/${orgId}/users`,
    ready: "h1",
  },
  {
    slug: "invitations",
    path: ({ orgId }) => `/organization/${orgId}/invitations`,
    ready: "h1",
  },
]

export type Combo = {
  locale: (typeof LOCALES)[number]
  scheme: (typeof SCHEMES)[number]
  viewport: keyof typeof VIEWPORTS
  /**
   * The browser context's locale, when it must differ from the interface language (#1756).
   * Omitted, the context follows the interface language - which is exactly what makes a
   * runtime-locale formatter bug invisible: with an Arabic browser, a formatter that omits
   * its locale argument renders Arabic anyway and the frame passes. The probe combination
   * below sets this to `en-US` under an Arabic interface, the user in #1262's report.
   */
  browserLocale?: string
}

export const ALL_COMBOS: Combo[] = LOCALES.flatMap((locale) =>
  SCHEMES.flatMap((scheme) =>
    (Object.keys(VIEWPORTS) as (keyof typeof VIEWPORTS)[]).map((viewport) => ({
      locale,
      scheme,
      viewport,
    }))
  )
)
/** The role dashboards are shot at desktop width only. */
export const DESKTOP_COMBOS = ALL_COMBOS.filter(
  (combo) => combo.viewport === "desktop"
)
/** The mobile drawer is shot at phone width only. */
export const MOBILE_COMBOS = ALL_COMBOS.filter(
  (combo) => combo.viewport === "mobile"
)
/** The two module states are one deliberate picture each, not a matrix. */
export const ONE_COMBO: Combo[] = [
  { locale: "en", scheme: "light", viewport: "desktop" },
]
/** English and Arabic at desktop width: the pair a locale-name claim needs. */
export const EN_AR_COMBOS: Combo[] = [
  { locale: "en", scheme: "light", viewport: "desktop" },
  { locale: "ar", scheme: "light", viewport: "desktop" },
]
/**
 * #1756: the one combination that can prove a locale fix. Every other Arabic frame runs in an
 * Arabic browser context, so a formatter that falls back to the runtime locale renders Arabic
 * anyway and the picture is green on unfixed code (#1262's before/after pair showed the same
 * date). This combination keeps the interface Arabic and the browser English, so a formatter
 * that ignores the interface language visibly renders English in an Arabic screen. One
 * combination covers the class; the matrix does not double.
 */
export const LOCALE_PROBE_COMBOS: Combo[] = [
  {
    locale: "ar",
    scheme: "light",
    viewport: "desktop",
    browserLocale: "en-US",
  },
]

/**
 * The captures that are not a route of their own: a dialog opened from a list, the same screen on a
 * second record, the dashboard for each role, the two module states. Declared here and only here -
 * the helpers below take their slug and combinations from this constant - so a picture is added in
 * one place and the expected set follows. `SCREENS` stays the only place a routed screen is
 * declared, and both feed the expected set, so a screen added to one and not the other is
 * impossible rather than a false Missing section.
 */
/**
 * Which group test captures which routed screen (#1291). The split gave each group its own
 * account and budget, so a screen that is in `SCREENS` but in no group is silently never
 * photographed - which is what happened when #1284 added five screens to a list the groups had
 * already been written against, and the index caught it as "missing 40 of 218". Every screen in
 * `SCREENS` appears exactly once here, and the coverage test fails when that stops being true.
 */
/**
 * The five sales-document lists and the empty-state sibling each one needs (#2185).
 *
 * Data rather than a comment because a test reads it: #2178 left every one of these lists
 * photographed only on the seeded organization, and nothing failed - the artifact was green and
 * simply had no frame of an empty list. This pairing is what makes the pair the unit, so dropping
 * an `-empty` entry is a red test rather than a quietly thinner artifact.
 */
export const EMPTY_STATE_SIBLINGS = {
  "purchase-orders": "purchase-orders-empty",
  "sales-orders": "sales-orders-empty",
  "sales-invoices": "sales-invoices-empty",
  "sales-credit-notes": "sales-credit-notes-empty",
  "customer-payments": "customer-payments-empty",
} as const

export const GROUP_SCREENS = {
  shell: [
    "dashboard",
    "dashboard-populated",
    "items",
    "workspace",
    "route-no-mode",
    "sales-invoices",
  ],
  settings: ["modules", "features", "application", "billing"],
  masterData: [
    "units",
    "unit-collections",
    "item-categories",
    "warehouses",
    "locations",
  ],
  operations: ["stock-movements", "inventory-adjustments"],
  documents: [
    "purchase-orders",
    "purchase-orders-empty",
    "sales-orders",
    "sales-orders-empty",
    "sales-invoices-empty",
    "sales-credit-notes-empty",
    "customer-payments-empty",
    "customer-statement",
    "sales-credit-notes",
    "sales-returns",
    "customer-payments",
    "boms",
    "boms-new",
    "assembly-orders",
    "assembly-cost-types",
  ],
  access: ["customers", "vendors", "roles", "users", "invitations"],
} as const satisfies Record<string, readonly string[]>

export const EXTRA_CAPTURES = {
  inventoryAdjustmentDetails: {
    screen: "inventory-adjustment-details",
    combos: ALL_COMBOS,
  },
  inventoryAdjustmentDetailsConfirmed: {
    screen: "inventory-adjustment-details-confirmed",
    combos: ALL_COMBOS,
  },
  inventoryAdjustmentDialog: {
    screen: "inventory-adjustment-dialog",
    combos: ALL_COMBOS,
  },
  // #1756: the adjustments list under the locale probe - Arabic interface, English browser.
  // The list's date column is the #1262 surface: the seeded adjustment's date must render in
  // the interface language while the runtime locale is English, and the capture asserts both
  // halves, so the frame is proof rather than a picture a reviewer has to trust.
  inventoryAdjustmentsLocaleProbe: {
    screen: "inventory-adjustments-locale-probe",
    combos: LOCALE_PROBE_COMBOS,
  },
  // #1261: the same dialog with a batch-tracked item, a location and no batch chosen, so the row
  // footer's "System quantity (location total)" label and its "Batch required" hint have pixels.
  // Beside `inventory-adjustment-dialog` above, which photographs the empty form and the plain
  // "System quantity" label, the pair is the comparison #994 is about.
  inventoryAdjustmentDialogBatchRequired: {
    screen: "inventory-adjustment-dialog-batch-required",
    combos: ALL_COMBOS,
  },
  // #1614: the item page's Batches tab and its create dialog. The item detail page had no entry
  // in this list at all, so #1721 could not be photographed at all - the review recorded approved
  // with no frames of the screen the PR changed, and avuny refused the waiver for that reason
  // (17:26 EET watch). The seeded catalog item is batch-tracked and its opening stock already
  // recorded a batch, so the tab has a real row to show rather than an empty state.
  itemDetailsBatches: {
    screen: "item-details-batches",
    combos: ALL_COMBOS,
  },
  itemDetailsBatchesDialog: {
    screen: "item-details-batches-dialog",
    combos: ALL_COMBOS,
  },
  // #1519 (P4): the shared calculator opened on the adjustment's counted-quantity field, and the
  // same field after Apply. The first picture is the affordance and the expression, the second is
  // the value the calculator actually wrote into the form, so a reviewer sees both the control and
  // its result rather than a component in isolation.
  inventoryAdjustmentCalculator: {
    screen: "inventory-adjustment-calculator",
    combos: ALL_COMBOS,
  },
  inventoryAdjustmentCalculatorApplied: {
    screen: "inventory-adjustment-calculator-applied",
    combos: ALL_COMBOS,
  },
  // #1352: the three performance edit dialogs, opened on seeded records
  // (ACTIVE goal, OPEN cycle, SUBMITTED review) so the Status select's
  // current value is in the picture, not its placeholder.
  performanceGoalEditDialog: {
    screen: "performance-goal-edit-dialog",
    combos: ALL_COMBOS,
  },
  performanceReviewCycleEditDialog: {
    screen: "performance-review-cycle-edit-dialog",
    combos: ALL_COMBOS,
  },
  performanceReviewEditDialog: {
    screen: "performance-review-edit-dialog",
    combos: ALL_COMBOS,
  },
  // #1353: the named transition actions on the detail headers — a
  // SUBMITTED review offers Mark as reviewed, a DRAFT cycle offers
  // Open cycle; neither needed the Edit dialog any more.
  performanceReviewDetailTransition: {
    screen: "performance-review-detail-transition",
    combos: ALL_COMBOS,
  },
  performanceReviewCycleDetailOpen: {
    screen: "performance-review-cycle-detail-open",
    combos: ALL_COMBOS,
  },
  // #735 step b: the role editor's Mode Access rows, in both dialogs. The
  // section only has rows when the organization owns modes, and it renders
  // Inherit / Allow / Deny per mode with retired rows disabled — that is the
  // part a picture has to carry, not the permission cards beside it.
  roleCreateDialog: { screen: "role-create-dialog", combos: ALL_COMBOS },
  roleUpdateDialog: { screen: "role-update-dialog", combos: ALL_COMBOS },
  // #1345: the member-roles dialog opened from the Members row, on a seeded
  // member holding the Viewer role - the checked box is the claim, so the
  // picture is taken with a real assignment in it, not an empty form.
  memberRolesDialog: { screen: "member-roles-dialog", combos: ALL_COMBOS },
  // #1381: the receipt, which no routed screen reaches - it is a dialog behind a sale that exists,
  // and `SCREENS` is a list of paths. Seeded sale, then the sale history's Reprint, in every locale,
  // scheme and viewport: the receipt follows the page direction, so Arabic is a different picture
  // rather than a translated one.
  posReceipt: {
    screen: "pos-receipt",
    combos: ALL_COMBOS,
    covers: [
      "features/pos-sale-module/receipt.tsx",
      "features/pos-sale-module/receipt-dialog.tsx",
    ],
  },
  // #1617: the printable invoice. No routed screen reaches it - it is the document behind the Print
  // action on an invoice detail - so the capture opens that action and waits for
  // `#sales-invoice-document`, the element the document prints itself from. Shot in every
  // combination: the document follows the page direction, so Arabic is a different picture.
  salesInvoicePrint: { screen: "sales-invoice-print", combos: ALL_COMBOS },
  // #1936: the printable credit note. The note has no detail screen, so the capture opens the Print
  // action on its list row and waits for `#sales-credit-note-document`, the element the document
  // prints itself from. Shot in every combination: it follows the page direction, so Arabic is a
  // different picture.
  salesCreditNotePrint: {
    screen: "sales-credit-note-print",
    combos: ALL_COMBOS,
  },
  // #2170: the list with a posted return on it, before anything is opened. The `sales-returns`
  // screen above is shot by the documents group, which arranges no sales data, so that frame is
  // the empty state and cannot show the row or its action. This one is taken inside the seeded
  // flow, while the dialog is still shut: the row, its status, its total and the credit-note
  // action on it are all unobstructed. It exists because the dialog frame is not a substitute -
  // the modal blurs its backdrop, so the action behind it photographs as unreadable shapes.
  salesReturnRow: { screen: "sales-returns-row", combos: ALL_COMBOS },
  // #2170: the credit-note dialog the sales-returns list opens. No routed screen reaches it - it is
  // a dialog behind the row action on a posted return - so the capture seeds a posted return with
  // its posted, partly-owed invoice, opens that action and waits for the dialog. It is the surface
  // #2167 added and the reason the list is captured at all: the picture has to show the dialog open
  // with the return's own invoice in it, not an empty form.
  salesReturnCreditNote: {
    screen: "sales-return-credit-note",
    combos: ALL_COMBOS,
    covers: [
      "features/sales-return-module/credit/return-credit-note-dialog.tsx",
    ],
  },
  // #1936: the printable sales order. The detail screen prints it from a dialog, so the capture opens
  // that action on a seeded confirmed order and waits for `#sales-order-document`, the element the
  // document prints itself from. Shot in every combination: it follows the page direction, so Arabic
  // is a different picture.
  salesOrderPrint: { screen: "sales-order-print", combos: ALL_COMBOS },
  // #1652 (c): the standalone vendor bill dialog. No route reaches it - it is a dialog behind the list's
  // New bill action - and its line table only fills once a POSTED receipt exists for the chosen supplier,
  // which is what `support/purchase.ts` now seeds. Photographed with supplier, order and receipt chosen and
  // the receipt's line in the table, so the frame carries the form the review is about, not an empty one.
  vendorBillCreateDialog: {
    screen: "vendor-bill-create-dialog",
    combos: ALL_COMBOS,
  },
  // #1549: the quick sale is now driven one document per request, so the cashier sees the document being
  // posted and can leave a sale unfinished. These are what a green e2e run cannot show: the charge button
  // naming the step mid-loop, the finished sale, and an abandoned sale still listed as PROCESSING with the
  // screen offering to resume it. One deliberate picture each, not a matrix.
  posSaleStep: {
    screen: "pos-sale-step",
    combos: ONE_COMBO,
    covers: [
      "features/pos-sale-module/new-sale.tsx",
      "features/pos-sale-module/omni-field.tsx",
    ],
  },
  posSaleAbandoned: {
    screen: "pos-sale-abandoned",
    combos: ONE_COMBO,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  posSaleHistory: {
    screen: "pos-sale-history",
    combos: ONE_COMBO,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  // #1646: a charge that fails on insufficient stock. The routes answer with the step code in
  // `message`; the cashier must read the written message in their language, never the raw enum.
  // English and Arabic, because the copy itself is the claim.
  posChargeError: {
    screen: "pos-charge-error",
    // #1888: the panel that draws the refused charge's reason lives in `charge-failure.tsx`, and the
    // register that mounts it in `new-sale.tsx` - so this is the screen a change to either must reach.
    covers: [
      "features/pos-sale-module/charge-failure.tsx",
      "features/pos-sale-module/new-sale.tsx",
    ],
    combos: [
      { locale: "en", scheme: "light", viewport: "desktop" },
      { locale: "ar", scheme: "light", viewport: "desktop" },
    ],
  },
  // #1589: a sale abandoned by a closed tab can be finished from the history. The row has to show the
  // action while the sale is PROCESSING and be the finished sale afterwards, so both states are photographed.
  posSaleResumeProcessing: {
    screen: "pos-sale-resume-processing",
    combos: ONE_COMBO,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  posSaleResumeFinished: {
    screen: "pos-sale-resume-finished",
    combos: ONE_COMBO,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  // #1677: the register had no way to cancel a sale, though the route and the hook existed. The row has to
  // offer Cancel while the sale is PROCESSING, the press has to ask first, and the sale has to read Cancelled
  // afterwards with nothing left to press - three states, because the control and its result are different claims.
  posSaleCancelAction: {
    screen: "pos-sale-cancel-action",
    combos: ALL_COMBOS,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  posSaleCancelConfirm: {
    screen: "pos-sale-cancel-confirm",
    combos: ALL_COMBOS,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  posSaleCancelled: {
    screen: "pos-sale-cancelled",
    combos: ALL_COMBOS,
    covers: ["features/pos-sale-module/sale-history.tsx"],
  },
  // #1711: the App Mode switcher crashed the shell when it was opened, and the defect was invisible until someone
  // clicked it. Two frames per combination: the menu open with its label and options, and the shell intact after
  // closing it, so a fix that only moved the failure cannot pass.
  modeSwitcherOpen: { screen: "mode-switcher-open", combos: ALL_COMBOS },
  modeSwitcherClosed: { screen: "mode-switcher-closed", combos: ALL_COMBOS },
  // #622 slice 4: the two workspace states only a saved preference reaches. The member chose
  // the non-default mode, then opened the canonical URL with no `?mode=` and it restored;
  // and the saved mode no longer exists, so the configured default shows with the fallback
  // notice. Both are driven through the switcher UI per combination (the preference is
  // per device), asserted by label and notice copy before shooting.
  workspaceSavedModeRestored: {
    screen: "workspace-saved-mode-restored",
    combos: ALL_COMBOS,
  },
  workspaceStaleModeFallback: {
    screen: "workspace-stale-mode-fallback",
    combos: ALL_COMBOS,
  },
  // #624 shell slice 1: the specialised POS layout frame. Entering the
  // pos-layout mode replaces the sidebar with the minimal register frame
  // (mode name, destinations, connectivity, exit switcher); the capture
  // asserts the frame and the absent sidebar before shooting, in every
  // locale/scheme/viewport because the frame is the whole shell.
  posFrame: { screen: "pos-frame", combos: ALL_COMBOS },
  // #1917: the post-creation landing in the server-selected default mode.
  // Driven through `?landing=default` per combination and asserted (explicit
  // `?mode=` entry, switcher naming the default, not outside app modes)
  // before shooting, in en and ar.
  workspaceDefaultLanding: {
    screen: "workspace-default-landing",
    combos: ALL_COMBOS,
  },
  // #1425 (#1477): the draft leave-request and expense-claim details,
  // seeded DRAFT so the header Submit/Cancel actions are in the picture.
  leaveRequestDetailDraft: {
    screen: "leave-request-detail-draft",
    combos: ALL_COMBOS,
  },
  // #1499: the surfaces that printed raw ISO dates - the open Submit
  // confirm dialog on the draft detail and the My HR leave card.
  // English and Arabic, because the formatted date itself is the claim.
  leaveRequestSubmitDialog: {
    screen: "leave-request-submit-dialog",
    combos: [
      { locale: "en", scheme: "light", viewport: "desktop" },
      { locale: "ar", scheme: "light", viewport: "desktop" },
    ],
  },
  myHrLeaveCard: {
    screen: "my-hr-leave-card",
    combos: [
      { locale: "en", scheme: "light", viewport: "desktop" },
      { locale: "ar", scheme: "light", viewport: "desktop" },
    ],
  },
  expenseClaimDetailDraft: {
    screen: "expense-claim-detail-draft",
    combos: ALL_COMBOS,
  },
  // #1500: the Balances tab before an employee is chosen — the empty
  // state names the missing step and the Employee picker is open on the
  // seeded active employee by name (it was a free-text UUID box).
  leaveBalancesEmployeePicker: {
    screen: "leave-balances-employee-picker",
    combos: ALL_COMBOS,
  },
  // #1791: the accrual run panel on the Balances tab, after a run — the
  // counts and the per-reason skip tally are the claim, so the shot is
  // taken on the result, not the idle form.
  leaveAccrualRun: {
    screen: "leave-accrual-run",
    combos: ALL_COMBOS,
  },
  // #1478: the New review dialog with the Employee picker open on the
  // seeded active employee — before the fix this field was a plain text
  // input that rejected a real name as Invalid UUID.
  performanceReviewCreateDialog: {
    screen: "performance-review-create-dialog",
    combos: ALL_COMBOS,
  },
  // #1782: the three forms whose date field is a native `<input type="date">`
  // and whose validation message used to name `YYYY-MM-DD` - a format the
  // control neither shows nor lets the user type. The message cannot be
  // photographed (every one of these fields is optional, and a native date
  // input only ever yields "" or a valid ISO string), so the capture proves the
  // form the user actually gets: the field, its labels, and no format
  // instruction anywhere in the dialog.
  dateFieldChecklistCreate: {
    screen: "date-field-checklist-create",
    combos: ALL_COMBOS,
  },
  dateFieldGoalCreate: {
    screen: "date-field-goal-create",
    combos: ALL_COMBOS,
  },
  dateFieldCertificationCreate: {
    screen: "date-field-certification-create",
    combos: ALL_COMBOS,
  },
  // #1390: the sales-order detail with lines that were never classified. #1489
  // gave the invoice detail this sentence; the order a user reads before
  // invoicing printed a bare zero and no explanation.
  salesOrderDetailTaxStatus: {
    screen: "sales-order-detail-tax-status",
    combos: ALL_COMBOS,
  },
  // #1554: the invoice picker opened from each list (posted invoice with money
  // owed visible, fully paid one not offered) and the paid invoice detail with
  // its disabled credit action and stated reason.
  salesCreditNoteInvoicePicker: {
    screen: "sales-credit-note-invoice-picker",
    combos: ALL_COMBOS,
  },
  customerPaymentInvoicePicker: {
    screen: "customer-payment-invoice-picker",
    combos: ALL_COMBOS,
  },
  salesInvoiceDetailPaid: {
    screen: "sales-invoice-detail-paid",
    combos: ALL_COMBOS,
  },
  // #1936: the receipt a posted payment produces, opened from the invoice it settled. The surface is
  // the document itself, so the frame has to show the payment block and the settled line, not just a
  // dialog that happens to be open.
  salesInvoiceReceipt: {
    screen: "sales-invoice-receipt",
    combos: ALL_COMBOS,
  },
  // #1616: a posted invoice with a posted credit note against it - the
  // detail must show the credited amount so total/paid/credited/
  // outstanding reconcile on the screen.
  salesInvoiceDetailCredited: {
    screen: "sales-invoice-detail-credited",
    combos: ALL_COMBOS,
  },
  // #1644: the sales-invoices list with seeded posted invoices - search,
  // pagination footer and footer total visible, at parity with sales orders.
  salesInvoicesListParity: {
    screen: "sales-invoices-list-parity",
    combos: ALL_COMBOS,
  },
  dashboardOwner: { screen: "dashboard-owner", combos: DESKTOP_COMBOS },
  dashboardViewer: { screen: "dashboard-viewer", combos: DESKTOP_COMBOS },
  modulesBlocked: { screen: "modules-blocked", combos: ONE_COMBO },
  // #1704: the two settings screens as a read-only Viewer, which is the state #1630 fixed. The
  // harness signs in as the organization owner everywhere else, so without these the artifact can
  // only show the writer's view of a screen whose bug was the Viewer's.
  modulesViewer: { screen: "modules-viewer", combos: DESKTOP_COMBOS },
  featuresViewer: { screen: "features-viewer", combos: DESKTOP_COMBOS },
  // #1435: the same screen on an organization with nothing assigned, so the message a tenant reads
  // when no application reaches it is a picture rather than a description.
  applicationNotAssigned: {
    screen: "application-not-assigned",
    combos: ALL_COMBOS,
  },
  moduleLockedDeepLink: {
    screen: "module-locked-deep-link",
    combos: ONE_COMBO,
  },
  // #1743: the rates panel on a signed-off ACTIVE code, with the save asking first and naming what
  // it revokes. The panel's stated rule and its confirmation are the change; a picture of the tax
  // page alone would show neither, which is why this is an interaction capture and not a screen.
  taxRateSignOffWarning: {
    screen: "tax-rate-signoff-warning",
    combos: ALL_COMBOS,
  },
  taxRateSignOffRule: {
    screen: "tax-rate-signoff-rule",
    combos: ALL_COMBOS,
  },
  // #2254: rate entry in percent on a DRAFT code, with the mistaken 0.14% row
  // carrying its same-day delete. The label and the correction are the change.
  taxRatePercentEntry: {
    screen: "tax-rate-percent-entry",
    combos: EN_AR_COMBOS,
    covers: ["features/tax-module/tax-codes-tab.tsx"],
  },
  // #2075: tax class/group/code names reading through name_translations, en and ar.
  // The three tabs are the claim; one frame each per locale.
  taxNameTranslationsCodes: {
    screen: "tax-name-translations-codes",
    combos: EN_AR_COMBOS,
    covers: ["features/tax-module/tax-codes-tab.tsx"],
  },
  taxNameTranslationsGroups: {
    screen: "tax-name-translations-groups",
    combos: EN_AR_COMBOS,
    covers: ["features/tax-module/tax-groups-tab.tsx"],
  },
  taxNameTranslationsClasses: {
    screen: "tax-name-translations-classes",
    combos: EN_AR_COMBOS,
    covers: ["features/tax-module/tax-classes-tab.tsx"],
  },
  // #1804: the organization and the app mode moved into the head of the sidebar. The expanded
  // desktop shell is the ordinary dashboard capture; these are the two states it cannot show, and
  // the pair has to stay reachable in both - the collapsed rail keeps an org avatar with the mode
  // icon under it, and the mobile drawer opens with the pair as its first element.
  sidebarCollapsed: {
    screen: "sidebar-collapsed",
    combos: DESKTOP_COMBOS,
  },
  sidebarMobileDrawer: {
    screen: "sidebar-mobile-drawer",
    combos: MOBILE_COMBOS,
  },
  // #1920: the organisation combobox open in the expanded sidebar. Closed, the overflow was
  // the trigger wider than the sidebar; open, the popup also has to stay inside the viewport
  // at sidebar width, in both languages.
  sidebarOrgComboboxOpen: {
    screen: "sidebar-org-combobox-open",
    combos: DESKTOP_COMBOS,
  },
  // #2205: the three dialogs #2199 changed the width class of and could not show a frame for. Each
  // was a dialog whose table a person types into, and each had carried a width that never applied,
  // so the frame is the before-and-after the class change could not offer. The capture asserts the
  // table's own content and that the table fits the container that clips it at desktop, which is the
  // assertion #2199's defect would have failed: a clipped column is a red test, not a frame that
  // looks complete.
  purchaseReturnReceiptDialog: {
    screen: "purchase-return-receipt-dialog",
    combos: ALL_COMBOS,
    covers: ["features/purchase-return-module/receipt-returns-dialog.tsx"],
  },
  supplierCreditNoteCreateDialog: {
    screen: "supplier-credit-note-create-dialog",
    combos: ALL_COMBOS,
    covers: ["features/supplier-credit-note-module/create-note-dialog.tsx"],
  },
  billingReceiptDialog: {
    screen: "billing-receipt-dialog",
    combos: ALL_COMBOS,
    covers: ["features/billing-module/receipt-dialog.tsx"],
  },
  // #2253: Plan and billing while the subscription is trialing - the Trial badge beside the plan
  // name and the locale-formatted trial end date. The routed `billing` screen above cannot show
  // them: its organization is on the e2e default Max plan, active rather than trialing. This scene
  // seeds the trial on its own organization first and asserts the badge before shooting, so a
  // non-trialing organization fails here instead of photographing the active state again.
  billingTrial: {
    screen: "billing-trial",
    combos: ALL_COMBOS,
    covers: ["features/billing-module/billing-page.tsx"],
  },
  // #2268: the shell banner for a suspended organization whose trial also lapsed - the
  // suspended/contact-support sentence with no Renew action. The banner mounts in the dashboard
  // layout, and settings routes bypass that layout entirely (`routes/organization/$orgId/route.tsx`),
  // so it is shot on the shell route; the localised status chip beside the slug lives on Settings,
  // which never renders the banner, so the chip is its own frame below. No routed screen can show
  // either state as seeded: the capture organization is active, so the scene suspends its own
  // organization (and lapses its trial, the issue's exact shape) first and asserts the sentence,
  // the chip and the absent Renew action before shooting.
  suspendedBanner: {
    screen: "suspended-banner",
    combos: ALL_COMBOS,
    covers: ["features/billing-module/billing-banner.tsx"],
  },
  // #2268: the status chip beside the slug on Settings for the same suspended organization, in
  // this locale rather than the raw status value (the Arabic page read "Suspended" in English).
  suspendedStatusChip: {
    screen: "suspended-status-chip",
    combos: ALL_COMBOS,
    covers: ["features/organization/update/update-organization-form.tsx"],
  },
} as const

export const EXPECTED: { screen: string; combos: readonly Combo[] }[] = [
  ...SCREENS.map((screen) => ({ screen: screen.slug, combos: ALL_COMBOS })),
  ...Object.values(EXTRA_CAPTURES).map(({ screen, combos }) => ({
    screen,
    combos,
  })),
]

export const expectedFiles = EXPECTED.flatMap(({ screen, combos }) =>
  combos.map(
    (combo) => `${combo.locale}-${combo.scheme}-${combo.viewport}-${screen}.png`
  )
)
