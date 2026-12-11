import { describe, expect, it, vi } from 'vitest';
import {
  MAX_CHARS,
  PENDING_MAX_AGE_MS,
  checkSelection,
  cleanSelection,
  panelAction,
  panelUrl,
} from '../lib.js';

const APP = 'https://briefready.example';

describe('cleanSelection', () => {
  it('keeps line breaks and drops what sites add around the words', () => {
    const fromWhatsApp =
      '\u200eKaran: Need a website for my bakery\u00a0 \r\n\r\n\r\n\u200fKaran: budget around 20k\u202f';
    expect(cleanSelection(fromWhatsApp)).toBe(
      'Karan: Need a website for my bakery\n\nKaran: budget around 20k',
    );
  });

  it('keeps the joiners Hindi and emoji need', () => {
    // क्‍या (with a zero-width joiner, U+200D), a non-joiner (U+200C), and 👩‍💻 (woman + joiner + laptop).
    const text = 'क्\u200dया website क्\u200cष \ud83d\udc69\u200d\ud83d\udcbb';
    expect(cleanSelection(text)).toBe(text);
  });

  it('cuts very long selections without splitting an emoji', () => {
    const long = 'a'.repeat(MAX_CHARS - 1) + '\ud83d\ude00 more';
    const clean = cleanSelection(long);
    expect(clean.length).toBe(MAX_CHARS - 1);
    expect(clean.endsWith('a')).toBe(true);
  });

  it('copes with nothing selected', () => {
    expect(cleanSelection('')).toBe('');
    expect(cleanSelection(undefined)).toBe('');
    expect(cleanSelection('  \n\n ')).toBe('');
  });
});

describe('panelUrl', () => {
  it('opens Home in embed mode when there is no text', () => {
    expect(panelUrl(APP, '')).toBe(`${APP}/app?embed=1`);
  });

  it('puts the text after "#", where it never reaches a server', () => {
    const text = 'Need a site & logo\n50% now, rest later #urgent';
    const url = new URL(panelUrl(APP, text));
    expect(url.pathname).toBe('/share-target');
    expect(url.search).toBe('?embed=1');
    expect(new URLSearchParams(url.hash.slice(1)).get('text')).toBe(text);
  });

  it('keeps Devanagari intact', () => {
    const text = 'मुझे वेबसाइट चाहिए, बजट 15k';
    const url = new URL(panelUrl(APP, text));
    expect(new URLSearchParams(url.hash.slice(1)).get('text')).toBe(text);
  });
});

/** The browser calls checkSelection makes, recorded in the order they start. */
function fakeBrowser({ selection, readFails = false } = {}) {
  const calls = [];
  return {
    calls,
    openPanel: vi.fn(async (windowId) => {
      calls.push(['openPanel', windowId]);
    }),
    readSelection: vi.fn(async (tabId, frameId) => {
      calls.push(['readSelection', tabId, frameId]);
      if (readFails) throw new Error('Cannot access contents of the page');
      return selection;
    }),
    store: vi.fn(async (pending) => {
      calls.push(['store', pending]);
    }),
    now: () => 1000,
    newId: () => 'sel-1',
  };
}

describe('checkSelection', () => {
  it('opens the panel before anything is awaited, then leaves the page selection for it', async () => {
    const browser = fakeBrowser({ selection: 'Line one\nLine two' });
    const done = checkSelection(
      { tab: { id: 7, windowId: 3 }, frameId: 2, selectionText: 'Line one Line two' },
      browser,
    );
    // Synchronously, before the first await: "reading" stored and the panel asked to open.
    expect(browser.calls.map((c) => c[0])).toEqual(['store', 'openPanel', 'readSelection']);
    expect(browser.calls[0][1]).toEqual({ id: 'sel-1', at: 1000, windowId: 3, reading: true });
    expect(browser.openPanel).toHaveBeenCalledWith(3);
    expect(browser.readSelection).toHaveBeenCalledWith(7, 2);

    await expect(done).resolves.toBe('Line one\nLine two');
    expect(browser.store).toHaveBeenLastCalledWith({
      id: 'sel-1',
      at: 1000,
      windowId: 3,
      text: 'Line one\nLine two',
    });
  });

  it("uses the menu's own copy when the page can't be read", async () => {
    const browser = fakeBrowser({ readFails: true });
    await expect(
      checkSelection({ tab: { id: 7, windowId: 3 }, selectionText: ' Need a logo ' }, browser),
    ).resolves.toBe('Need a logo');
  });

  it("uses the menu's copy when the page reports nothing selected", async () => {
    const browser = fakeBrowser({ selection: '   ' });
    await expect(
      checkSelection({ tab: { id: 7, windowId: 3 }, selectionText: 'From the menu' }, browser),
    ).resolves.toBe('From the menu');
  });

  it("doesn't try to read a tab without an id", async () => {
    const browser = fakeBrowser({ selection: 'never read' });
    await expect(
      checkSelection({ tab: { windowId: 3 }, selectionText: 'menu text' }, browser),
    ).resolves.toBe('menu text');
    expect(browser.readSelection).not.toHaveBeenCalled();
  });

  it('still stores the text when the panel refuses to open', async () => {
    const browser = fakeBrowser({ selection: 'Some text' });
    browser.openPanel = vi.fn(async () => {
      throw new Error('sidePanel.open() may only be called in response to a user gesture.');
    });
    await expect(checkSelection({ tab: { id: 1, windowId: 1 } }, browser)).resolves.toBe(
      'Some text',
    );
    expect(browser.store).toHaveBeenCalledTimes(2);
  });

  it('stores an empty selection (the shortcut with nothing selected)', async () => {
    const browser = fakeBrowser({ selection: '' });
    await expect(checkSelection({ tab: { id: 1, windowId: 1 } }, browser)).resolves.toBe('');
    expect(browser.store).toHaveBeenLastCalledWith(expect.objectContaining({ text: '' }));
  });
});

describe('panelAction', () => {
  const panel = { appUrl: APP, windowId: 3, now: 5000, loaded: false };
  const pending = (extra) => ({ id: 'sel-1', at: 4000, windowId: 3, ...extra });

  it('opens Home when nothing is waiting', () => {
    expect(panelAction(undefined, panel)).toEqual({ load: `${APP}/app?embed=1` });
    expect(panelAction(undefined, { ...panel, loaded: true })).toBeUndefined();
  });

  it('waits while the selection is being read', () => {
    expect(panelAction(pending({ reading: true }), panel)).toEqual({ wait: true });
  });

  it('loads the text and marks it as taken', () => {
    expect(panelAction(pending({ text: 'Need a site' }), { ...panel, loaded: true })).toEqual({
      load: panelUrl(APP, 'Need a site'),
      consume: true,
    });
  });

  it('leaves an open app alone for an empty selection, and opens Home if nothing is open', () => {
    expect(panelAction(pending({ text: '' }), { ...panel, loaded: true })).toEqual({
      consume: true,
    });
    expect(panelAction(pending({ text: '' }), panel)).toEqual({
      load: `${APP}/app?embed=1`,
      consume: true,
    });
  });

  it("ignores another window's selection and old ones", () => {
    expect(panelAction(pending({ text: 'x', windowId: 9 }), { ...panel, loaded: true })).toBe(
      undefined,
    );
    const old = pending({ text: 'x', at: panel.now - PENDING_MAX_AGE_MS - 1 });
    expect(panelAction(old, panel)).toEqual({ load: `${APP}/app?embed=1` });
  });
});
