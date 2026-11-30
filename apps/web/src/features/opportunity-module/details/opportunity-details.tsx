import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  AdvanceOpportunityDialog,
  LoseOpportunityDialog,
  OpportunityButton,
  ReopenOpportunityDialog,
  WinOpportunityDialog,
} from "../forms/index.js"
import { formatDateOnly } from "../lib/format-date.js"
import { formatMinorAmount } from "../lib/money.js"
import { allowedOpportunityActions } from "../lib/opportunity-transitions.js"
import { useOpportunityLabels } from "../lib/use-opportunity-labels.js"
import {
  useLead,
  useLinkedParty,
  useMemberNames,
  useOpportunity,
  useOpportunityAbilities,
} from "../opportunity-api.js"
import {
  OpportunityDetailsView,
  type OpportunityDetailsViewCopy,
} from "./opportunity-details-view.js"

export type OpportunityDetailsProps = {
  orgId: string
  opportunityId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
  /** The route decides where "View customer" goes. */
  onViewParty?: (partyId: string) => void
}

// Composition only: strings + API behavior wired into the pure view.
export function OpportunityDetails({
  orgId,
  opportunityId,
  onBack,
  onViewParty,
}: OpportunityDetailsProps) {
  const { t, i18n } = useTranslation("opportunity")
  const { opportunity, isLoading, error } = useOpportunity(orgId, opportunityId)
  const { lead } = useLead(orgId, opportunity?.leadId ?? null)
  const { party } = useLinkedParty(orgId, opportunity?.partyId ?? null)
  const { getOwnerName } = useMemberNames(orgId)
  const abilities = useOpportunityAbilities(orgId)
  const { getStageLabel } = useOpportunityLabels()

  const [isAdvanceOpen, setIsAdvanceOpen] = useState(false)
  const [isWinOpen, setIsWinOpen] = useState(false)
  const [isLoseOpen, setIsLoseOpen] = useState(false)
  const [isReopenOpen, setIsReopenOpen] = useState(false)

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(
      new Date(iso)
    )

  const allowed = opportunity
    ? allowedOpportunityActions(opportunity.stage, Boolean(opportunity.partyId))
    : null
  const partyId = opportunity?.partyId ?? null
  // NEGOTIATION without a converted party: the Win button is offered but
  // disabled, with a hint explaining why (the server still enforces it).
  const showWin =
    abilities.canWin &&
    allowed !== null &&
    (allowed.canWin || allowed.winNeedsParty)
  const winHint =
    showWin && allowed?.winNeedsParty ? t("win.requiresParty") : null

  const copy: OpportunityDetailsViewCopy = {
    backLabel: t("details.back"),
    titleLabel: t("details.titleLabel"),
    amountLabel: t("details.amountLabel"),
    expectedCloseDateLabel: t("details.expectedCloseDateLabel"),
    leadLabel: t("details.leadLabel"),
    ownerLabel: t("details.ownerLabel"),
    partyLabel: t("details.partyLabel"),
    stageLabel: t("details.stageLabel"),
    createdLabel: t("details.createdAt"),
    updatedLabel: t("details.updatedAt"),
    lostReasonLabel: t("details.lostReasonLabel"),
    wonAtLabel: t("details.wonAtLabel"),
    lostAtLabel: t("details.lostAtLabel"),
    timelineTitle: t("details.timelineTitle"),
    timelineCreated: t("details.timelineCreated"),
    timelineCurrentStage: t("details.timelineCurrentStage"),
    viewPartyLabel: t("details.viewPartyLabel"),
  }

  const actions = opportunity ? (
    <>
      {abilities.canUpdate ? (
        <OpportunityButton orgId={orgId} opportunityId={opportunity.id} />
      ) : null}
      {abilities.canUpdate && allowed?.canAdvance ? (
        <Button type="button" onClick={() => setIsAdvanceOpen(true)}>
          {t("actions.advance")}
        </Button>
      ) : null}
      {showWin ? (
        <Button
          type="button"
          onClick={() => setIsWinOpen(true)}
          disabled={allowed?.winNeedsParty ?? false}
        >
          {t("actions.win")}
        </Button>
      ) : null}
      {abilities.canLose && allowed?.canLose ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsLoseOpen(true)}
        >
          {t("actions.lose")}
        </Button>
      ) : null}
      {abilities.canUpdate && allowed?.canReopen ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => setIsReopenOpen(true)}
        >
          {t("actions.reopen")}
        </Button>
      ) : null}
    </>
  ) : undefined

  return (
    <>
      <OpportunityDetailsView
        opportunity={opportunity}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={opportunity ? getStageLabel(opportunity.stage) : ""}
        amountLabel={
          opportunity
            ? formatMinorAmount(
                opportunity.amountMinor,
                opportunity.currencyCode,
                i18n.language
              )
            : ""
        }
        expectedCloseDateLabel={
          opportunity?.expectedCloseDate
            ? formatDateOnly(opportunity.expectedCloseDate, i18n.language)
            : "—"
        }
        leadName={lead?.displayName ? lead.displayName : null}
        ownerName={opportunity ? getOwnerName(opportunity.ownerId) : null}
        partyName={party?.displayName ?? null}
        unknownLead={t("labels.unknownLead")}
        unknownOwner={t("labels.unknownOwner")}
        unknownParty={t("labels.unknownParty")}
        createdAt={opportunity ? formatDate(opportunity.createdAt) : ""}
        updatedAt={opportunity ? formatDate(opportunity.updatedAt) : ""}
        wonAt={opportunity?.wonAt ? formatDate(opportunity.wonAt) : null}
        lostAt={opportunity?.lostAt ? formatDate(opportunity.lostAt) : null}
        onBack={onBack}
        onViewParty={
          partyId && onViewParty ? () => onViewParty(partyId) : undefined
        }
        actions={actions}
        winHint={winHint}
      />

      {opportunity ? (
        <AdvanceOpportunityDialog
          orgId={orgId}
          opportunity={opportunity}
          open={isAdvanceOpen}
          onOpenChange={setIsAdvanceOpen}
          onSuccess={() => setIsAdvanceOpen(false)}
        />
      ) : null}

      {opportunity ? (
        <WinOpportunityDialog
          orgId={orgId}
          opportunity={opportunity}
          open={isWinOpen}
          onOpenChange={setIsWinOpen}
          onSuccess={() => setIsWinOpen(false)}
        />
      ) : null}

      {opportunity ? (
        <LoseOpportunityDialog
          orgId={orgId}
          opportunity={opportunity}
          open={isLoseOpen}
          onOpenChange={setIsLoseOpen}
          onSuccess={() => setIsLoseOpen(false)}
        />
      ) : null}

      {opportunity ? (
        <ReopenOpportunityDialog
          orgId={orgId}
          opportunity={opportunity}
          open={isReopenOpen}
          onOpenChange={setIsReopenOpen}
          onSuccess={() => setIsReopenOpen(false)}
        />
      ) : null}
    </>
  )
}
