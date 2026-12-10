/**
 * Organization-switcher types. Re-exported from contracts — never redefined here.
 */
import type { z } from '@avuny/zod';
import type { MyOrganizationListResponseSchema } from '@avuny/contracts/organization-user';

export type { MyOrganizationDto } from '@avuny/contracts/organization-user';
export type MyOrganizationListResponse = z.infer<
  typeof MyOrganizationListResponseSchema
>;
