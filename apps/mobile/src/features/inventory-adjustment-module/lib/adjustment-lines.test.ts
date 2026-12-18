import { describe, expect, it } from 'vitest';
import {
  compareDecimal,
  isGainLine,
  lineDirection,
  reasonAllowsDirection,
} from './adjustment-lines';

describe('compareDecimal', () => {
  it('compares decimal strings exactly', () => {
    expect(compareDecimal('12.5', '12.50')).toBe(0);
    expect(compareDecimal('0.1', '0.2')).toBe(-1);
    expect(compareDecimal('10', '9.99')).toBe(1);
    expect(compareDecimal('9007199254740993', '9007199254740992')).toBe(1);
  });
});

describe('lineDirection', () => {
  it('derives gain / loss / no-difference from counted vs system', () => {
    expect(lineDirection('11', '10')).toBe('INCREASE');
    expect(lineDirection('9', '10')).toBe('DECREASE');
    expect(lineDirection('10.0', '10')).toBe('NONE');
  });
});

describe('reasonAllowsDirection', () => {
  it('matches the server direction rule', () => {
    expect(reasonAllowsDirection('INCREASE', 'INCREASE')).toBe(true);
    expect(reasonAllowsDirection('INCREASE', 'DECREASE')).toBe(false);
    expect(reasonAllowsDirection('DECREASE', 'DECREASE')).toBe(true);
    expect(reasonAllowsDirection('BOTH', 'INCREASE')).toBe(true);
    expect(reasonAllowsDirection('BOTH', 'DECREASE')).toBe(true);
    expect(reasonAllowsDirection('BOTH', 'NONE')).toBe(false);
    expect(reasonAllowsDirection('INCREASE', 'NONE')).toBe(false);
  });
});

describe('isGainLine', () => {
  it('is true only when counted is above system', () => {
    expect(isGainLine('11', '10')).toBe(true);
    expect(isGainLine('9', '10')).toBe(false);
    expect(isGainLine('10', '10')).toBe(false);
  });
});
