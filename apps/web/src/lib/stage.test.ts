import { describe, expect, it } from 'vitest';
import { stageMove } from './stage.js';

describe('stageMove', () => {
  it('moves screens left from catalogue to list to completed, and around to the catalogue', () => {
    expect(stageMove('/add', '/')).toBe('left');
    expect(stageMove('/', '/completed')).toBe('left');
    expect(stageMove('/completed', '/add')).toBe('left');
    expect(stageMove('/', '/shares')).toBe('left');
  });

  it('moves screens right the other way round', () => {
    expect(stageMove('/', '/add')).toBe('right');
    expect(stageMove('/completed', '/')).toBe('right');
    expect(stageMove('/shares', '/')).toBe('right');
    expect(stageMove('/add', '/completed')).toBe('right');
  });

  it('moves catalogue contents up into a level and down out of it', () => {
    expect(stageMove('/add', '/add/[category]')).toBe('up');
    expect(stageMove('/add/[category]', '/add/[category]/[sub]')).toBe('up');
    expect(stageMove('/add/[category]/[sub]', '/add/[category]')).toBe('down');
    expect(stageMove('/add/[category]/[sub]', '/add')).toBe('down');
  });

  it('moves sideways between the catalogue and other screens', () => {
    expect(stageMove('/add/[category]/[sub]', '/items/[id]')).toBe('right');
    expect(stageMove('/items/new', '/add')).toBe('left');
    expect(stageMove('/add/[category]/[sub]', '/')).toBe('left');
    expect(stageMove('/add/[category]/[sub]', '/completed')).toBe('right');
  });

  it('does not move within a screen or without a known route', () => {
    expect(stageMove('/add/[category]/[sub]', '/add/[category]/[sub]')).toBeNull();
    expect(stageMove('/items/[id]', '/items/new')).toBeNull();
    expect(stageMove(null, '/')).toBeNull();
  });
});
