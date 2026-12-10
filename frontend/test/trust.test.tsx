import type { TrustResponse } from '@briefready/shared';
import { prepareTextInput, rulesPipeline } from '@briefready/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AidsPanel } from '../src/components/review/Aids';
import { flagTypeOf, loadedWordId } from '../src/lib/flags';
import { TrustPage } from '../src/pages/TrustPage';
import { useBriefStore } from '../src/state/briefStore';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('flags', () => {
  const analysis = rulesPipeline(
    prepareTextInput(
      'Need a modern website like Swiggy. We need 5 pages. Actually one page. Unlimited revisions please.',
    ),
    { id: 'flags' },
  );

  it('names the coaching tip each Unclear point gets', () => {
    const unclear = analysis.points.filter((p) => p.status === 'unclear');
    const kinds = unclear.map((p) => flagTypeOf(p, analysis));
    expect(kinds).toContain('loaded_word');
    expect(kinds).toContain('like_ref');
    expect(kinds).toContain('contradiction');
    expect(loadedWordId('lw-modern-12')).toBe('modern');
  });

  it('hides a flag marked "Not useful", sends only its type, and can be undone', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    useBriefStore.getState().show(analysis);
    const view = () => useBriefStore.getState().analysis!;
    const { rerender } = render(<AidsPanel analysis={view()} u={(t) => t} open />);
    const loaded = view().aids.loadedWords.find((w) => w.term.toLowerCase() === 'modern')!;
    await userEvent.click(
      screen.getByRole('button', { name: 'Not useful: hide “modern” in this brief' }),
    );
    expect(view().hiddenFlags).toEqual([loaded.id]);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toEqual({
      flagType: 'loaded_word',
      lexiconTermId: 'modern',
    });
    rerender(<AidsPanel analysis={view()} u={(t) => t} open />);
    expect(screen.queryByRole('button', { name: /hide “modern”/ })).toBeNull();
    // Every flag kind shown has its coaching.
    expect(screen.getAllByText(/^Coaching:/).length).toBeGreaterThan(1);
  });
});

describe('Trust page', () => {
  const report: TrustResponse = {
    runs: [
      {
        at: new Date().toISOString(),
        commit: '0696217abc',
        engineVersion: '0.2.0',
        ai: 'gemini',
        cases: 60,
        metrics: [
          {
            key: 'quotes_verified',
            label: 'Quotes verified against the text',
            value: 100,
            unit: 'percent',
            hit: 210,
            total: 210,
            target: '100%',
            pass: true,
          },
          {
            key: 'band_match',
            label: 'Readiness band as labelled',
            value: 72,
            unit: 'percent',
            hit: 26,
            total: 36,
            target: '≥ 80%',
            pass: false,
          },
          {
            key: 'latency_p50',
            label: 'Full analysis time, median',
            value: 6400,
            unit: 'ms',
            target: '≤ 10 s',
            pass: true,
          },
          {
            key: 'expectations_passed',
            label: 'Cases matching every label',
            value: 78,
            unit: 'percent',
            hit: 47,
            total: 60,
            target: 'Reported',
            pass: true,
            informational: true,
          },
        ],
        rows: [
          {
            id: 'modern-website',
            group: 'sample',
            engineMode: 'full',
            ms: 5200,
            passed: true,
            failures: [],
          },
          {
            id: 'gym-app',
            group: 'sample',
            engineMode: 'full',
            ms: 4100,
            passed: false,
            failures: ['band: expected not_ready, got almost (64)'],
          },
        ],
      },
      {
        at: '2026-12-01T10:00:00.000Z',
        engineVersion: '0.2.0',
        ai: 'gemini',
        cases: 31,
        metrics: [
          {
            key: 'band_match',
            label: 'x',
            value: 85,
            unit: 'percent',
            target: '≥ 80%',
            pass: true,
          },
        ],
      },
    ],
    feedback: [{ flagType: 'loaded_word', lexiconTermId: 'modern', count: 3 }],
  };

  it('shows each measure against its target in words, the trend, every case and the feedback', async () => {
    fetchMock.mockResolvedValue(Response.json(report));
    render(
      <MemoryRouter>
        <TrustPage />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('heading', { name: 'Latest run: 2 of 3 targets met' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('row', {
        name: /Readiness band as labelled 72% \(26 of 36\) ≥ 80% Below target/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('row', { name: /Full analysis time, median 6.4 s ≤ 10 s Pass/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('row', { name: /Cases matching every label .* Reported/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('From 85 to 72 over 2 runs')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /code 0696217/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/commit/0696217abc'),
    );
    expect(screen.getByText('band: expected not_ready, got almost (64)')).toBeInTheDocument();
    expect(screen.getByText('A word that means different things')).toBeInTheDocument();
  });

  it('says so when there are no runs yet, and offers a retry when it can’t load', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ runs: [], feedback: [] }));
    const { unmount } = render(
      <MemoryRouter>
        <TrustPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('No runs yet.')).toBeInTheDocument();
    unmount();
    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
    render(
      <MemoryRouter>
        <TrustPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("The report couldn't be loaded.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
