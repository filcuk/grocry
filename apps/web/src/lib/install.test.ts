import { describe, expect, it } from 'vitest';
import { installMethod } from './install.ts';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0';
const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const method = (userAgent: string, maxTouchPoints = 5, standalone = false) =>
  installMethod({ userAgent, maxTouchPoints, standalone });

describe('installMethod', () => {
  it('picks the method for each mobile browser', () => {
    expect(method(CHROME_ANDROID)).toBe('prompt');
    expect(method(FIREFOX_ANDROID)).toBe('firefox');
    expect(method(IPHONE)).toBe('ios');
  });

  it('tells an iPad from a Mac', () => {
    expect(method(MAC, 5)).toBe('ios');
    expect(method(MAC, 0)).toBeNull();
  });

  it('offers nothing on desktop, even with a touchscreen', () => {
    expect(method(CHROME_WINDOWS, 10)).toBeNull();
  });

  it('offers nothing in the installed app', () => {
    for (const userAgent of [CHROME_ANDROID, FIREFOX_ANDROID, IPHONE]) {
      expect(method(userAgent, 5, true)).toBeNull();
    }
  });
});
