import { describe, expect, it } from 'vitest';
import { stageDirection } from './stage.js';

const RIGHT = 1;
const LEFT = -1;

describe('stageDirection', () => {
  it('goes right from catalogue to list to completed, and around to the catalogue', () => {
    expect(stageDirection('/add', '/')).toBe(RIGHT);
    expect(stageDirection('/', '/completed')).toBe(RIGHT);
    expect(stageDirection('/completed', '/add')).toBe(RIGHT);
  });

  it('goes left the other way round', () => {
    expect(stageDirection('/', '/add')).toBe(LEFT);
    expect(stageDirection('/completed', '/')).toBe(LEFT);
    expect(stageDirection('/add', '/completed')).toBe(LEFT);
  });

  it('has each catalogue level further to the left', () => {
    expect(stageDirection('/add', '/add/[category]')).toBe(LEFT);
    expect(stageDirection('/add/[category]/[sub]', '/add')).toBe(RIGHT);
    expect(stageDirection('/add/[category]/[sub]', '/')).toBe(RIGHT);
    expect(stageDirection('/add/[category]/[sub]', '/completed')).toBe(LEFT);
  });

  it('does not move within a screen or without a known route', () => {
    expect(stageDirection('/add/[category]/[sub]', '/add/[category]/[sub]')).toBeNull();
    expect(stageDirection('/items/[id]', '/items/new')).toBeNull();
    expect(stageDirection(null, '/')).toBeNull();
  });
});
