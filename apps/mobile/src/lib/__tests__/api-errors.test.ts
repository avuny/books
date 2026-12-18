import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import { mutationErrorMessage, serverErrorMessage } from '../api-errors';
import { splitFieldIssues, zodIssuesToFieldIssues } from '../validation';

/** Minimal stand-in for `t()`: resolves known keys, else the fallback. */
const t = (key: string, fallback?: string) => {
  const known: Record<string, string> = {
    'customer-payment:errors.CUSTOMER_PAYMENT_EXCEEDS_OUTSTANDING':
      'The payment is more than the invoice balance.',
  };
  return known[key] ?? fallback ?? key;
};

describe('serverErrorMessage', () => {
  it('prefers the contracts error copy for the server code', () => {
    const error = new ApiError('POST', '/x', 409, {
      code: 'CUSTOMER_PAYMENT_EXCEEDS_OUTSTANDING',
      serverMessage: 'Server reason',
    });
    expect(serverErrorMessage(error, t, 'customer-payment')).toBe(
      'The payment is more than the invoice balance.',
    );
  });

  it('falls back to the server reason when there is no locale copy', () => {
    const error = new ApiError('POST', '/x', 422, {
      code: 'SOME_UNKNOWN_CODE',
      serverMessage: 'Server reason',
    });
    expect(serverErrorMessage(error, t, 'customer-payment')).toBe('Server reason');
  });

  it('returns null for a transport failure and for a body-less error', () => {
    expect(serverErrorMessage(new TypeError('Network request failed'), t, 'item')).toBeNull();
    expect(serverErrorMessage(new ApiError('GET', '/x', 500), t, 'item')).toBeNull();
  });

  it('never surfaces the technical fallback message', () => {
    const error = new ApiError('POST', '/x', 500, { code: 'X', serverMessage: null });
    expect(serverErrorMessage(error, t, 'item')).toBeNull();
    expect(error.message).toBe('POST /x failed with 500');
  });
});

describe('mutationErrorMessage', () => {
  it('keeps the permission copy for a 403', () => {
    const error = new ApiError('POST', '/x', 403, {
      code: 'ROLE_PERMISSION_DENIED',
      serverMessage: 'Forbidden',
    });
    expect(
      mutationErrorMessage(error, t, 'item', 'No permission.', 'Something went wrong.'),
    ).toBe('No permission.');
  });

  it('shows the server reason otherwise, generic as a last resort', () => {
    const error = new ApiError('POST', '/x', 422, {
      code: 'UNKNOWN_CODE',
      serverMessage: 'Server reason',
    });
    expect(
      mutationErrorMessage(error, t, 'item', 'No permission.', 'Something went wrong.'),
    ).toBe('Server reason');
    expect(
      mutationErrorMessage(new TypeError('down'), t, 'item', 'No permission.', 'Something went wrong.'),
    ).toBe('Something went wrong.');
  });
});

describe('zodIssuesToFieldIssues / splitFieldIssues', () => {
  it('maps dotted paths and splits form-level issues out', () => {
    const issues = zodIssuesToFieldIssues([
      { path: ['lines', 0, 'orderedQty'], message: 'Invalid quantity' },
      { path: ['partyId'], message: 'Invalid uuid' },
    ]);
    expect(issues).toEqual([
      { field: 'lines.0.orderedQty', message: 'Invalid quantity' },
      { field: 'partyId', message: 'Invalid uuid' },
    ]);
    const split = splitFieldIssues(
      [...issues, { field: 'form', message: 'no-lines' }],
      (code) => (code === 'no-lines' ? 'Add at least one line.' : null),
    );
    expect(split).toEqual({
      fieldErrors: {
        'lines.0.orderedQty': 'Invalid quantity',
        partyId: 'Invalid uuid',
      },
      formError: 'Add at least one line.',
    });
  });
});
