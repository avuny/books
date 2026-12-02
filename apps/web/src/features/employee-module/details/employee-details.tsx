import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  EmployeeButton,
  TerminateEmployeeDialog,
} from "../forms/index.js"
import {
  useDeleteEmployeeMutation,
  useEmployee,
  useEmployeeAbilities,
  useEmployeeNames,
  useUpdateEmployeeMutation,
} from "../employee-api.js"
import {
  describeSensitiveField,
  getEmployeeDisplayName,
} from "../lib/employee-preview.js"
import { allowedEmployeeActions } from "../lib/employee-transitions.js"
import { useEmployeeLabels } from "../lib/use-employee-labels.js"
import {
  EmployeeDetailsView,
  type EmployeeDetailsViewCopy,
} from "./employee-details-view.js"

export type EmployeeDetailsProps = {
  orgId: string
  employeeId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function EmployeeDetails({
  orgId,
  employeeId,
  onBack,
}: EmployeeDetailsProps) {
  const { t, i18n } = useTranslation("employee")
  const { employee, isLoading, error } = useEmployee(orgId, employeeId)
  const abilities = useEmployeeAbilities(orgId)
  const { getStatusLabel } = useEmployeeLabels()
  const { getEmployeeName } = useEmployeeNames(orgId)

  const [isTerminateOpen, setIsTerminateOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const updateMutation = useUpdateEmployeeMutation(orgId)
  const deleteMutation = useDeleteEmployeeMutation(orgId)

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso))
    } catch {
      return iso
    }
  }
  const formatDay = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
      }).format(new Date(iso))
    } catch {
      return iso
    }
  }

  const allowed = employee ? allowedEmployeeActions(employee.status) : null
  const busy = updateMutation.isPending || deleteMutation.isPending

  const handleStatus = async (status: "ACTIVE" | "SUSPENDED") => {
    if (!employee) return
    setActionError(null)
    try {
      await updateMutation.mutateAsync({
        orgId,
        employeeId: employee.id,
        data: { status },
      })
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const handleDelete = async () => {
    if (!employee) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, employeeId: employee.id })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const copy: EmployeeDetailsViewCopy = {
    backLabel: t("details.back"),
    tabs: {
      profile: t("details.tabs.profile"),
      employment: t("details.tabs.employment"),
      history: t("details.tabs.history"),
      contacts: t("details.tabs.contacts"),
    },
    tabsLabel: t("details.tabs.aria"),
    profileTitle: t("details.profileTitle"),
    employmentTitle: t("details.employmentTitle"),
    historyTitle: t("details.historyTitle"),
    contactsTitle: t("details.contactsTitle"),
    codeLabel: t("fields.code.label"),
    firstNameLabel: t("fields.firstNameEn.label"),
    lastNameLabel: t("fields.lastNameEn.label"),
    firstNameArLabel: t("fields.firstNameAr.label"),
    lastNameArLabel: t("fields.lastNameAr.label"),
    emailLabel: t("fields.email.label"),
    phoneLabel: t("fields.phone.label"),
    nationalIdLabel: t("fields.nationalId.label"),
    birthDateLabel: t("fields.birthDate.label"),
    hireDateLabel: t("fields.hireDate.label"),
    statusLabel: t("fields.status.label"),
    departmentLabel: t("fields.departmentId.label"),
    positionLabel: t("fields.positionId.label"),
    branchLabel: t("fields.branchId.label"),
    managerLabel: t("fields.managerId.label"),
    userLabel: t("fields.userId.label"),
    partyLabel: t("fields.partyId.label"),
    terminationDateLabel: t("fields.terminationDate.label"),
    terminationReasonLabel: t("fields.terminationReason.label"),
    timelineCreated: t("details.timelineCreated"),
    timelineCurrentStatus: t("details.timelineCurrentStatus"),
    noHistory: t("details.noHistory"),
    noEmergencyContacts: t("details.noEmergencyContacts"),
    documentsHiddenNote: t("details.documentsHiddenNote"),
    maskedReason: t("details.maskedReason"),
    createdLabel: t("details.createdAt"),
    updatedLabel: t("details.updatedAt"),
  }

  const actions = employee ? (
    <>
      {allowed?.canActivate && abilities.canUpdate ? (
        <Button
          type="button"
          onClick={() => handleStatus("ACTIVE")}
          disabled={busy}
        >
          {t("actions.activate")}
        </Button>
      ) : null}
      {allowed?.canSuspend && abilities.canUpdate ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => handleStatus("SUSPENDED")}
          disabled={busy}
        >
          {t("actions.suspend")}
        </Button>
      ) : null}
      {allowed?.canTerminate && abilities.canTerminate ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setActionError(null)
            setIsTerminateOpen(true)
          }}
          disabled={busy}
        >
          {t("actions.terminate")}
        </Button>
      ) : null}
      {allowed?.canEdit && abilities.canUpdate ? (
        <EmployeeButton orgId={orgId} employeeId={employee.id} />
      ) : null}
      {allowed?.canDelete && abilities.canDelete ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDeleteError(null)
            setIsDeleteOpen(true)
          }}
          disabled={busy}
        >
          {t("actions.delete")}
        </Button>
      ) : null}
    </>
  ) : undefined

  return (
    <>
      {actionError ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {actionError}
        </p>
      ) : null}

      <EmployeeDetailsView
        employee={employee}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        statusLabel={employee ? getStatusLabel(employee.status) : ""}
        managerName={
          employee?.managerId ? getEmployeeName(employee.managerId) : null
        }
        unknownManager={t("table.unknownManager")}
        nationalId={describeSensitiveField({
          value: employee?.nationalId ?? null,
          canReadSensitive: abilities.canReadSensitive,
          maskedLabel: t("details.maskedLabel"),
          emptyLabel: "—",
        })}
        birthDate={describeSensitiveField({
          value: employee?.birthDate ?? null,
          canReadSensitive: abilities.canReadSensitive,
          maskedLabel: t("details.maskedLabel"),
          emptyLabel: "—",
        })}
        createdAt={employee ? formatDate(employee.createdAt) : ""}
        updatedAt={employee ? formatDate(employee.updatedAt) : ""}
        terminationDate={
          employee?.terminationDate
            ? formatDay(employee.terminationDate)
            : ""
        }
        hireDate={employee?.hireDate ? formatDay(employee.hireDate) : ""}
        onBack={onBack}
        actions={actions}
      />

      {employee ? (
        <TerminateEmployeeDialog
          orgId={orgId}
          employee={employee}
          open={isTerminateOpen}
          onOpenChange={setIsTerminateOpen}
        />
      ) : null}

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("delete.title")}
        description={
          deleteError ??
          t("delete.description", {
            name: employee ? getEmployeeDisplayName(employee) : "",
          })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
