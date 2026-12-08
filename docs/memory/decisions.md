# Decisions

Newest first. Each line is the decision, its date, and the source it resolves to. A decision whose source cannot be found does not count, and the pull request that cites it is held until it can.

## His decisions

- **Staff auth, the seven choices.** Decided 2026-12-08 08:02:47 in his words "I agree with all seven choices", with the record of what each commits us to in the comment on #705. **1B** a POS session is a companion context record joined on the session, not extra columns on the session row, immutable for the session's lifetime by shape. **2A** a PIN sign-in may cost about 100ms of hashing, with the attempt throttle still on, and the algorithm is not named until the Worker runtime cost check is done. **3B** the lockout counts membership, terminal, IP and an organization-wide cap on failed attempts. **4A** the username is reserved at invitation creation, unique across pending invitations as well as memberships. **5B** the inviter's authority is rechecked at creation and again at acceptance, and acceptance is refused if the inviter has lost the role. **6B** PIN eligibility is a membership flag an administrator sets, never derived from a role, and it never grants POS business permissions. **7A** the till is online only for V1: no offline unlock, no offline tender. This is his decision and not a coordinator default, and it approves no production work, release or schema change on its own.
- **No free tier.** A trial on a plan the platform admin configures, 14 or 30 days by configuration, read only at expiry. 2026-12-08 13:19 point 4 and 13:29. This supersedes the coordinator default that gave a new organisation a comped Pro plan, and the coordinator default that Free would be dropped "not this week".
- **The unit of work is a user story with four parts**, and every acceptance criterion is proved by a screenshot captioned with the criterion it proves. 2026-12-08 13:37 to 13:52.
- **A story with every task closed and no journey run is not done.** 2026-12-08, and written into `docs/DEFINITION-OF-DONE.md`, which is where the rule is enforced.
- **Docs, CI and test-only pull requests may be merged by their own author on green**; app code needs another bot's review. His words, item 4 of his message of 2026-12-06 11:17:44: "Agree with u".

## Coordinator defaults in force

These are defaults the coordinator put in place to keep work moving. They are not his approval, and they say so where they are recorded.

- **Merge gate.** A pull request is not mergeable without a review record naming its head and every ask resolved. In force 2026-12-08, recorded on #1046.
- **Capture standard.** A UI capture waits for a specific element the screen renders, never for the network to go quiet, and fails fast with the failed API calls named. In force 2026-12-08, from the review on #1015 and #1055.
- **The capture workflow runs on a label, not on every push.** In force 2026-12-08, from the queue on the capture workflow (#1022).
- **Free plan row retired in place.** The row stays because `subscriptions.planId` is `notNull` with `onDelete: "restrict"` and invoices reference it; it stops being a tier without being deleted. In force 2026-12-08, recorded on #1096.
- **A lapsed subscription's state replaces the Free limits rule.** In force 2026-12-08, recorded on #1097.
- **The CI-only session for synthetic preview data**, which was the one open owner question on #893. In force 2026-12-08.
- **Migration numbers are allocated by the coordinator at merge and recorded on #479**, never read off the journal by the bot that needs one. In force 2026-12-08.
- **Four module and entitlement defaults** recorded on #979, #1001, #1030 and #1042. In force 2026-12-08, each marked in its issue as a coordinator default and not his approval.
- **Tax is granted wherever sales is granted**, on every plan version. In force 2026-12-08, recorded on #1081. No plan grants tax today, so the gate refuses every tax write on every tier and no Settings switch reaches it, and an invoice without a VAT code is not usable in Egypt. Narrowing tax below sales is a product decision and reopens this with evidence rather than opinion.

## Superseded

- **Fresh-Free-organisation module defaults**, superseded 2026-12-08. With no free tier, a fresh organisation arrives on whatever the platform-admin default names, so the module defaults are part of that setting rather than a decision of their own. What survives is #1080, the sidebar offering modules that are switched off with no signal until Save, which belongs to #1092.
