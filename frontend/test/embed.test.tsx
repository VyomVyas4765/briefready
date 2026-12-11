import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EMBED_READY_MESSAGE,
  announceEmbedReady,
  isEmbedded,
  rememberEmbed,
} from '../src/lib/embed';
import { ShareTargetPage } from '../src/pages/ShareTargetPage';
import { useBriefStore } from '../src/state/briefStore';

/** Puts the app inside a frame (the extension's side panel) for one test; returns the parent window. */
function inFrame() {
  const parent = { postMessage: vi.fn() };
  Object.defineProperty(window, 'top', { configurable: true, get: () => parent });
  Object.defineProperty(window, 'parent', { configurable: true, get: () => parent });
  return parent;
}

const ownTop = Object.getOwnPropertyDescriptor(window, 'top');
const ownParent = Object.getOwnPropertyDescriptor(window, 'parent');
afterEach(() => {
  for (const [key, own] of [
    ['top', ownTop],
    ['parent', ownParent],
  ] as const) {
    if (own) Object.defineProperty(window, key, own);
    else Reflect.deleteProperty(window, key);
  }
  sessionStorage.clear();
  useBriefStore.getState().setDraftText('');
});

describe('embed mode (the extension side panel)', () => {
  it('is on only after ?embed=1, and only inside a frame', () => {
    expect(isEmbedded()).toBe(false);
    rememberEmbed('?embed=1');
    // In a tab of its own (a link opened from the panel) it's the normal app.
    expect(isEmbedded()).toBe(false);
    inFrame();
    expect(isEmbedded()).toBe(true);
  });

  it('stays off in a frame opened without ?embed=1', () => {
    inFrame();
    rememberEmbed('?text=hello');
    expect(isEmbedded()).toBe(false);
  });

  it('tells the panel only that the app has started', () => {
    const parent = inFrame();
    announceEmbedReady();
    expect(parent.postMessage).not.toHaveBeenCalled();
    rememberEmbed('?embed=1');
    announceEmbedReady();
    expect(parent.postMessage).toHaveBeenCalledExactlyOnceWith({ type: EMBED_READY_MESSAGE }, '*');
  });
});

describe('share target', () => {
  function open(url: string) {
    const router = createMemoryRouter(
      [
        { path: '/share-target', element: <ShareTargetPage /> },
        { path: '/app', element: <p>Home</p> },
      ],
      { initialEntries: [url] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it('puts the text from after "#" in the paste box, then opens Home without it', async () => {
    const text = 'Karan: Need a website for my bakery\nKaran: budget 20k & a logo, 100% by Diwali';
    const router = open(`/share-target?embed=1#${new URLSearchParams({ text }).toString()}`);
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(useBriefStore.getState().draftText).toBe(text);
    expect(router.state.location.pathname).toBe('/app');
    expect(router.state.location.hash).toBe('');
  });

  it('still takes ?title&text&url from the installed app, each piece once', async () => {
    const params = new URLSearchParams({
      title: 'Bakery website',
      text: 'Bakery website',
      url: 'https://example.com/brief',
    });
    open(`/share-target?${params.toString()}`);
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(useBriefStore.getState().draftText).toBe('Bakery website\nhttps://example.com/brief');
  });

  it('leaves the paste box alone when nothing came with it', async () => {
    useBriefStore.getState().setDraftText('My own draft');
    open('/share-target?embed=1');
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(useBriefStore.getState().draftText).toBe('My own draft');
  });
});
