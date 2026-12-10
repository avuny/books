import { describe, expect, it } from 'vitest';
import { filterSelectorOptions } from '../lib/selector-options';

const options = [
  { value: '1', label: 'Acme Corp' },
  { value: '2', label: 'Beta Supplies' },
  { value: '3', label: 'Acme Trading' },
  { value: '4', label: 'Delta Co' },
];

describe('filterSelectorOptions', () => {
  it('returns every option for a blank query', () => {
    expect(filterSelectorOptions(options, '')).toEqual(options);
    expect(filterSelectorOptions(options, '   ')).toEqual(options);
  });

  it('matches a case-insensitive substring of the label', () => {
    expect(filterSelectorOptions(options, 'acme')).toEqual([
      { value: '1', label: 'Acme Corp' },
      { value: '3', label: 'Acme Trading' },
    ]);
    expect(filterSelectorOptions(options, 'BETA')).toEqual([
      { value: '2', label: 'Beta Supplies' },
    ]);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterSelectorOptions(options, 'zzz')).toEqual([]);
  });

  it('does not mutate the input list', () => {
    const copy = [...options];
    filterSelectorOptions(options, 'acme');
    expect(options).toEqual(copy);
  });
});
