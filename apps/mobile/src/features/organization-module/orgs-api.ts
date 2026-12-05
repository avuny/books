/**
 * Organization-switcher API layer — the only file in this feature that knows
 * the hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 *
 * Endpoint (verified against the server routes on this branch):
 * - GET /organization-users/me/organizations
 *   (`/organization-users` mount in `apps/server/src/api/routes.ts`; route
 *   path `/me/organizations` in
 *   `apps/server/src/api/modules/organization-user/hono-routes/
 *   my-organization-list.route.ts`, response
 *   `MyOrganizationListResponseSchema` from
 *   `@avuny/contracts/organization-user`).
 * Lists the organizations the current user belongs to, most recent first.
 * Validated against the contracts Zod schema; the `{ success: true, data }`
 * envelope the server sends is validated too (see `resultToResponse` in
 * `packages/utils/src/response.ts`).
 */
import { useQuery } from '@tanstack/react-query';
import {
  MyOrganizationListResponseSchema,
  type MyOrganizationDto,
} from '@avuny/contracts/organization-user';
import { z } from '@avuny/zod';
import { apiClient } from '../../api/client';

const MyOrganizationsEnvelopeSchema = z.object({
  success: z.literal(true),
  data: MyOrganizationListResponseSchema,
});

/** Reject a malformed envelope rather than rendering a wrong org list. */
export const normalizeMyOrganizations = (data: unknown): MyOrganizationDto[] =>
  MyOrganizationsEnvelopeSchema.parse(data).data.items;

export const getMyOrganizationsQueryKey = () =>
  ['me', 'organizations'] as const;

export function useMyOrganizations(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: getMyOrganizationsQueryKey(),
    queryFn: async () =>
      normalizeMyOrganizations(
        await apiClient.get('/organization-users/me/organizations'),
      ),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    // Per-user endpoint: do not call it without a signed-in user.
    // The org provider gates on the session; default stays enabled so
    // existing callers are unaffected.
    enabled: options?.enabled ?? true,
  });
}
