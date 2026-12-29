import { describe, expect, it } from 'vitest';
import { closeGap } from './closeGap.js';

const rect = (top: number, height = 64) => ({ left: 12, top, height }) as DOMRect;
const run = (from: DOMRect, to: DOMRect) =>
  closeGap({} as Element, { from, to }, { duration: 300 });

describe('closeGap', () => {
  it('waits for the leaving row before moving up', () => {
    const config = run(rect(200), rect(128));
    expect(config).toMatchObject({ delay: 300, duration: 300 });
    expect(config.css?.(0, 1)).toBe('transform: translate(0px, 72px)');
    expect(config.css?.(1, 0)).toBe('transform: translate(0px, 0px)');
  });

  it('makes room for a new row at once', () => {
    expect(run(rect(128), rect(200))).toMatchObject({ delay: 0, duration: 300 });
  });

  it('does not animate a group that only changed height', () => {
    expect(run(rect(128, 208), rect(128, 136))).toEqual({ duration: 0 });
  });
});
