import { describe, expect, it } from 'vitest';
import { TABLET_MIN_WIDTH_DP, layoutForWidth } from './layout-breakpoint';

describe('layoutForWidth (#623 slice 1)', () => {
  it('phone below the tablet floor, tablet at and above it', () => {
    expect(layoutForWidth(360)).toBe('phone');
    expect(layoutForWidth(TABLET_MIN_WIDTH_DP - 1)).toBe('phone');
    expect(layoutForWidth(TABLET_MIN_WIDTH_DP)).toBe('tablet');
    expect(layoutForWidth(1024)).toBe('tablet');
  });
});
