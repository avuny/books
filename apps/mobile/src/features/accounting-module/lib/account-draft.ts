/**
 * Pure account draft validation. No React Native import, so vitest can
 * test it without native mocks. Used by `forms/account-create-form.tsx`.
 * Validates with the contracts schema (the same schema the server
 * validates with); every failure comes back per field so the form can
 * highlight the field instead of showing the first problem only.
 */
import { CreateAccountSchema } from '@avuny/contracts/accounting';
import type { AccountType, CreateAccountInput } from '../types';
import {
  zodIssuesToFieldIssues,
  type FieldValidationResult,
} from '../../../lib/validation';

export interface AccountDraft {
  code: string;
  name: string;
  description: string;
  type: AccountType | null;
  parentId: string | null;
  allowPosting: boolean;
}

export function buildAccountInput(
  draft: AccountDraft,
): FieldValidationResult<CreateAccountInput> {
  if (draft.type === null) {
    return { ok: false, issues: [{ field: 'type', message: 'type-required' }] };
  }
  const result = CreateAccountSchema.safeParse({
    code: draft.code,
    name: draft.name,
    description:
      draft.description.trim() === '' ? undefined : draft.description.trim(),
    type: draft.type,
    parentId: draft.parentId,
    allowPosting: draft.allowPosting,
  });
  if (!result.success) {
    return { ok: false, issues: zodIssuesToFieldIssues(result.error.issues) };
  }
  return { ok: true, data: result.data };
}
