import { describe, expect, it } from 'vitest';
import { HlcClock, compareHlc, decodeHlc, encodeHlc, receive, tick } from './hlc.js';

describe('encode/decode', () => {
  it('round-trips', () => {
    const hlc = { wall: 1_766_000_000_000, counter: 42, node: 'client-a' };
    expect(decodeHlc(encodeHlc(hlc))).toEqual(hlc);
  });

  it('keeps node ids containing colons', () => {
    const hlc = { wall: 1, counter: 0, node: 'a:b:c' };
    expect(decodeHlc(encodeHlc(hlc))).toEqual(hlc);
  });

  it('sorts as strings in clock order', () => {
    const ordered = [
      { wall: 9, counter: 0, node: 'z' },
      { wall: 10, counter: 0, node: 'a' },
      { wall: 10, counter: 1, node: 'a' },
      { wall: 10, counter: 1, node: 'b' },
      { wall: 1_000_000_000_000, counter: 0, node: 'a' },
    ].map(encodeHlc);
    expect([...ordered].reverse().sort(compareHlc)).toEqual(ordered);
  });

  it('rejects invalid input', () => {
    expect(() => decodeHlc('nope')).toThrow();
    expect(() => encodeHlc({ wall: -1, counter: 0, node: 'a' })).toThrow();
    expect(() => encodeHlc({ wall: 1, counter: 0x10000, node: 'a' })).toThrow();
    expect(() => encodeHlc({ wall: 1, counter: 0, node: '' })).toThrow();
  });
});

describe('tick', () => {
  it('uses wall time when it moves forward', () => {
    expect(tick({ wall: 5, counter: 3, node: 'a' }, 10)).toEqual({
      wall: 10,
      counter: 0,
      node: 'a',
    });
  });

  it('bumps the counter when wall time stalls or goes backwards', () => {
    expect(tick({ wall: 10, counter: 3, node: 'a' }, 10)).toEqual({
      wall: 10,
      counter: 4,
      node: 'a',
    });
    expect(tick({ wall: 10, counter: 3, node: 'a' }, 2)).toEqual({
      wall: 10,
      counter: 4,
      node: 'a',
    });
  });

  it('throws on counter overflow', () => {
    expect(() => tick({ wall: 10, counter: 0xffff, node: 'a' }, 10)).toThrow(/overflow/);
  });
});

describe('receive', () => {
  const local = { wall: 10, counter: 2, node: 'a' };

  it('jumps ahead to a remote clock from the future', () => {
    expect(receive(local, { wall: 20, counter: 5, node: 'b' }, 15)).toEqual({
      wall: 20,
      counter: 6,
      node: 'a',
    });
  });

  it('takes the max counter when walls are equal', () => {
    expect(receive(local, { wall: 10, counter: 7, node: 'b' }, 5)).toEqual({
      wall: 10,
      counter: 8,
      node: 'a',
    });
  });

  it('bumps the local counter for an older remote', () => {
    expect(receive(local, { wall: 3, counter: 9, node: 'b' }, 5)).toEqual({
      wall: 10,
      counter: 3,
      node: 'a',
    });
  });

  it('resets the counter when wall time is ahead of both', () => {
    expect(receive(local, { wall: 12, counter: 9, node: 'b' }, 50)).toEqual({
      wall: 50,
      counter: 0,
      node: 'a',
    });
  });
});

describe('HlcClock', () => {
  it('issues strictly increasing timestamps under a frozen clock', () => {
    const clock = new HlcClock('a', () => 1000);
    const stamps = Array.from({ length: 100 }, () => clock.now());
    for (let i = 1; i < stamps.length; i++) expect(compareHlc(stamps[i - 1]!, stamps[i]!)).toBe(-1);
  });

  it('orders local events after observed remote ones despite clock skew', () => {
    const behind = new HlcClock('a', () => 1000);
    const ahead = new HlcClock('b', () => 9000);
    const remote = ahead.now();
    behind.receive(remote);
    expect(compareHlc(behind.now(), remote)).toBe(1);
  });

  it('resumes from a persisted timestamp', () => {
    const first = new HlcClock('a', () => 1000);
    first.now();
    const saved = first.last;
    const resumed = new HlcClock('a', () => 500, saved);
    expect(compareHlc(resumed.now(), saved)).toBe(1);
  });
});
