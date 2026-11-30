import { useCallback, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  AdvanceOpportunityDialog,
  LoseOpportunityDialog,
  WinOpportunityDialog,
} from "../forms/index.js"
import { formatDateOnly } from "../lib/format-date.js"
import { formatMinorAmount } from "../lib/money.js"
import { allowedOpportunityActions } from "../lib/opportunity-transitions.js"
import { useOpportunityLabels } from "../lib/use-opportunity-labels.js"
import {
  useLeadNames,
  useMemberNames,
  useOpportunityAbilities,
  useOpportunityPipelineQuery,
} from "../opportunity-api.js"
import {
  OPPORTUNITY_STAGES,
  type OpportunityDto,
  type OpportunityListItemDto,
  type OpportunityOpenStage,
  type PipelineStageSummary,
} from "../types.js"
import type { OpportunityCardProps } from "./opportunity-card.js"
import {
  PipelineBoardView,
  type PipelineBoardColumn,
} from "./pipeline-board-view.js"
import { PipelineReport } from "./pipeline-report.js"

export interface PipelineBoardProps {
  orgId: string
  onBack: () => void
  onViewOpportunity: (id: string) => void
}

/**
 * List rows carry no lost reason; the dialogs take the detail DTO, which is
 * the list item plus `lostReason: null`.
 */
function toOpportunityDto(item: OpportunityListItemDto): OpportunityDto {
  return { ...item, lostReason: null }
}

// Composition only: strings + API behavior wired into the pure board view.
// Stage moves go only through the advance dialog (DEAL-R6): a drop opens the
// dialog and never PATCHes a stage directly. WON/LOST are not drop targets;
// Win/Lose are explicit buttons on NEGOTIATION cards.
export function PipelineBoard({
  orgId,
  onBack,
  onViewOpportunity,
}: PipelineBoardProps) {
  const { t, i18n } = useTranslation("opportunity")
  const { stages, items, isLoading, error } = useOpportunityPipelineQuery(orgId)
  const { getLeadName } = useLeadNames(orgId)
  const { getOwnerName } = useMemberNames(orgId)
  const abilities = useOpportunityAbilities(orgId)
  const { getStageLabel } = useOpportunityLabels()

  const [pendingMove, setPendingMove] = useState<{
    opportunity: OpportunityListItemDto
    targetStage: OpportunityOpenStage
  } | null>(null)
  const [winTarget, setWinTarget] = useState<OpportunityListItemDto | null>(
    null
  )
  const [loseTarget, setLoseTarget] = useState<OpportunityListItemDto | null>(
    null
  )

  const formatDate = useCallback(
    (iso: string) => formatDateOnly(iso, i18n.language),
    [i18n.language]
  )

  const formatTotal = useCallback(
    (totals: PipelineStageSummary["totals"]) =>
      totals
        .map((total) =>
          formatMinorAmount(
            total.amountMinor,
            total.currencyCode,
            i18n.language
          )
        )
        .join(" · "),
    [i18n.language]
  )

  const buildCardProps = useCallback(
    (item: OpportunityListItemDto): OpportunityCardProps => {
      const allowed = allowedOpportunityActions(
        item.stage,
        Boolean(item.partyId)
      )
      const isNegotiation = item.stage === "NEGOTIATION"
      return {
        opportunity: item,
        leadName: getLeadName(item.leadId) ?? t("labels.unknownLead"),
        ownerName: getOwnerName(item.ownerId) ?? t("labels.unknownOwner"),
        amountLabel: formatMinorAmount(
          item.amountMinor,
          item.currencyCode,
          i18n.language
        ),
        expectedCloseDateLabel: item.expectedCloseDate
          ? formatDate(item.expectedCloseDate)
          : "",
        draggable: allowed.canAdvance && abilities.canUpdate,
        onClick: () => onViewOpportunity(item.id),
        onWin:
          isNegotiation && abilities.canWin
            ? () => {
                if (!item.partyId) return
                setWinTarget(item)
              }
            : undefined,
        onLose:
          isNegotiation && abilities.canLose
            ? () => setLoseTarget(item)
            : undefined,
        winLabel: t("actions.win"),
        loseLabel: t("actions.lose"),
        winDisabled: allowed.winNeedsParty,
        winHint: allowed.winNeedsParty ? t("win.requiresParty") : undefined,
      }
    },
    [
      abilities.canLose,
      abilities.canUpdate,
      abilities.canWin,
      formatDate,
      getLeadName,
      getOwnerName,
      i18n.language,
      onViewOpportunity,
      t,
    ]
  )

  const columns: PipelineBoardColumn[] = useMemo(
    () =>
      OPPORTUNITY_STAGES.map((stage) => {
        const summary = stages.find((item) => item.stage === stage)
        return {
          stage,
          label: getStageLabel(stage),
          count: summary?.count ?? 0,
          totalLabel: formatTotal(summary?.totals ?? []),
          cards: items
            .filter((item) => item.stage === stage)
            .map(buildCardProps),
        }
      }),
    [stages, items, getStageLabel, formatTotal, buildCardProps]
  )

  const handleDropCard = useCallback(
    (opportunityId: string, targetStage: OpportunityOpenStage) => {
      if (!abilities.canUpdate) return
      const opportunity = items.find((item) => item.id === opportunityId)
      if (!opportunity || opportunity.stage === targetStage) return
      setPendingMove({ opportunity, targetStage })
    },
    [abilities.canUpdate, items]
  )

  return (
    <div className="flex flex-col gap-4">
      <PipelineReport orgId={orgId} />

      <PipelineBoardView
        columns={columns}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={{
          title: t("pipeline.title"),
          description: t("pipeline.description"),
          backLabel: t("pipeline.back"),
          emptyStage: t("pipeline.emptyStage"),
          totalLabel: t("pipeline.total"),
        }}
        onBack={onBack}
        onDropCard={handleDropCard}
      />

      {pendingMove ? (
        <AdvanceOpportunityDialog
          orgId={orgId}
          opportunity={toOpportunityDto(pendingMove.opportunity)}
          open
          onOpenChange={(open) => {
            if (!open) setPendingMove(null)
          }}
          onSuccess={() => setPendingMove(null)}
          initialStage={pendingMove.targetStage}
        />
      ) : null}

      {winTarget ? (
        <WinOpportunityDialog
          orgId={orgId}
          opportunity={toOpportunityDto(winTarget)}
          open
          onOpenChange={(open) => {
            if (!open) setWinTarget(null)
          }}
          onSuccess={() => setWinTarget(null)}
        />
      ) : null}

      {loseTarget ? (
        <LoseOpportunityDialog
          orgId={orgId}
          opportunity={toOpportunityDto(loseTarget)}
          open
          onOpenChange={(open) => {
            if (!open) setLoseTarget(null)
          }}
          onSuccess={() => setLoseTarget(null)}
        />
      ) : null}
    </div>
  )
}
