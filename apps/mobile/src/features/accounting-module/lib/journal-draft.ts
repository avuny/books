/**
 * Pure journal draft validation. No React Native import, so vitest can
 * test it without native mocks. Used by `forms/journal-create-form.tsx`.
 * Validation runs the contracts schema (the same schema the server
 * validates with) after the per-line amount checks; failures come back
 * per field so the form can highlight the field instead of showing one
 * form-level string. Per-line issues are keyed by the line's stable
 * `key` (`lines.<key>.accountId`, `lines.<key>.amount`).
 */
import { CreateJournalEntrySchema } from '@avuny/contracts/accounting';
import type { CreateJournalEntryInput } from '../types';
import { isValidDateString } from '../../purchase-order-module/lib/format-money';
import {
  formIssue,
  zodIssuesToFieldIssues,
  type FieldIssue,
  type FieldValidationResult,
} from '../../../lib/validation';
import { parseMajorToMinor, sumMinor } from './money';

export interface JournalLineDraft {
  key: string;
  accountId: string | null;
  debit: string;
  credit: string;
}

export interface JournalDraft {
  date: string;
  description: string;
  lines: JournalLineDraft[];
}

/**
 * Validate a draft and build the contract input. Amounts are typed as
 * decimal major units and converted to integer minor-unit strings with
 * exact string math; no floats.
 */
export function buildJournalEntryInput(
  draft: JournalDraft,
  fractionDigits: number,
): FieldValidationResult<CreateJournalEntryInput> {
  const issues: FieldIssue[] = [];
  if (!isValidDateString(draft.date)) {
    issues.push({ field: 'date', message: 'required' });
  }
  if (draft.lines.length < 2) {
    issues.push(formIssue('min-lines'));
  }
  const lines: CreateJournalEntryInput['lines'] = [];
  for (const line of draft.lines) {
    if (!line.accountId) {
      issues.push({ field: `lines.${line.key}.accountId`, message: 'select-account' });
      continue;
    }
    const debit =
      line.debit.trim() === ''
        ? '0'
        : parseMajorToMinor(line.debit, fractionDigits);
    const credit =
      line.credit.trim() === ''
        ? '0'
        : parseMajorToMinor(line.credit, fractionDigits);
    if (
      debit === null ||
      credit === null ||
      (debit === '0' && credit === '0') ||
      (debit !== '0' && credit !== '0')
    ) {
      issues.push({ field: `lines.${line.key}.amount`, message: 'invalid-amount' });
      continue;
    }
    lines.push({ accountId: line.accountId, debit, credit });
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  const totalDebit = sumMinor(lines.map((l) => l.debit));
  const totalCredit = sumMinor(lines.map((l) => l.credit));
  if (totalDebit !== totalCredit) {
    return { ok: false, issues: [formIssue('unbalanced')] };
  }
  const parsed = CreateJournalEntrySchema.safeParse({
    date: draft.date,
    description:
      draft.description.trim() === '' ? undefined : draft.description.trim(),
    lines,
  });
  if (!parsed.success) {
    const mapped = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      const lineMatch = issue.field.match(/^lines\.(\d+)\.(.+)$/);
      if (lineMatch) {
        const key = draft.lines[Number(lineMatch[1])]?.key ?? lineMatch[1];
        return { field: `lines.${key}.${lineMatch[2]}`, message: issue.message };
      }
      return issue;
    });
    return { ok: false, issues: mapped };
  }
  return { ok: true, data: parsed.data };
}
