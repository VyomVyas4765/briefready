/**
 * The review's notice banners: notices with fixed wording follow the app's language; notices that carry the
 * request's details stay as the analysis wrote them. English matches the engine's own wording.
 */
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Notices } from '../src/components/review/Notices';
import { loadHindi, setLanguage } from '../src/i18n';
import '../src/i18n/extra';
// The engine's own wording, read from its source (not exported: the app doesn't need it).
import { NOTICE_TEXT } from '../../shared/src/derive/notices';

const read = (path: string) =>
  JSON.parse(readFileSync(resolve(__dirname, '..', path), 'utf8')) as {
    review: { noticeBody: Record<string, string> };
    notices?: { kind: string; message: string }[];
  };

describe('notice banners', () => {
  afterAll(() => setLanguage('en'));

  it("English matches the engine's and the samples' wording", () => {
    const body = read('src/i18n/en.extra.json').review.noticeBody;
    for (const [kind, text] of Object.entries(NOTICE_TEXT)) {
      if (kind in body) expect(body[kind], kind).toBe(text);
    }
    const sample = read('public/samples/modern-website.json').notices!.find(
      (n) => n.kind === 'sample',
    );
    expect(body.sample).toBe(sample!.message);
  });

  it('shows fixed notices in Hindi and keeps request details as written', async () => {
    await loadHindi();
    await setLanguage('hi');
    render(
      <Notices
        notices={[
          {
            id: 'notice-sample',
            kind: 'sample',
            message: 'This is a sample request, analysed ahead of time so it opens instantly.',
          },
          {
            id: 'mixed',
            kind: 'mixed_types',
            message: 'This request covers more than one kind of project: Online store + Website.',
          },
        ]}
      />,
    );
    expect(screen.getByText('सैंपल')).toBeTruthy();
    expect(screen.getByText(/यह एक सैंपल रिक्वेस्ट है/)).toBeTruthy();
    expect(screen.queryByText(/analysed ahead of time/)).toBeNull();
    expect(screen.getByText(/Online store \+ Website/)).toBeTruthy();
  });
});
