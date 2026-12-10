import { describe, expect, it } from 'vitest';
import { ChatParseError, mask, parseWhatsApp, prepareChatInput, unmask } from '../src';
import { readData } from './helpers';

describe('mask', () => {
  const text =
    'Need a landing page… Call me on +91 98765 43210 or mail rahul.k@example.com. UPI: rahul@okaxis. Fees ₹8,000.';

  it('masks one each of phone, email and UPI, keeping amounts and punctuation', () => {
    const { masked, counts } = mask(text);
    expect(counts).toEqual({ EMAIL: 1, PHONE: 1, UPI: 1, NAME: 0 });
    expect(masked).toBe(
      'Need a landing page… Call me on [PHONE_1] or mail [EMAIL_1]. UPI: [UPI_1]. Fees ₹8,000.',
    );
  });

  it('masks only the self-introduced name, not Hinglish words or festivals', () => {
    const { masked, counts } = mask(
      'Hi, main Rahul hoon. Photos main bhej dunga. Main Diwali se pehle website chahta hoon. This is urgent.',
    );
    expect(counts.NAME).toBe(1);
    expect(masked).toContain('main [NAME_1] hoon');
    expect(masked).toContain('Photos main bhej dunga');
    expect(masked).toContain('Main Diwali se pehle');
  });

  it('masks chat sender names (except "You") and gives the same value the same token', () => {
    const { masked } = mask('Hello Riya, thanks Riya. You rock.', { senderNames: ['Riya', 'You'] });
    expect(masked).toBe('Hello [NAME_1], thanks [NAME_1]. You rock.');
  });

  it('never masks amounts or dates as phone numbers', () => {
    const { masked } = mask('Budget ₹15,000 or 1,50,000, by 15/01/2027, call 9876543210');
    expect(masked).toBe('Budget ₹15,000 or 1,50,000, by 15/01/2027, call [PHONE_1]');
  });

  it('is idempotent and round-trips through unmask', () => {
    const once = mask(text);
    expect(mask(once.masked).masked).toBe(once.masked);
    expect(unmask(once.masked, once.maskMap)).toBe(text);
  });
});

describe('parseWhatsApp: Android export', () => {
  const chat = parseWhatsApp(readData('chat-android-sample.txt'));
  const client = chat.messages.filter((m) => m.sender === 'Kapoor Sweets');

  it('parses 17 messages and skips the system line', () => {
    expect(chat.skippedSystem).toBe(1);
    expect(chat.messages).toHaveLength(17);
    expect(client).toHaveLength(14);
    expect(chat.messages.filter((m) => m.sender === 'Riya')).toHaveLength(3);
  });

  it('counts media, deleted and text messages for the client', () => {
    expect(client.filter((m) => m.media)).toHaveLength(2);
    expect(client.filter((m) => m.deleted)).toHaveLength(1);
    expect(client.filter((m) => m.text)).toHaveLength(11);
  });

  it('joins continuation lines and strips the edited marker', () => {
    expect(client.some((m) => m.text.endsWith('bana dete hain\nbaaki baad mein dekhenge'))).toBe(
      true,
    );
    expect(chat.messages.at(-1)?.text).toBe('Okay, noted 👍');
  });

  it('picks the client by default', () => {
    expect(chat.suggestedClient).toBe('Kapoor Sweets');
  });
});

describe('parseWhatsApp: iPhone export', () => {
  const chat = parseWhatsApp(readData('chat-ios-sample.txt'));
  const client = chat.messages.filter((m) => m.sender === 'Ankit Gym');
  const riya = chat.messages.filter((m) => m.sender === 'Riya');

  it('skips the encryption notice and parses 14 messages', () => {
    expect(chat.skippedSystem).toBe(1);
    expect(chat.messages).toHaveLength(14);
    expect(client).toHaveLength(10);
    expect(riya).toHaveLength(4);
  });

  it('reads media placeholders, deleted messages and continuation lines', () => {
    expect(client.filter((m) => m.media).map((m) => m.media)).toEqual(['audio', 'image']);
    expect(client.filter((m) => m.text)).toHaveLength(8);
    expect(riya.filter((m) => m.deleted)).toHaveLength(1);
    expect(
      client.some(
        (m) => m.text === 'Also need a trainer login so trainers can\nupload workout plans',
      ),
    ).toBe(true);
  });

  it('picks the client by default', () => {
    expect(chat.suggestedClient).toBe('Ankit Gym');
  });
});

describe('parseWhatsApp: other formats and errors', () => {
  it('reads 24-hour times and U+202F before am/pm', () => {
    const chat = parseWhatsApp(
      '05/12/2026, 18:40 - Client: Need a site\n05/12/2026, 6:41\u202Fpm - Me: ok',
    );
    expect(chat.messages.map((m) => m.text)).toEqual(['Need a site', 'ok']);
  });

  it('rejects text that is not a WhatsApp export', () => {
    expect(() => parseWhatsApp('just some text')).toThrow(ChatParseError);
  });
});

describe('prepareChatInput', () => {
  const chat = parseWhatsApp(readData('chat-android-sample.txt'));
  const { input, deletedMessages } = prepareChatInput(chat, 'Kapoor Sweets');

  it('builds a role-labelled transcript with masked names and exact message spans', () => {
    expect(input.masked.split('\n')[0]).toMatch(
      /^\[m1\] Client: Hello \[NAME_\d\], Sharma ji ne aapka number diya$/,
    );
    for (const message of input.messages ?? []) {
      expect(input.masked.slice(message.span!.start, message.span!.end)).toBe(message.text);
    }
    expect(input.masked).not.toContain('Kapoor');
    expect(input.masked).not.toContain('Riya');
  });

  it('counts skipped media and deleted messages', () => {
    expect(input.mediaSkipped).toEqual({ audio: 0, image: 0, video: 0, document: 0, other: 2 });
    expect(deletedMessages).toBe(1);
  });

  it('keeps only the most recent messages over the limit, and says so', () => {
    const limited = prepareChatInput(chat, 'Kapoor Sweets', { maxMessages: 5 }).input;
    expect(limited.messages).toHaveLength(5);
    expect(limited.truncated?.keptMessages).toBe(5);
  });
});

describe('places are not names', () => {
  it('masks "main Priya hoon" but leaves "main Jaipur mein" alone', async () => {
    const { mask } = await import('../src');
    expect(mask('Hi, main Priya hoon, ek website chahiye').masked).toContain('[NAME_1]');
    expect(mask('main Jaipur mein ek candle business chalati hu').masked).toBe(
      'main Jaipur mein ek candle business chalati hu',
    );
    expect(mask('I am Delhi based, need a logo').masked).toContain('Delhi');
  });
});
