/**
 * BriefReady for Chrome and Edge: the logic that doesn't touch the browser's extension APIs, so it can be
 * tested on its own. background.js and sidepanel.js connect it to chrome.*.
 */

/** The right-click menu item. */
export const MENU_ID = 'check-with-briefready';
/** The keyboard shortcut (manifest "commands"). */
export const COMMAND_ID = 'check-selection';
/** chrome.storage.session key for the selection waiting for the side panel. */
export const PENDING_KEY = 'pending';
/** Longer selections are cut here; the app itself analyses the first 12,000 characters and says so. */
export const MAX_CHARS = 50_000;
/** A selection the panel didn't pick up within this time (it failed to open) isn't shown later. */
export const PENDING_MAX_AGE_MS = 2 * 60 * 1000;
/** How long the panel waits for the selection to be read before opening the app without it. */
export const READING_WAIT_MS = 3000;

/** The app tells the panel it has started with this message (and sends nothing else). */
export const READY_MESSAGE = 'briefready:ready';

/**
 * Tidies text read from a page. What WhatsApp Web, Gmail and other sites put around the words goes:
 * non-breaking spaces, invisible direction marks, Windows line ends, trailing spaces, runs of blank lines.
 * Line breaks stay, so a chat keeps one message per line. Joiners (U+200C, U+200D) stay too: Hindi and
 * emoji need them.
 */
export function cleanSelection(text) {
  let clean = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\u2060\ufeff]/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (clean.length > MAX_CHARS) {
    clean = clean.slice(0, MAX_CHARS);
    // Don't leave half of an emoji (a surrogate pair) at the cut.
    if (/[\ud800-\udbff]$/.test(clean)) clean = clean.slice(0, -1);
  }
  return clean;
}

/**
 * Where the side panel points the app: Home, or the share-target path with the text after "#". The part
 * after "#" stays in the browser (it is never sent to a server), so the client's words aren't in any
 * request log; the app masks contact details itself before anything is analysed.
 */
export function panelUrl(appUrl, text) {
  const url = new URL(text ? '/share-target' : '/app', appUrl);
  url.searchParams.set('embed', '1');
  if (text) url.hash = new URLSearchParams({ text }).toString();
  return url.href;
}

/**
 * Runs inside the page (chrome.scripting copies it there, so it may use nothing from this file): the
 * selected text with its line breaks. A selection inside a text box isn't part of the page's selection, so
 * that is read from the box.
 */
export function readPageSelection() {
  const field = document.activeElement;
  const isTextBox =
    field instanceof HTMLTextAreaElement ||
    (field instanceof HTMLInputElement && /^(?:text|search|url|email)$/.test(field.type));
  if (isTextBox) {
    const { selectionStart: start, selectionEnd: end, value } = field;
    if (start !== null && end !== null && end > start) return value.slice(start, end);
  }
  return window.getSelection()?.toString() ?? '';
}

/**
 * What "Check with BriefReady" does (the menu item or the shortcut): opens the side panel straight away
 * (the browser allows that only in direct response to the click, before anything is awaited), reads the
 * selection, and leaves it in session storage for the panel. `browser` holds the extension calls, so a test
 * can pass its own. Resolves with the text that was left.
 *
 * @param {{ tab: { id?: number, windowId: number }, frameId?: number, selectionText?: string }} click
 * @param {{
 *   openPanel: (windowId: number) => Promise<unknown>,
 *   readSelection: (tabId: number, frameId: number) => Promise<string | undefined>,
 *   store: (pending: object) => Promise<unknown>,
 *   now: () => number,
 *   newId: () => string,
 * }} browser
 */
export async function checkSelection({ tab, frameId = 0, selectionText = '' }, browser) {
  const id = browser.newId();
  const at = browser.now();
  // Both start before the first await: "reading" is stored before the panel loads, so the panel waits for
  // the text instead of opening Home first and reloading a moment later.
  const marked = browser.store({ id, at, windowId: tab.windowId, reading: true }).catch(noop);
  const opened = browser.openPanel(tab.windowId).catch(noop);

  let text = '';
  if (tab.id !== undefined) {
    // The browser's own pages, the PDF viewer and frames from another site can't be read: the menu's own
    // copy of the selection (without line breaks) is used instead.
    text = (await browser.readSelection(tab.id, frameId).catch(noop)) ?? '';
  }
  text = cleanSelection(text.trim() ? text : selectionText);

  await marked;
  await browser.store({ id, at, windowId: tab.windowId, text });
  await opened;
  return text;
}

/**
 * What the side panel does with what's in session storage: the address to load, or undefined to wait or
 * to stay where it is. A selection meant for another window's panel, or one too old to have come from a
 * click just now, is left alone; an empty one only opens Home when nothing is open yet.
 *
 * @param {{ id?: string, at?: number, windowId?: number, reading?: boolean, text?: string } | undefined} pending
 * @param {{ appUrl: string, windowId: number, now: number, loaded: boolean }} panel
 */
export function panelAction(pending, { appUrl, windowId, now, loaded }) {
  const fresh =
    pending &&
    pending.windowId === windowId &&
    typeof pending.at === 'number' &&
    now - pending.at <= PENDING_MAX_AGE_MS;
  if (!fresh) return loaded ? undefined : { load: panelUrl(appUrl, '') };
  if (pending.reading) return { wait: true };
  if (pending.text) return { load: panelUrl(appUrl, pending.text), consume: true };
  return loaded ? { consume: true } : { load: panelUrl(appUrl, ''), consume: true };
}

function noop() {
  return undefined;
}
