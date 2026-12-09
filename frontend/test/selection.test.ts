import { parseWhatsApp, prepareChatInput, prepareTextInput } from '@briefready/shared';
import { describe, expect, it } from 'vitest';
import { clientWords, maskedCounts } from '../src/lib/selection';

const span = (text: string, words: string) => {
  const start = text.indexOf(words);
  return { start, end: start + words.length };
};

describe('clientWords', () => {
  it('trims spaces from the selection', () => {
    const input = prepareTextInput('Need a simple website before Diwali.');
    const picked = clientWords(input, span(input.masked, ' simple website '));
    expect(picked).toMatchObject({ text: 'simple website' });
  });

  it('refuses a selection of a letter or a space', () => {
    const input = prepareTextInput('Need a simple website before Diwali.');
    expect(clientWords(input, span(input.masked, 'a '))).toEqual({ problem: 'too_short' });
  });

  it("in a chat, accepts only the client's own messages, one at a time", () => {
    const chat = parseWhatsApp(
      [
        '12/10/26, 10:02 - Kapoor Sweets: Humein website chahiye with online ordering',
        '12/10/26, 10:05 - Riya: Sure! Do you want a gallery too?',
        '12/10/26, 10:06 - Kapoor Sweets: Haan, gallery bhi',
      ].join(String.fromCharCode(10)),
    );
    const { input } = prepareChatInput(chat, 'Kapoor Sweets');
    const text = input.masked;
    expect(clientWords(input, span(text, 'online ordering'))).toMatchObject({
      text: 'online ordering',
    });
    expect('messageId' in clientWords(input, span(text, 'online ordering'))).toBe(true);
    expect(clientWords(input, span(text, 'gallery too'))).toEqual({ problem: 'not_client' });
    const across = { start: text.indexOf('ordering'), end: text.indexOf('gallery bhi') + 7 };
    expect(clientWords(input, across)).toEqual({ problem: 'several_messages' });
  });
});

describe('maskedCounts', () => {
  it('counts each distinct contact detail once, by kind', () => {
    const input = prepareTextInput(
      'Call 98765 43210 or 98765 43210, mail a@b.in or pay me at riya@okaxis.',
    );
    const counts = maskedCounts(input);
    expect(counts.PHONE).toBe(1);
    expect(counts.EMAIL + counts.UPI).toBe(2);
  });
});
