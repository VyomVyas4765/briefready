import { checkSelection, COMMAND_ID, MENU_ID, PENDING_KEY, readPageSelection } from './lib.js';

/**
 * The extension's background worker: the right-click menu, the shortcut and the toolbar button. Each one
 * opens the side panel (sidepanel.html), which shows the BriefReady site.
 */

/** The extension calls checkSelection needs. */
const browser = {
  openPanel: (windowId) => chrome.sidePanel.open({ windowId }),
  readSelection: async (tabId, frameId) => {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: readPageSelection,
    });
    return typeof result?.result === 'string' ? result.result : undefined;
  },
  store: (pending) => chrome.storage.session.set({ [PENDING_KEY]: pending }),
  now: () => Date.now(),
  newId: () => crypto.randomUUID(),
};

chrome.runtime.onInstalled.addListener(() => {
  // Menus outlive the worker; after an update the old one is replaced, not doubled.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: chrome.i18n.getMessage('menuCheck'),
      contexts: ['selection'],
    });
  });
});

// The toolbar button opens the panel on Home.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab) return;
  void checkSelection(
    { tab, frameId: info.frameId ?? 0, selectionText: info.selectionText ?? '' },
    browser,
  );
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== COMMAND_ID || !tab) return;
  void checkSelection({ tab, frameId: 0 }, browser);
});

// No test can click the browser's own menu, so the end-to-end test runs what a click runs through this.
self.checkSelection = (click) => checkSelection(click, browser);
