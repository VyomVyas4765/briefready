import { useSyncExternalStore } from 'react';

/** Chrome and Edge's install offer (not in TypeScript's DOM types). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED_KEY = 'briefready-install-dismissed';
let offer: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/**
 * Catches the browser's install offer. It fires once, early, so this runs at start-up (main.tsx); the offer
 * is kept until the user chooses to install (docs/01 F24).
 */
export function captureInstallOffer(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    installed = true;
    notify();
  });
}

const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone and iPad have no install offer: they get "Share → Add to Home Screen" instructions instead. */
const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export interface InstallState {
  /** "prompt": the browser can install it; "ios": show instructions; null: nothing to offer. */
  how: 'prompt' | 'ios' | null;
  dismissed: boolean;
  install: () => Promise<boolean>;
  dismiss: () => void;
}

export function useInstall(): InstallState {
  const version = useSyncExternalStore(
    subscribe,
    () => (offer ? 1 : 0) + (installed ? 2 : 0) + (localStorage.getItem(DISMISSED_KEY) ? 4 : 0),
  );
  const how = installed || standalone() ? null : offer ? 'prompt' : isIos() ? 'ios' : null;
  return {
    how,
    dismissed: Boolean(version & 4),
    install: async () => {
      if (!offer) return false;
      await offer.prompt();
      const { outcome } = await offer.userChoice;
      offer = null;
      notify();
      return outcome === 'accepted';
    },
    dismiss: () => {
      localStorage.setItem(DISMISSED_KEY, '1');
      notify();
    },
  };
}
