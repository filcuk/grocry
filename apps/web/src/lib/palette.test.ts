import { categories, itemColor, seedItems } from '@grocry/shared';
import { describe, expect, it } from 'vitest';
import { colorName, palette } from './palette.js';

describe('palette', () => {
  it('has unique names and valid, unique colours', () => {
    expect(new Set(palette.map((s) => s.name)).size).toBe(palette.length);
    expect(new Set(palette.map((s) => s.hex)).size).toBe(palette.length);
    for (const s of palette) expect(itemColor.safeParse(s.hex).success, s.name).toBe(true);
  });

  it('includes every seed and category colour', () => {
    const offered = new Set(palette.map((s) => s.hex));
    const used = [...seedItems.flatMap((i) => i.colors ?? []), ...categories.map((c) => c.color)];
    expect(used.filter((hex) => !offered.has(hex))).toEqual([]);
  });

  it('names colours, falling back to the hex value', () => {
    expect(colorName('#d93a2b')).toBe('Red');
    expect(colorName('#123456')).toBe('#123456');
  });
});
