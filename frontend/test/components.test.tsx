import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { HighlightTextArea, segment } from '../src/components/brief/HighlightTextArea';
import { ItemCard } from '../src/components/brief/ItemCard';
import { ReadinessGauge } from '../src/components/brief/ReadinessGauge';
import { StatusBadge } from '../src/components/brief/StatusBadge';
import { StepIndicator } from '../src/components/progress/StepIndicator';
import { Button } from '../src/components/ui/Button';
import { SegmentedControl } from '../src/components/ui/SegmentedControl';

const BAKERY =
  'Hi bhaiya, mujhe apni bakery ke liye ek simple website chahiye. Kuch Zomato jaisa jisme menu dikhe aur log online order kar sakein. Diwali se pehle ho jaye toh best hai, budget zyada nahi hai.';

describe('StatusBadge', () => {
  it('always shows the status word, with a line glyph beside it', () => {
    const { container } = render(
      <>
        <StatusBadge status="confirmed" />
        <StatusBadge status="unclear" />
        <StatusBadge status="missing" />
        <StatusBadge status="assumption" />
        <StatusBadge status="tbc" />
      </>,
    );
    for (const word of ['Confirmed', 'Unclear', 'Missing', 'Assumption', 'To be confirmed']) {
      expect(screen.getByText(word)).toBeInTheDocument();
    }
    // Five glyphs, all hidden from screen readers (the word carries the meaning).
    const glyphs = container.querySelectorAll('svg[aria-hidden="true"]');
    expect(glyphs).toHaveLength(5);
  });

  it("uses the client's wording in client mode", () => {
    render(
      <>
        <StatusBadge status="confirmed" clientMode />
        <StatusBadge status="unclear" clientMode />
        <StatusBadge status="missing" clientMode />
      </>,
    );
    expect(screen.getByText('Clear')).toBeInTheDocument();
    expect(screen.getByText('Could be read different ways')).toBeInTheDocument();
    expect(screen.getByText('Not in your request yet')).toBeInTheDocument();
  });
});

describe('StepIndicator', () => {
  it('marks the current step, links done steps and announces the position', () => {
    render(
      <MemoryRouter>
        <StepIndicator current="review" hrefs={{ paste: '/app' }} />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Progress' });
    expect(within(nav).getByRole('link', { name: /Paste/ })).toHaveAttribute('href', '/app');
    expect(within(nav).getByText('Review').closest('[aria-current]')).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(within(nav).queryByRole('link', { name: /Brief/ })).toBeNull();
    expect(screen.getByText('Step 2 of 3, Review')).toBeInTheDocument();
  });

  it('uses Paste → Check → Improve in client mode', () => {
    render(
      <MemoryRouter>
        <StepIndicator current="brief" clientMode />
      </MemoryRouter>,
    );
    expect(screen.getByText('Check')).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 3, Improve')).toBeInTheDocument();
  });
});

describe('HighlightTextArea', () => {
  it('splits text into plain and highlighted runs that rebuild the original exactly', () => {
    const runs = segment('make it modern and quick', [
      { span: { start: 8, end: 14 }, kind: 'loaded' },
      { span: { start: 19, end: 24 }, kind: 'urgency' },
    ]);
    expect(runs.map((r) => r.text).join('')).toBe('make it modern and quick');
    expect(runs.filter((r) => r.kind).map((r) => r.text)).toEqual(['modern', 'quick']);
  });

  it('ignores overlapping or out-of-range spans instead of corrupting the text', () => {
    const runs = segment('abc', [
      { span: { start: 0, end: 2 }, kind: 'loaded' },
      { span: { start: 1, end: 3 }, kind: 'loaded' },
      { span: { start: 2, end: 9 }, kind: 'money' },
    ]);
    expect(runs.map((r) => r.text).join('')).toBe('abc');
  });

  it("underlines vague words from the client's message and says how many", () => {
    const { container } = render(
      <HighlightTextArea label="Request" value={BAKERY} onChange={() => undefined} />,
    );
    const marked = [...container.querySelectorAll('mark')].map((m) => m.textContent);
    expect(marked).toContain('simple');
    expect(screen.getByText(/phrases? highlighted/)).toBeInTheDocument();
    // The mirror is decorative; the real field is the labelled textarea.
    expect(screen.getByRole('textbox', { name: 'Request' })).toHaveValue(BAKERY);
  });

  it('reports typing and warns past the 12,000-character limit', () => {
    const onChange = vi.fn();
    const { rerender } = render(<HighlightTextArea label="Request" value="" onChange={onChange} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'make app' } });
    expect(onChange).toHaveBeenCalledWith('make app');
    rerender(<HighlightTextArea label="Request" value={'x'.repeat(12_001)} onChange={onChange} />);
    expect(
      screen.getByText(/Only the first 12,000 characters will be analysed/),
    ).toBeInTheDocument();
  });
});

describe('ReadinessGauge', () => {
  it('names the score and band, and links drivers to their questions', async () => {
    const onDriver = vi.fn();
    render(
      <ReadinessGauge
        readiness={{
          score: 34,
          band: 'not_ready',
          drivers: [
            { label: 'Which pages do you need?', gain: 9, questionId: 'q-pages', slotId: 'pages' },
          ],
        }}
        onDriver={onDriver}
      />,
    );
    expect(
      screen.getByRole('img', { name: 'Readiness 34 out of 100: Not ready to quote' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Which pages do you need/ }));
    expect(onDriver).toHaveBeenCalledWith('q-pages');
  });
});

describe('ItemCard inline editing', () => {
  it('saves on Enter and keeps the original on Escape', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<ItemCard status="confirmed" statement="Online ordering" onCommit={onCommit} />);

    await user.click(screen.getByRole('button', { name: 'Edit: Online ordering' }));
    const field = screen.getByRole('textbox', { name: 'Statement' });
    await user.clear(field);
    await user.type(field, 'Online ordering with delivery{Enter}');
    expect(onCommit).toHaveBeenCalledWith('Online ordering with delivery');

    await user.click(screen.getByRole('button', { name: 'Edit: Online ordering' }));
    await user.type(screen.getByRole('textbox', { name: 'Statement' }), ' changed{Escape}');
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});

describe('Controls', () => {
  it('lets a segmented control choose by click, as a radio group', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Mode"
        value="freelancer"
        onChange={onChange}
        segments={[
          { value: 'freelancer', label: "Reviewing a client's request" },
          { value: 'client', label: 'Checking my own request' },
        ]}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Checking my own request' }));
    expect(onChange).toHaveBeenCalledWith('client');
  });

  it('blocks clicks while a button is loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Preparing PDF…
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Preparing PDF…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
