/**
 * What the tour does on the page: find things, press them, type, move between screens, scroll something into
 * view. Each step drives the real screens the way a person would, so what the tour shows is the app itself.
 */
import { router } from '../routes';
import { useSettings } from '../state/settings';

/** Thrown when the tour moved on (or ended) while a step was still getting ready. */
export class Stopped extends Error {
  constructor() {
    super('tour step stopped');
  }
}

export const reducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
  useSettings.getState().motion === 'reduced';

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Stopped());
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    const stop = () => {
      window.clearTimeout(timer);
      reject(new Stopped());
    };
    signal.addEventListener('abort', stop, { once: true });
  });
}

/** On screen: not hidden by display:none (e.g. the desktop rail on a phone) and not detached. */
export const shown = (el: Element | null | undefined): el is HTMLElement =>
  Boolean(el?.isConnected && el.getClientRects().length > 0);

/** The first match that is on screen. */
export function visible(selector: string, root: ParentNode = document): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(selector)) if (shown(el)) return el;
  return null;
}

/** Tries `find` until it returns something, for up to `timeout` ms; then gives up with null. */
export async function waitFor<T>(
  find: () => T | null | undefined | false,
  signal: AbortSignal,
  timeout = 6000,
): Promise<T | null> {
  const end = performance.now() + timeout;
  for (;;) {
    const found = find();
    if (found) return found;
    if (performance.now() > end) return null;
    await sleep(50, signal);
  }
}

/**
 * Presses a control as a click would. Tabs switch on mouse-down, so that's sent first; for buttons, links and
 * radios the click does it.
 */
export function press(el: HTMLElement | null): void {
  if (!el) return;
  el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
  el.click();
}

/** Types into a text box the way the browser would, so the page's own state follows. */
export function fill(field: HTMLTextAreaElement | HTMLInputElement, value: string): void {
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Goes to a screen of the app (unless it's already open) and waits for its code to load. */
export async function go(path: string, signal: AbortSignal): Promise<void> {
  if (window.location.pathname + window.location.search !== path) await router.navigate(path);
  await waitFor(() => router.state.navigation.state === 'idle', signal, 15_000);
  if (signal.aborted) throw new Stopped();
}

const OPEN_DIALOG = '[role="dialog"][data-state="open"]:not([data-tour-card])';

/** Closes any dialog or sheet the tour opened (with its own close button) and waits until it's gone. */
export async function closeDialogs(signal?: AbortSignal): Promise<void> {
  for (const dialog of document.querySelectorAll(OPEN_DIALOG)) {
    dialog.querySelector<HTMLElement>('[data-dialog-close]')?.click();
  }
  if (signal) await waitFor(() => !document.querySelector(OPEN_DIALOG), signal, 2000);
}

/** The open dialog or sheet, once it has opened. */
export const openDialog = (signal: AbortSignal) =>
  waitFor(() => visible(OPEN_DIALOG), signal, 4000);

/**
 * Scrolls an element into the part of the screen the tour leaves clear (under the header, above the card on a
 * phone), then waits for the scrolling to stop. Elements inside a dialog scroll inside it.
 */
export async function reveal(
  el: HTMLElement,
  clear: { top: number; bottom: number },
  signal: AbortSignal,
): Promise<void> {
  const room = window.innerHeight - clear.top - clear.bottom;
  const rect = el.getBoundingClientRect();
  if (rect.top < clear.top || rect.bottom > window.innerHeight - clear.bottom) {
    el.style.scrollMarginTop = `${clear.top}px`;
    el.style.scrollMarginBottom = `${clear.bottom}px`;
    el.scrollIntoView({
      block: rect.height > room ? 'start' : 'center',
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }
  let last = Number.NaN;
  let still = 0;
  await waitFor(
    () => {
      const top = el.getBoundingClientRect().top;
      still = Math.abs(top - last) < 0.5 ? still + 1 : 0;
      last = top;
      return still >= 3;
    },
    signal,
    1500,
  );
  el.style.scrollMarginTop = '';
  el.style.scrollMarginBottom = '';
}
