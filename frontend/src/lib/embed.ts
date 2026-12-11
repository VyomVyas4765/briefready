/**
 * Embed mode: the browser extension shows the app in its side panel and opens it with ?embed=1. That is
 * remembered for the visit (the app's own links drop the query), and only counts while the app really is
 * inside a frame, so a link opened in a tab is the normal app.
 */
const KEY = 'briefready:embed';

/** The message the side panel waits for before it hides its own "Opening BriefReady…" screen. */
export const EMBED_READY_MESSAGE = 'briefready:ready';

/** Reads ?embed=1 on the first page of a visit. */
export function rememberEmbed(search = window.location.search): void {
  try {
    if (new URLSearchParams(search).get('embed') === '1') sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage blocked: the app then simply isn't in embed mode.
  }
}

export function isEmbedded(): boolean {
  try {
    return window.self !== window.top && sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Tells the side panel the app is on screen. Only this word is sent, nothing from the page. */
export function announceEmbedReady(): void {
  if (isEmbedded()) window.parent.postMessage({ type: EMBED_READY_MESSAGE }, '*');
}
