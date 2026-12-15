/**
 * The only file in this module that talks to the server. The attachment routes carry raw file
 * bytes, so they are not in the generated client: this file calls them through the shared
 * authenticated HTTP instance and returns normalized values.
 */
import { useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import { AXIOS_INSTANCE } from "@/mutator/axios-instance"
import { useGetMyPermissions } from "@/api"

import type { AttachmentDto, AttachmentTargetType } from "./types"

const base = (orgId: string) =>
  `/api/attachment/organizations/${orgId}/attachments`

const READ: Record<string, string> = {
  sales_invoice: "read:sales-invoice",
  vendor_bill: "read:vendor-bill",
  item: "read:item",
  // Receipts on an expense claim (HR 07, #470): the attachments
  // module stores the bytes; HR never stores file bytes (EXP-04).
  hr_expense_claim: "read:hr-expense-claim",
  // Certificate documents (HR 11, #475, D-TRN-7): the attachments
  // module stores the bytes; HR never stores file bytes.
  hr_certification: "read:hr-certification",
}
const WRITE: Record<string, string> = {
  sales_invoice: "update:sales-invoice",
  vendor_bill: "update:vendor-bill",
  item: "update:item",
  hr_expense_claim: "update:hr-expense-claim",
  hr_certification: "update:hr-certification",
}

const listKey = (orgId: string, type: string, id: string) =>
  ["attachments", orgId, type, id] as const

/** The server enforces the target's own permission. This only decides which buttons to show. */
export function useAttachmentAbilities(
  orgId: string,
  targetType: AttachmentTargetType
) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) return { canRead: false, canWrite: false }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map((x) => ({
        effect: x.effect === "deny" ? ("deny" as const) : ("allow" as const),
        resource: x.resource as never,
        action: x.action as never,
        resourceId: x.resourceId ?? "*",
      })),
    }
    return {
      canRead: hasPermission(s, READ[targetType] as never),
      canWrite: hasPermission(s, WRITE[targetType] as never),
    }
  }, [snapshot, targetType])
}

export function useAttachments(
  orgId: string,
  targetType: AttachmentTargetType,
  targetId: string,
  enabled = true
) {
  const query = useQuery({
    queryKey: listKey(orgId, targetType, targetId),
    enabled,
    queryFn: async () => {
      const res = await AXIOS_INSTANCE.get(base(orgId), {
        params: { targetType, targetId },
      })
      return (res.data?.data?.items ?? []) as AttachmentDto[]
    },
  })
  return {
    items: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
  }
}

function useRefresh(
  orgId: string,
  targetType: AttachmentTargetType,
  targetId: string
) {
  const qc = useQueryClient()
  return () =>
    qc.invalidateQueries({ queryKey: listKey(orgId, targetType, targetId) })
}

export function useUploadAttachment(
  orgId: string,
  targetType: AttachmentTargetType,
  targetId: string
) {
  const refresh = useRefresh(orgId, targetType, targetId)
  return useMutation({
    mutationFn: async (file: File) => {
      const res = await AXIOS_INSTANCE.post(base(orgId), file, {
        params: { targetType, targetId, fileName: file.name },
        headers: { "Content-Type": "application/octet-stream" },
        transformRequest: [(data: unknown) => data],
      })
      return res.data?.data as AttachmentDto
    },
    onSuccess: refresh,
  })
}

export function useDeleteAttachment(
  orgId: string,
  targetType: AttachmentTargetType,
  targetId: string
) {
  const refresh = useRefresh(orgId, targetType, targetId)
  return useMutation({
    mutationFn: async (id: string) => {
      await AXIOS_INSTANCE.delete(`${base(orgId)}/${id}`)
    },
    onSuccess: refresh,
  })
}

export function useRestoreAttachment(
  orgId: string,
  targetType: AttachmentTargetType,
  targetId: string
) {
  const refresh = useRefresh(orgId, targetType, targetId)
  return useMutation({
    mutationFn: async (id: string) => {
      await AXIOS_INSTANCE.post(`${base(orgId)}/${id}/restore`)
    },
    onSuccess: refresh,
  })
}

/** Downloads through the authenticated instance, then hands the bytes to the browser as a file. */
export async function downloadAttachmentFile(
  orgId: string,
  item: Pick<AttachmentDto, "id" | "fileName">
) {
  const res = await AXIOS_INSTANCE.get(`${base(orgId)}/${item.id}/download`, {
    responseType: "blob",
  })
  const url = URL.createObjectURL(res.data as Blob)
  const a = document.createElement("a")
  a.href = url
  a.download = item.fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export type ArchiveManifest = {
  totalFiles: number
  totalBytes: number
  parts: { part: number; files: number; bytes: number }[]
}

/** The archive is for organization administrators. The server enforces it, this only hides the card. */
export function useCanDownloadArchive(orgId: string) {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) return false
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: (snapshot.statements ?? []).map((x) => ({
        effect: x.effect === "deny" ? ("deny" as const) : ("allow" as const),
        resource: x.resource as never,
        action: x.action as never,
        resourceId: x.resourceId ?? "*",
      })),
    }
    return hasPermission(s, "update:organization" as never)
  }, [snapshot])
}

export async function fetchArchiveManifest(
  orgId: string
): Promise<ArchiveManifest> {
  const res = await AXIOS_INSTANCE.get(`${base(orgId)}/archive`)
  return res.data?.data as ArchiveManifest
}

/** Downloads one ZIP part through the authenticated instance and hands it to the browser. */
export async function downloadArchivePart(orgId: string, part: number) {
  const res = await AXIOS_INSTANCE.get(`${base(orgId)}/archive/${part}`, {
    responseType: "blob",
  })
  const disposition = String(res.headers["content-disposition"] ?? "")
  const name =
    /filename="([^"]+)"/.exec(disposition)?.[1] ??
    `attachments-part-${part}.zip`
  const url = URL.createObjectURL(res.data as Blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
