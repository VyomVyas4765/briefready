import { APP_URL } from './config.js';
import { PENDING_KEY, READING_WAIT_MS, READY_MESSAGE, panelAction, panelUrl } from './lib.js';

/**
 * The side panel: the BriefReady site in a frame, opened on Home or with the selected text ready to check.
 * Until the app says it has started, a short "Opening BriefReady…" shows; if it doesn't start (offline, or
 * the site can't be reached), the panel says so and offers Try again.
 */

/** Gives up waiting for the app after this long (sooner when the browser already knows it's offline). */
const OPEN_TIMEOUT_MS = 15_000;
const OFFLINE_TIMEOUT_MS = 4000;

const frame = /** @type {HTMLIFrameElement} */ (document.getElementById('app'));
const status = /** @type {HTMLElement} */ (document.getElementById('status'));
const statusText = /** @type {HTMLElement} */ (document.getElementById('status-text'));
const retry = /** @type {HTMLButtonElement} */ (document.getElementById('retry'));
const appOrigin = new URL(APP_URL).origin;
const message = (name) => chrome.i18n.getMessage(name);

document.documentElement.lang = chrome.i18n.getUILanguage();
retry.textContent = message('panelRetry');

let current = '';
let started = false;
let timer = 0;
/** The selection last loaded: storage can report the same one twice (the change and the first read). */
let lastId = '';

function showStatus(text, canRetry) {
  status.hidden = false;
  status.dataset.state = canRetry ? 'problem' : 'opening';
  statusText.textContent = text;
  retry.hidden = !canRetry;
}

function load(url) {
  current = url;
  started = false;
  showStatus(message('panelOpening'), false);
  frame.src = url;
  window.clearTimeout(timer);
  timer = window.setTimeout(
    () => {
      if (!started) showStatus(message(navigator.onLine ? 'panelSlow' : 'panelOffline'), true);
    },
    navigator.onLine ? OPEN_TIMEOUT_MS : OFFLINE_TIMEOUT_MS,
  );
}

retry.addEventListener('click', () => load(current));
// Shown at once, before the awaits below.
showStatus(message('panelOpening'), false);

// The app posts this once it's on screen; nothing else is accepted from the frame.
window.addEventListener('message', (event) => {
  if (event.origin !== appOrigin || event.source !== frame.contentWindow) return;
  if (event.data?.type !== READY_MESSAGE) return;
  started = true;
  window.clearTimeout(timer);
  status.dataset.state = 'ready';
  window.setTimeout(() => {
    if (started) status.hidden = true;
  }, 220);
});

const { id: windowId } = await chrome.windows.getCurrent();

/** Acts on what's waiting in session storage: load the app (with or without text), wait, or stay put. */
function handle(pending) {
  if (pending?.id && pending.id === lastId) return;
  const action = panelAction(pending, {
    appUrl: APP_URL,
    windowId,
    now: Date.now(),
    loaded: Boolean(current),
  });
  if (!action) return;
  if (action.consume) {
    lastId = pending.id;
    void chrome.storage.session.remove(PENDING_KEY);
  }
  if (action.load) load(action.load);
}

chrome.storage.session.onChanged.addListener((changes) => {
  if (PENDING_KEY in changes) handle(changes[PENDING_KEY].newValue);
});

const { [PENDING_KEY]: pending } = await chrome.storage.session.get(PENDING_KEY);
handle(pending);
// Still reading the selection after a few seconds (the page didn't answer): open Home instead.
window.setTimeout(() => {
  if (!current) load(panelUrl(APP_URL, ''));
}, READING_WAIT_MS);
