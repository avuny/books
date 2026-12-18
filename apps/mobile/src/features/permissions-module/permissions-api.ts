/**
 * My-permissions API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP
 * envelope.
 *
 * Endpoint (verified against the server routes on this branch):
 * - GET /roles/me/organizations/{orgId}/permissions
 *   (`/roles` mount in `apps/server/src/api/routes.ts`; route path
 *   `/me/organizations/{orgId}/permissions` in
 *   `apps/server/src/api/modules/role/hono-routes/my-permissions.route.ts`,
 *   response `MyPermissionsDtoSchema` from `@avuny/contracts/role`).
 * Auth only, no permission required — it is how the app learns what
 * the user may do. The response is per-user, per-org; the query key
 * is per org, so switching orgs refetches and the cache never leaks
 * one org's permissions into another.
 *
 * The hook returns a contracts `PermissionSnapshot` (`isOwner` +
 * statements), not the raw DTO: the DTO's statement tokens are plain
 * strings, while the snapshot type carries the catalog-typed tokens
 * the contracts `hasPermission` evaluator takes. A token the catalog
 * does not know survives the conversion unchanged; it is inert in
 * practice because gating only ever checks keys derived from the
 * catalog (`permissionKeyFor`), so no UI code ever asks for it.
 */
import { useQuery } from '@tanstack/react-query';
import {
  MyPermissionsDtoSchema,
  type MyPermissionsDto,
  type PermissionSnapshot,
  type PermissionStatement,
} from '@avuny/contracts/role';
import { z } from '@avuny/zod';
import { apiClient } from '../../api/client';

const MyPermissionsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: MyPermissionsDtoSchema,
});

/**
 * DTO → snapshot. The token cast is safe at this boundary: the DTO
 * was just validated by `MyPermissionsDtoSchema`, and the evaluator
 * only ever compares tokens for equality (plus `*`). Gating only
 * checks catalog-derived keys, so a token the catalog does not know
 * is never asked for and stays inert.
 */
export const toPermissionSnapshot = (
  dto: MyPermissionsDto,
): PermissionSnapshot => ({
  isOwner: dto.isOwner,
  statements: dto.statements.map(
    (s) =>
      ({
        effect: s.effect,
        resource: s.resource,
        action: s.action,
        resourceId: s.resourceId,
      }) as PermissionStatement,
  ),
});

/** Reject a malformed permissions envelope rather than gating on wrong data. */
export const normalizeMyPermissions = (data: unknown): PermissionSnapshot =>
  toPermissionSnapshot(MyPermissionsEnvelopeSchema.parse(data).data);

export const getMyPermissionsQueryKey = (orgId: string) =>
  ['my-permissions', orgId] as const;

export function useMyPermissions(
  orgId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: getMyPermissionsQueryKey(orgId),
    queryFn: async () =>
      normalizeMyPermissions(
        await apiClient.get(`/roles/me/organizations/${orgId}/permissions`),
      ),
    enabled: (options?.enabled ?? true) && orgId !== '',
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
}
