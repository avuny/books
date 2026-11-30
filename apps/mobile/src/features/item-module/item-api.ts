import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';

/**
 * Only this file knows the generated / hand-written API client.
 * Mirrors apps/web/src/features/item-module/item-api.ts.
 * Reads go to local SQLite first when offline — see src/lib/sync.
 * This hook is the online path; offline reads are in src/lib/db.
 */
export function useListItems(orgId: string) {
  return useQuery({
    queryKey: ['items', orgId],
    queryFn: () => apiClient.get(`/organizations/${orgId}/items`),
  });
}

export function useGetItem(orgId: string, itemId: string) {
  return useQuery({
    queryKey: ['items', orgId, itemId],
    queryFn: () => apiClient.get(`/organizations/${orgId}/items/${itemId}`),
  });
}
