import { describe, expect, it } from 'vitest';
import { trendDirection, trendGlyph } from '../lib/trend';

describe('trendDirection', () => {
  it('returns up for a positive delta', () => {
    expect(trendDirection(12.5)).toBe('up');
  });

  it('returns down for a negative delta', () => {
    expect(trendDirection(-3)).toBe('down');
  });

  it('returns flat for zero, null and undefined', () => {
    expect(trendDirection(0)).toBe('flat');
    expect(trendDirection(null)).toBe('flat');
    expect(trendDirection(undefined)).toBe('flat');
  });
});

describe('trendGlyph', () => {
  it('has a glyph per direction', () => {
    expect(trendGlyph.up).toBe('▲');
    expect(trendGlyph.down).toBe('▼');
    expect(trendGlyph.flat).toBe('–');
  });
});
