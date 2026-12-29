import { installMethod, type InstallMethod } from '#lib/install.ts';
import { shareId } from '#lib/share.ts';

const STORAGE_KEY = 'grocry.installPrompt';

/** Chromium only, so it is missing from TypeScript's DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

/**
 * Offers to install the app on mobile. The banner shows until it is used or dismissed,
 * then never again on this device; the empty list keeps an "Install app" button.
 */
class InstallPrompt {
  method = $state<InstallMethod | null>(null);
  bannerOpen = $state(false);
  private event = $state.raw<BeforeInstallPromptEvent | null>(null);

  /** Chromium says when the app can be installed; elsewhere there are only directions. */
  readonly available = $derived(
    this.method !== null && (this.method !== 'prompt' || this.event !== null),
  );

  constructor() {
    // A temporary share isn't worth installing.
    if (shareId) return;
    // Without HTTPS there is no service worker, so an installed app wouldn't work offline.
    if (typeof window === 'undefined' || !window.isSecureContext) return;
    this.method = installMethod({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      standalone:
        window.matchMedia('(display-mode: standalone)').matches ||
        // iOS only.
        ('standalone' in navigator && navigator.standalone === true),
    });
    if (this.method === null) return;

    this.bannerOpen = localStorage.getItem(STORAGE_KEY) !== 'done';
    window.addEventListener('beforeinstallprompt', (event) => {
      // Keep the browser's own banner away; ours opens the dialog instead.
      event.preventDefault();
      this.event = event as BeforeInstallPromptEvent;
    });
    window.addEventListener('appinstalled', () => {
      this.dismiss();
      this.method = null;
    });
  }

  /** Opens the browser's dialog, or shows the directions if it has none. Needs a tap. */
  async install(): Promise<void> {
    if (this.method !== 'prompt') {
      this.bannerOpen = true;
      return;
    }
    const event = this.event;
    if (!event) return;
    // An event works only once; the browser sends another if the user declines.
    this.event = null;
    this.dismiss();
    await event.prompt();
  }

  dismiss(): void {
    this.bannerOpen = false;
    localStorage.setItem(STORAGE_KEY, 'done');
  }
}

/** Created as soon as the app loads, because the browser announces itself only once. */
export const installPrompt = new InstallPrompt();
