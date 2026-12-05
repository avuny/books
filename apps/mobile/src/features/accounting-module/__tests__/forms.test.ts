import { describe, expect, it } from 'vitest';
import { buildJournalEntryInput } from '../lib/journal-draft';
import { buildAccountInput } from '../lib/account-draft';

const line = (overrides: Record<string, unknown> = {}) => ({
  key: 'line-0',
  accountId: '11111111-1111-4111-8111-111111111111',
  debit: '',
  credit: '',
  ...overrides,
});

describe('buildJournalEntryInput', () => {
  it('builds a balanced draft in minor units', () => {
    const result = buildJournalEntryInput(
      {
        date: '2026-11-30',
        description: 'Test',
        lines: [
          line({ key: 'line-0', debit: '500.00' }),
          line({ key: 'line-1', accountId: '22222222-2222-4222-8222-222222222222', credit: '500' }),
        ],
      },
      2,
    );
    expect(result).toEqual({
      ok: true,
      data: {
        date: '2026-11-30',
        description: 'Test',
        lines: [
          { accountId: '11111111-1111-4111-8111-111111111111', debit: '50000', credit: '0' },
          { accountId: '22222222-2222-4222-8222-222222222222', debit: '0', credit: '50000' },
        ],
      },
    });
  });

  it('rejects fewer than two lines', () => {
    expect(
      buildJournalEntryInput({ date: '2026-11-30', description: '', lines: [line()] }, 2),
    ).toEqual({
      ok: false,
      issues: [
        { field: 'form', message: 'min-lines' },
        // The single line is empty too, so its amount is also reported.
        { field: 'lines.line-0.amount', message: 'invalid-amount' },
      ],
    });
  });

  it('rejects a line without an account, keyed by the line', () => {
    const result = buildJournalEntryInput(
      {
        date: '2026-11-30',
        description: '',
        lines: [line({ accountId: null, debit: '1' }), line({ key: 'line-1', credit: '1' })],
      },
      2,
    );
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'lines.line-0.accountId', message: 'select-account' }],
    });
  });

  it('rejects a line with both sides, neither side, or a bad amount, keyed by the line', () => {
    const both = buildJournalEntryInput(
      {
        date: '2026-11-30',
        description: '',
        lines: [line({ debit: '1', credit: '1' }), line({ key: 'line-1', credit: '1' })],
      },
      2,
    );
    expect(both).toEqual({
      ok: false,
      issues: [{ field: 'lines.line-0.amount', message: 'invalid-amount' }],
    });
    const neither = buildJournalEntryInput(
      {
        date: '2026-11-30',
        description: '',
        lines: [line(), line({ key: 'line-1', credit: '1' })],
      },
      2,
    );
    expect(neither).toEqual({
      ok: false,
      issues: [{ field: 'lines.line-0.amount', message: 'invalid-amount' }],
    });
    const bad = buildJournalEntryInput(
      {
        date: '2026-11-30',
        description: '',
        lines: [line({ debit: '1.234' }), line({ key: 'line-1', credit: '1' })],
      },
      2,
    );
    expect(bad).toEqual({
      ok: false,
      issues: [{ field: 'lines.line-0.amount', message: 'invalid-amount' }],
    });
  });

  it('rejects an unbalanced draft', () => {
    const result = buildJournalEntryInput(
      {
        date: '2026-11-30',
        description: '',
        lines: [line({ debit: '100' }), line({ key: 'line-1', credit: '99' })],
      },
      2,
    );
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'form', message: 'unbalanced' }],
    });
  });

  it('rejects a bad date', () => {
    const result = buildJournalEntryInput(
      {
        date: 'bad',
        description: '',
        lines: [line({ debit: '100' }), line({ key: 'line-1', credit: '100' })],
      },
      2,
    );
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'date', message: 'required' }],
    });
  });
});

describe('buildAccountInput', () => {
  it('builds a valid account input', () => {
    const result = buildAccountInput({
      code: '1130',
      name: 'Receivables',
      description: '',
      type: 'ASSET',
      parentId: null,
      allowPosting: true,
    });
    expect(result).toEqual({
      ok: true,
      data: {
        code: '1130',
        name: 'Receivables',
        type: 'ASSET',
        parentId: null,
        allowPosting: true,
      },
    });
  });

  it('requires a type', () => {
    expect(
      buildAccountInput({ code: '1130', name: 'X', description: '', type: null, parentId: null, allowPosting: true }),
    ).toEqual({
      ok: false,
      issues: [{ field: 'type', message: 'type-required' }],
    });
  });

  it('rejects a bad code via the contracts schema', () => {
    const result = buildAccountInput({
      code: 'bad code!',
      name: 'X',
      description: '',
      type: 'ASSET',
      parentId: null,
      allowPosting: true,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.field === 'code')).toBe(true);
  });

  it('reports every bad field, not just the first', () => {
    const result = buildAccountInput({
      code: 'bad code!',
      name: '',
      description: '',
      type: 'ASSET',
      parentId: null,
      allowPosting: true,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const fields = result.issues.map((issue) => issue.field);
    expect(fields).toContain('code');
    expect(fields).toContain('name');
  });
});
