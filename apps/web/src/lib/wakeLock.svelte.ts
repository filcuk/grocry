const STORAGE_KEY = 'grocry.keepScreenOn';

/**
 * "Keep screen on" toggle (GRCY-14) using the Screen Wake Lock API.
 * The browser releases the lock when the page is hidden, so it is
 * re-acquired on `visibilitychange` while the toggle is on.
 */
export class KeepScreenOn {
  readonly supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  enabled = $state(false);
  active = $state(false);
  error = $state<string | null>(null);

  private sentinel: WakeLockSentinel | null = null;

  constructor() {
    if (!this.supported) return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.enabled) void this.acquire();
    });
    if (localStorage.getItem(STORAGE_KEY) === 'on') {
      this.enabled = true;
      void this.acquire();
    }
  }

  async toggle(): Promise<void> {
    this.enabled = !this.enabled;
    localStorage.setItem(STORAGE_KEY, this.enabled ? 'on' : 'off');
    if (this.enabled) await this.acquire();
    else await this.release();
  }

  private async acquire(): Promise<void> {
    if (this.sentinel && !this.sentinel.released) return;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
      this.active = true;
      this.error = null;
      this.sentinel.addEventListener('release', () => {
        this.active = false;
      });
    } catch (err) {
      this.active = false;
      this.error = err instanceof Error ? err.message : String(err);
    }
  }

  private async release(): Promise<void> {
    const sentinel = this.sentinel;
    this.sentinel = null;
    this.active = false;
    await sentinel?.release();
  }
}
