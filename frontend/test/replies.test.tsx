import type { Analysis, AnswersResponse, BriefSection, ShareAnswer } from '@briefready/shared';
import { prepareTextInput, rulesPipeline } from '@briefready/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnswerSection } from '../src/components/brief/AnswerSection';
import { ChangesList, RepliesBanner, clientName } from '../src/components/brief/ClientReplies';
import {
  applyClientReplies,
  clientAnswers,
  undoClientChanges,
  type LinkAnswers,
} from '../src/lib/replies';
import { useBriefStore } from '../src/state/briefStore';

const REQUEST =
  'Need a website for my bakery. Something modern. Can we launch before Navratri? Call me on 98765 43210.';
const asOf = new Date('2026-12-09T10:00:00Z');

const store = () => useBriefStore.getState();
const current = () => store().analysis!;

const answer = (questionId: string, text: string, at: string, choice?: number): ShareAnswer => ({
  questionId,
  question: `Question ${questionId}?`,
  text,
  at,
  ...(choice !== undefined ? { choice } : {}),
});
const link = (shareId: string, answers: ShareAnswer[], questions = 7): LinkAnswers => ({
  shareId,
  answers: { answers, questions, updatedAt: answers.at(-1)?.at ?? '2026-12-10T10:00:00.000Z' },
});

beforeEach(() => {
  const analysis: Analysis = rulesPipeline(prepareTextInput(REQUEST), {
    id: 'a-replies',
    mode: 'freelancer',
    now: asOf,
  });
  store().show(analysis);
});

describe('client answers on the freelancer’s side', () => {
  it('keeps the newest answer per question across links, and what is not applied yet', () => {
    const answers = clientAnswers(current(), [
      link('linkAAAAAAAA', [
        answer('q-missing-budget', 'Under ₹10,000', '2026-12-10T09:00:00.000Z', 0),
      ]),
      link('linkBBBBBBBB', [
        answer('q-missing-budget', '₹10,000–25,000', '2026-12-10T11:00:00.000Z', 1),
        answer('q-unclear-deadline', 'Yes, before then', '2026-12-10T11:00:00.000Z', 0),
      ]),
    ]);
    expect(answers.replies.map((r) => r.text)).toEqual(['₹10,000–25,000', 'Yes, before then']);
    expect(answers).toMatchObject({ answered: 2, total: 7, latestAt: '2026-12-10T11:00:00.000Z' });
    expect(answers.pending).toHaveLength(2);

    applyClientReplies(answers.pending.slice(0, 1));
    store().skipReplies([answers.pending[1]!.id]);
    expect(clientAnswers(current(), [link('linkBBBBBBBB', [])]).pending).toEqual([]);
    const after = clientAnswers(current(), [
      link('linkBBBBBBBB', [
        answer('q-missing-budget', '₹10,000–25,000', '2026-12-10T11:00:00.000Z', 1),
        answer('q-unclear-deadline', 'Yes, before then', '2026-12-10T11:00:00.000Z', 0),
      ]),
    ]);
    expect(after.pending).toEqual([]);
  });

  it('applies answers in the store, and undoes them', () => {
    const before = current();
    const { pending } = clientAnswers(before, [
      link('linkBBBBBBBB', [
        answer('q-unclear-deadline', 'Yes, before then', '2026-12-10T11:00:00.000Z', 0),
      ]),
    ]);
    const changes = applyClientReplies(pending);
    expect(changes).toHaveLength(1);
    const deadline = current().points.find((p) => p.slotId === 'deadline')!;
    expect(deadline).toMatchObject({
      status: 'confirmed',
      statement: 'Live before 30 September 2027 (Navratri)',
    });
    expect(current().readiness.score!).toBeGreaterThan(before.readiness.score!);
    undoClientChanges(changes.map((c) => c.id));
    expect(current().points).toEqual(before.points);
    expect(current().changes).toEqual([]);
  });

  it('names the client from a chat, and says how many answers are new', () => {
    expect(clientName(current(), 'Your client')).toBe('Your client');
    expect(
      clientName(
        {
          input: {
            ...current().input,
            clientSender: '[NAME_1]',
            maskMap: { '[NAME_1]': 'Karan M' },
          },
        },
        'Your client',
      ),
    ).toBe('Karan');
    const answers = clientAnswers(current(), [
      link('linkBBBBBBBB', [
        answer('q-missing-budget', 'Under ₹10,000', new Date().toISOString(), 0),
      ]),
    ]);
    render(<RepliesBanner analysis={current()} answers={answers} onReview={() => {}} />);
    expect(screen.getByText(/Your client answered 1 of 7 questions/)).toBeInTheDocument();
    expect(screen.getByText("1 answer isn't in the brief yet.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review answers' })).toBeInTheDocument();
  });

  it('lists each change with its own Undo', async () => {
    const { pending } = clientAnswers(current(), [
      link('linkBBBBBBBB', [
        answer('q-unclear-deadline', 'Yes, before then', '2026-12-10T11:00:00.000Z', 0),
      ]),
    ]);
    applyClientReplies(pending);
    render(<ChangesList analysis={current()} u={(t) => t} />);
    expect(
      screen.getByText('Confirmed: Live before 30 September 2027 (Navratri)'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Undo: Confirmed/ }));
    expect(current().changes).toEqual([]);
  });
});

describe('answering on the shared page', () => {
  const section: BriefSection = {
    id: 'open',
    heading: 'Before I can quote',
    items: [
      {
        id: 'q-missing-budget',
        text: 'Budget',
        question: 'What budget range do you have in mind?',
        options: ['Under ₹10,000', '₹10,000–25,000'],
        allowOther: true,
      },
      { id: 'q-user-1', text: 'One more thing', question: 'How should I reach you?' },
      { id: 'open-also', text: 'Also to agree', detail: 'Hosting' },
    ],
  };
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends the options picked and the client’s own words, with contact details hidden', async () => {
    const saved: AnswersResponse = {
      answers: [],
      questions: 2,
      updatedAt: new Date().toISOString(),
    };
    fetchMock.mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { answers: ShareAnswer[] };
      saved.answers = body.answers.map((a) => ({ ...a, question: 'q', at: saved.updatedAt! }));
      return new Response(JSON.stringify(saved), { status: 200 });
    });
    const onSent = vi.fn();
    render(
      <AnswerSection
        section={section}
        shareId="abcdefghijkl"
        sent={[]}
        expiresAt={new Date(Date.now() + 86_400_000 * 7).toISOString()}
        onSent={onSent}
      />,
    );
    const send = screen.getByRole('button', { name: 'Send answers' });
    expect(send).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: '₹10,000–25,000' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Your answer' }),
      'WhatsApp me on 98765 43210',
    );
    expect(screen.getByText('2 of 2 answered')).toBeInTheDocument();
    await userEvent.click(send);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/api\/shares\/abcdefghijkl\/replies$/);
    expect(JSON.parse(String(init?.body))).toEqual({
      answers: [
        { questionId: 'q-missing-budget', text: '₹10,000–25,000', choice: 1 },
        { questionId: 'q-user-1', text: 'WhatsApp me on [phone number hidden]' },
      ],
    });
    expect(onSent).toHaveBeenCalledOnce();
    expect(await screen.findByText('Thanks, your answers were sent.')).toBeInTheDocument();
  });

  it('opens a text box for "In my own words", and says when the link has expired', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 410 }));
    render(
      <AnswerSection
        section={section}
        shareId="abcdefghijkl"
        sent={[]}
        expiresAt={new Date(Date.now() + 86_400_000).toISOString()}
        onSent={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'In my own words' }));
    const own = screen.getAllByRole('textbox')[0]!;
    await userEvent.type(own, 'Around 30k');
    await userEvent.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(
      await screen.findByText("This link has expired, so answers can't be sent any more."),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Under ₹10,000' })).toBeDisabled();
  });
});
