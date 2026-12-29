/**
 * How the app can be installed: `prompt` waits for the browser to offer its own dialog
 * (Chromium), the others have no install API, so the user needs directions.
 */
export type InstallMethod = 'prompt' | 'firefox' | 'ios';

export interface InstallEnvironment {
  userAgent: string;
  maxTouchPoints: number;
  /** Already running as an installed app. */
  standalone: boolean;
}

/** Null on desktop and in the installed app, where installing isn't offered. */
export function installMethod(env: InstallEnvironment): InstallMethod | null {
  const { userAgent, maxTouchPoints, standalone } = env;
  if (standalone) return null;
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
  // iPads pretend to be Macs, but no Mac has a touchscreen.
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'ios';
  if (!/Android/.test(userAgent)) return null;
  return /Firefox\//.test(userAgent) ? 'firefox' : 'prompt';
}
