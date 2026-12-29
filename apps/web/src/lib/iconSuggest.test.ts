import { describe, expect, it } from 'vitest';
import { findIcon } from './iconCatalogue.js';
import { suggestIcons } from './iconSuggest.js';

const best = (title: string) => {
  const code = suggestIcons(title).best;
  return code && findIcon(code)?.name;
};
const names = (title: string) => suggestIcons(title).codes.map((c) => findIcon(c)?.name);

describe('suggestIcons', () => {
  it.each([
    ['Red apples', 'Apple'],
    ['CHERRIES', 'Cherries'],
    ['Cherry tomatoes', 'Tomato'],
    ['Apple juice', 'Juice carton'],
    ['Peanut butter', 'Nuts'],
    ['Smoked Cheddar', 'Cheese'],
    ['Crêpes', 'Pancakes'],
    ['Dog treats', 'Bone'],
    ['Toilet paper', 'Paper roll'],
    ['Greek feta', 'Cheese'],
  ])('picks an icon for %s', (title, icon) => {
    expect(best(title)).toBe(icon);
  });

  it('only suggests when the match is not what the item is', () => {
    expect(best('Tomato ketchup')).toBeUndefined();
    expect(names('Tomato ketchup')).toContain('Tomato');
  });

  it('suggests while typing without picking', () => {
    expect(names('ban')).toContain('Banana');
    expect(best('ban')).toBeUndefined();
  });

  it('returns nothing for blank or unknown names', () => {
    expect(suggestIcons('  ')).toEqual({ codes: [], best: undefined });
    expect(suggestIcons('Xyzzy')).toEqual({ codes: [], best: undefined });
  });

  it('does not match inside words', () => {
    expect(names('Pineapple')[0]).toBe('Pineapple');
    expect(names('Pineapple')).not.toContain('Apple');
  });
});
