import { describe, expect, it } from 'vitest';
import { coerceLocale, directionForLocale, isRtlLocale } from '../locale';

describe('coerceLocale', () => {
  it('passes supported locales through', () => {
    expect(coerceLocale('en')).toBe('en');
    expect(coerceLocale('ar')).toBe('ar');
  });

  it('falls back to en for anything else', () => {
    expect(coerceLocale('fr')).toBe('en');
    expect(coerceLocale('')).toBe('en');
    expect(coerceLocale(null)).toBe('en');
    expect(coerceLocale(undefined)).toBe('en');
    expect(coerceLocale(42)).toBe('en');
  });
});

describe('isRtlLocale', () => {
  it('is true only for ar', () => {
    expect(isRtlLocale('ar')).toBe(true);
    expect(isRtlLocale('en')).toBe(false);
    expect(isRtlLocale('fr')).toBe(false);
  });
});

describe('directionForLocale', () => {
  it('returns rtl for ar and ltr otherwise', () => {
    expect(directionForLocale('ar')).toBe('rtl');
    expect(directionForLocale('en')).toBe('ltr');
    expect(directionForLocale('xx')).toBe('ltr');
  });
});
