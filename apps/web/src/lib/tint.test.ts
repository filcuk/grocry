import { describe, expect, it } from 'vitest';
import { tint } from './tint.js';

describe('tint', () => {
  it('sets one or two colour variables', () => {
    expect(tint(['#f4f1ea', '#f2c230'])).toBe('--c1: #f4f1ea; --c2: #f2c230');
    expect(tint(['#3f9a3f'])).toBe('--c1: #3f9a3f; --c2: #3f9a3f');
    expect(tint([])).toBeUndefined();
  });
});
