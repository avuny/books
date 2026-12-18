import { describe, expect, it } from 'vitest';
import { getStatusTone, normalizeStatus } from '../lib/status-tone';

describe('getStatusTone', () => {
  it('maps money/posted statuses to success', () => {
    for (const status of ['paid', 'posted', 'approved', 'completed', 'active', 'received']) {
      expect(getStatusTone(status)).toBe('success');
    }
  });

  it('maps in-progress statuses to warning', () => {
    for (const status of ['pending', 'draft', 'partial', 'processing']) {
      expect(getStatusTone(status)).toBe('warning');
    }
  });

  it('maps failed/cancelled statuses to destructive', () => {
    for (const status of ['cancelled', 'rejected', 'failed', 'overdue', 'unpaid']) {
      expect(getStatusTone(status)).toBe('destructive');
    }
  });

  it('maps scheduled statuses to info', () => {
    for (const status of ['scheduled', 'ordered', 'shipped', 'new']) {
      expect(getStatusTone(status)).toBe('info');
    }
  });

  it('is case-insensitive and ignores separators', () => {
    expect(getStatusTone('PAID')).toBe('success');
    expect(getStatusTone('in_progress')).toBe('warning');
    expect(getStatusTone('in-progress')).toBe('warning');
    expect(getStatusTone('PartiallyPaid')).toBe('warning');
  });

  it('falls back to muted for unknown statuses', () => {
    expect(getStatusTone('something-new-from-the-server')).toBe('muted');
    expect(getStatusTone('')).toBe('muted');
  });
});

describe('normalizeStatus', () => {
  it('lowercases and strips non-alphanumerics', () => {
    expect(normalizeStatus('In_Progress-2')).toBe('inprogress2');
  });
});
