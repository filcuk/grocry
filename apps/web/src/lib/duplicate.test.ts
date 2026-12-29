import { reduce, seedItems, type CatalogueItem } from '@grocry/shared';
import { describe, expect, it } from 'vitest';
import { duplicateOf } from './duplicate.js';

const items = reduce([], seedItems).items;
const beans = items.get('tins-jars.tinned-veg.baked-beans')!;

describe('duplicateOf', () => {
  it('copies every field, including the default icon', () => {
    expect(duplicateOf(beans)).toEqual({
      title: 'Baked beans (copy)',
      hint: 'In tomato sauce',
      path: ['tins-jars', 'tinned-veg'],
      colors: ['#f08a24'],
      icon: '1FAD8',
    });
  });

  it('copies chosen icons, and keeps "no icon" as none', () => {
    const withIcon = (icon: string): CatalogueItem => ({ ...beans, icon });
    expect(duplicateOf(withIcon('1F96B')).icon).toBe('1F96B');
    expect(duplicateOf(withIcon('')).icon).toBe('');
    expect(duplicateOf(items.get('fruit-veg.vegetables.leeks')!).icon).toBe('');
  });

  it('keeps long names within the limit', () => {
    const title = duplicateOf({ ...beans, title: 'x'.repeat(100) }).title;
    expect(title).toHaveLength(100);
    expect(title.endsWith(' (copy)')).toBe(true);
  });
});
