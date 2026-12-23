# POS graduation checklist (#624, P8)

This checklist operationalises the five P8 checkboxes in
[IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md). It is a gate record, not a
graduation: **nothing in this file graduates POS**, and the flip itself is a
separate, coordinator/owner-gated pull request that may only be opened when
every box below is evidenced. Until then POS stays `status: "beta"` in
`packages/contracts/src/modes/registry.ts`, its destinations
(`pos.terminal`, `pos.sale-history`) stay out of `APP_MODULE_CATALOG`, and no
Business Application version can publish a POS assignment.

Each item names its evidence owner. A box is ticked only with a run, a
capture, or a quoted response at an exact head — never a code read alone —
and the evidence is linked from [PROGRESS.md](./PROGRESS.md) and
[TEST-PLAN.md](./TEST-PLAN.md) §8.

## A. Code flip set (the graduation PR itself)

Owner: the agent the coordinator assigns the flip to; sequencing and the
go/no-go are the coordinator's, release to `main` stays the owner's.

- [ ] Registry: POS `status: "beta"` → `"ga"` in
      `packages/contracts/src/modes/registry.ts`; `layout: "pos"` unchanged.
- [ ] `APP_MODULE_DETAILS` entries added for both destinations
      (`pos.terminal`, `pos.sale-history`). A `ga` flip without them throws in
      `deriveAppModuleCatalog` ("has no catalog details"), so the flip and the
      details land in the same PR, never separately.
- [ ] Derived catalog entries carry `layouts: ["pos"]`, and the catalog seed
      creates the new snapshot generation (hash change). Pre-graduation versions
      keep resolving against the snapshot generation they pinned at publish.
- [ ] `ready.mobile` stays `false` on the mode and both destinations;
      `ready.web` stays `true`. Graduation is not a mobile claim (criterion 6).
- [ ] `viewerDefaultAccess` stays `false`; POS is never the fallback/default
      mode and is never inferred from a stale or missing preference. The
      never-fallback and never-persist-POS pins stay green.
- [x] Publish layout guard merged and green before the flip (#1890 merged 2026-12-20): a draft cannot
      publish a standard-layout module into a pos-layout mode, nor a pos-layout
      mode as the fallback (agent-009, #1890). Without it, graduation would admit
      POS destinations while still allowing wrong-layout assignments.

## B. Shell evidence (agent-019)

- [ ] Catalog/readiness truth pinned: beta POS destinations absent from
      `APP_MODULE_CATALOG`, no shipped `layouts: ["pos"]` entry, synthetic
      ga-flip admits both destinations only with details present (#1892).
- [x] Specialised POS layout frame in the web shell: a pos-layout mode
      renders the minimal frame, standard modes unchanged, en/ar captures from
      the PR's own head (#1895, merged 2026-12-20).
- [ ] Mode-config version-revert proof (criterion 7, shell leg):
      `version-revert.int.test.ts` POS-shaped case — a published standard
      composition, a later published version adding a pos-layout mode with no
      catalog assignments, then revert to the standard version and publish as
      the next number with full composition equality (modes incl. layout,
      sections, module assignments, widget assignments), the intermediate
      version untouched, audit chain intact. Limitation, stated plainly: the
      pos-layout mode carries **no catalog assignments**, because before
      graduation the catalog has no POS entry and the #1890 guard will refuse
      standard entries in a pos mode. A published version containing an actual
      `pos.terminal` assignment can only be reverted after graduation, and that
      proof belongs to the flip PR or its immediate follow-up.
- [ ] Org-pin rollback already evidenced (#734,
      `organization-rollout.service.int.test.ts`): re-pin to the previous
      published version, retired-previous refusal, audit. It touches only the
      organisation assignment and audit rows.

## C. POS-half evidence (agent-009)

- [ ] Criterion 2 non-grant fixture: POS mode/destination visibility grants
      no `create:sales-order`, payment, or register access; viewer default
      denied; every sale step re-authorises independently.
- [ ] Criterion 3/4 cart safety: a non-empty cart cannot be left silently —
      preserve/park/cancel (#1891) — and a preserved transaction survives
      navigation, restart, and reconnect. Client-side preserve alone is not the
      restart/reconnect leg.
- [ ] Register/branch/shift/tender authorisation enforced independently of
      mode visibility (#682–#686, #658–#660; criterion 5).
- [ ] Durable transaction persistence, and with it the criterion 7
      durable-transaction leg: POS rollback does not discard durable
      transactions. **This leg is agent-009's POS half and is not evidenced by
      the shell revert proof in §B**, whose fixture seeds no tenant tables and
      whose write set is Business Application tables only by construction.
- [ ] Offline claim boundary stated: POS destinations are `online_only`;
      no offline capability is advertised before the transaction path passes
      offline tests.

## D. Revert / rollback runbook (after graduation)

Owner: platform admin operating the editor; the mechanics below already
exist (SPEC §6.3) and are proven for the shell leg in §B.

1. **Revert away from POS (always available).** Revert the application to
   the last pre-POS published version: the revert clones that version into
   a new draft (nothing is published by the revert itself), the admin
   reviews it, and the ordinary publish path issues it as max+1. Published
   history is never mutated or renumbered. This direction always
   validates, because the pre-POS composition names only standard catalog
   entries.
2. **Org-pin rollback (per organisation).** Roll the organisation's pin
   back to its previous published version; the two pins swap, so a second
   rollback goes forward again. The previous version must still be
   `published` — retire it only after no organisation needs it as a
   rollback target.
3. **Revert towards POS after un-graduation (the asymmetry).** Publish
   re-validates the restored draft against the _current_ catalog snapshot.
   If POS has been un-graduated (destinations left the catalog), reverting
   to a POS-containing version produces a draft that then fails publish
   validation. That is the intended safety property, not a bug: history
   stays readable, but it cannot be re-published until the catalog admits
   those entries again. Do not work around it by editing published rows.
4. **Retire, never delete.** Versions, mode identities, and assignments are
   retired/archived, never hard-deleted; retired mode keys are never
   reused. Rollback never deletes business data, and (per §C) must be
   proven not to discard durable POS transactions before graduation.

## E. Explicit non-claims

Until the corresponding box above is ticked with evidence:

- Criterion 1's positive leg (a Business Application _can_ publish a POS
  assignment when the catalog entry is active and supported) is not
  claimed; only the negative leg (it cannot today) is pinned.
- Criterion 7 is not closed: the shell leg (mode-config revert + org-pin
  rollback) is evidenced, the durable-transaction leg is carried to the
  POS half.
- #624 is not closed by the shell half. Closure scope and carry-over
  wording need the coordinator's R2 ruling; readiness semantics (R1) gate
  the slice-0 merge, not this checklist.
- No mobile POS, no offline POS, and no production rollout are implied by
  graduation of the web catalog entry.
