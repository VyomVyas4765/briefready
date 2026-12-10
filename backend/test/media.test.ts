import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ReadScreenshotResponseSchema, TranscribeResponseSchema } from '@briefready/shared';
import { createApp } from '../src/app';
import { parseEnv } from '../src/env';
import { createLogger } from '../src/logger';
import { GroqMedia, sentenceParts } from '../src/media/groq';
import { MediaChain } from '../src/media/MediaAdapter';
import { MOCK_TRANSCRIPT, MockMedia } from '../src/media/mock';
import type { Media } from '../src/media';

const both = (...providers: MockMedia[]): Media => ({
  speech: new MediaChain(providers),
  images: new MediaChain(providers),
});

function makeApp(media: Media = both(new MockMedia()), overrides: NodeJS.ProcessEnv = {}) {
  const env = parseEnv({ NODE_ENV: 'test', SHARE_STORE: 'memory', ...overrides });
  return createApp(env, createLogger(env), { llm: null, media });
}

const audio = Buffer.from('OggS fake opus bytes');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

describe('voice notes', () => {
  it('returns the words with their moments, and is never cached', async () => {
    const res = await request(makeApp())
      .post('/api/transcribe')
      .set('Content-Type', 'audio/ogg; codecs=opus')
      .send(audio);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = TranscribeResponseSchema.parse(res.body);
    expect(body.segments).toEqual(MOCK_TRANSCRIPT);
    expect(body.durationMs).toBe(21_000);
  });

  it('refuses other file types, empty files and files over 15 MB', async () => {
    const app = makeApp();
    const post = (type: string, body: Buffer) =>
      request(app).post('/api/transcribe').set('Content-Type', type).send(body);
    expect((await post('application/pdf', audio)).status).toBe(415);
    expect((await post('audio/ogg', Buffer.alloc(0))).status).toBe(400);
    expect((await post('audio/ogg', Buffer.alloc(15 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it('falls back to the next provider, and says so plainly when all fail or none is set up', async () => {
    const fallback = await request(
      makeApp(both(new MockMedia({ fail: true }), new MockMedia({ name: 'second' }))),
    )
      .post('/api/transcribe')
      .set('Content-Type', 'audio/mpeg')
      .send(audio);
    expect(fallback.body.provider).toBe('second');
    const failed = await request(makeApp(both(new MockMedia({ fail: true }))))
      .post('/api/transcribe')
      .set('Content-Type', 'audio/mpeg')
      .send(audio);
    expect(failed.status).toBe(502);
    expect(failed.body.error).toBe('media_failed');
    const none = await request(makeApp(both()))
      .post('/api/transcribe')
      .set('Content-Type', 'audio/mpeg')
      .send(audio);
    expect(none.status).toBe(503);
  });

  it('limits how many files one address can send', async () => {
    const app = makeApp(both(new MockMedia()), { RATE_LIMIT_MEDIA_PER_HOUR: '1' });
    const post = () =>
      request(app).post('/api/transcribe').set('Content-Type', 'audio/wav').send(audio);
    expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(429);
  });

  it('gives a live call’s chunks their own, larger allowance', async () => {
    const app = makeApp(both(new MockMedia()), {
      RATE_LIMIT_MEDIA_PER_HOUR: '1',
      RATE_LIMIT_CALL_CHUNKS_PER_HOUR: '3',
    });
    const chunk = () =>
      request(app).post('/api/transcribe?call=1').set('Content-Type', 'audio/webm').send(audio);
    for (let i = 0; i < 3; i++) expect((await chunk()).status).toBe(200);
    expect((await chunk()).status).toBe(429);
    // Uploaded voice notes still have their own limit, untouched by the call.
    expect(
      (await request(app).post('/api/transcribe').set('Content-Type', 'audio/wav').send(audio))
        .status,
    ).toBe(200);
  });
});

describe('screenshots', () => {
  it('returns each bubble with its side and box', async () => {
    const res = await request(makeApp())
      .post('/api/read-screenshot')
      .set('Content-Type', 'image/png')
      .send(png);
    expect(res.status).toBe(200);
    const body = ReadScreenshotResponseSchema.parse(res.body);
    expect(body.messages[0]).toMatchObject({ side: 'left', box: [118, 36, 196, 640] });
  });

  it('uses the fallback reader (no boxes) when the first fails', async () => {
    const res = await request(
      makeApp(both(new MockMedia({ fail: true }), new MockMedia({ name: 'groq', boxes: false }))),
    )
      .post('/api/read-screenshot')
      .set('Content-Type', 'image/jpeg')
      .send(png);
    expect(res.body.provider).toBe('groq');
    expect(res.body.messages.every((m: object) => !('box' in m))).toBe(true);
  });

  it('refuses audio here and images over 6 MB', async () => {
    const app = makeApp();
    expect(
      (await request(app).post('/api/read-screenshot').set('Content-Type', 'audio/ogg').send(png))
        .status,
    ).toBe(415);
    expect(
      (
        await request(app)
          .post('/api/read-screenshot')
          .set('Content-Type', 'image/png')
          .send(Buffer.alloc(6 * 1024 * 1024 + 1))
      ).status,
    ).toBe(413);
  });

  it('never logs what was heard or read', async () => {
    const lines: string[] = [];
    const env = parseEnv({ NODE_ENV: 'test', SHARE_STORE: 'memory' });
    const logger = pino({ level: 'debug' }, { write: (line: string) => lines.push(line) });
    const app = createApp(env, logger, {
      llm: null,
      media: {
        speech: new MediaChain([new MockMedia()]),
        images: new MediaChain([new MockMedia({ fail: true })]),
      },
    });
    await request(app).post('/api/transcribe').set('Content-Type', 'audio/ogg').send(audio);
    await request(app).post('/api/read-screenshot').set('Content-Type', 'image/png').send(png);
    const log = lines.join('\n');
    expect(log).toContain('screenshot reading failed');
    expect(log).not.toMatch(/bakery|logo|OggS|cafe/i);
  });
});

describe('Groq media adapter', () => {
  it('splits a long Whisper segment into sentences with their own times', () => {
    const word = (word: string, start: number, end: number) => ({ word, start, end });
    expect(
      sentenceParts({
        segments: [
          {
            start: 0,
            end: 23.3,
            text: ' Hi, I run a bakery. Need a website. Call me',
            no_speech_prob: 0.02,
          },
          { start: 23.3, end: 30, text: ' Thank you.', no_speech_prob: 0.95 },
        ],
        words: [
          word('Hi,', 0.1, 0.9),
          word('I', 0.9, 1.1),
          word('run', 1.1, 1.3),
          word('a', 1.3, 1.4),
          word('bakery.', 1.4, 2.2),
          word('Need', 3, 3.3),
          word('a', 3.3, 3.4),
          word('website.', 3.4, 4.1),
          word('Call', 7, 7.2),
          word('me', 7.2, 7.4),
          word('Thank', 24, 24.5),
          word('you.', 24.5, 25),
        ],
      }),
    ).toEqual([
      { startMs: 100, endMs: 2200, text: 'Hi, I run a bakery.' },
      { startMs: 3000, endMs: 4100, text: 'Need a website.' },
      { startMs: 7000, endMs: 7400, text: 'Call me' },
    ]);
  });

  it('asks Whisper for segment times with a Hinglish hint, and drops silence', async () => {
    let sent: FormData | undefined;
    const groq = new GroqMedia({
      apiKey: 'test',
      baseUrl: 'https://groq.example/openai/v1/',
      transcribeModel: 'whisper-test',
      fetch: (async (url: string, init: RequestInit) => {
        expect(url).toBe('https://groq.example/openai/v1/audio/transcriptions');
        sent = init.body as FormData;
        return Response.json({
          language: 'hindi',
          duration: 9.5,
          segments: [
            { start: 0, end: 4.2, text: ' Website chahiye.', no_speech_prob: 0.01 },
            { start: 4.2, end: 9.5, text: ' Thank you.', no_speech_prob: 0.9 },
          ],
        });
      }) as typeof fetch,
    });
    const transcript = await groq.transcribe!({
      audio,
      mimeType: 'audio/ogg; codecs=opus',
      timeoutMs: 1000,
    });
    expect(transcript).toEqual({
      segments: [{ startMs: 0, endMs: 4200, text: 'Website chahiye.' }],
      durationMs: 9500,
      language: 'hindi',
      provider: 'groq',
    });
    expect(sent!.get('model')).toBe('whisper-test');
    expect(sent!.get('response_format')).toBe('verbose_json');
    expect(sent!.getAll('timestamp_granularities[]')).toEqual(['segment', 'word']);
    // No hint on the first pass (it makes Whisper echo it on audio that starts mid-sentence).
    expect(sent!.get('prompt')).toBeNull();
    expect(sent!.get('language')).toBeNull();
    expect((sent!.get('file') as File).name).toBe('voice.ogg');
    expect(groq.readImage).toBeUndefined();
  });

  it('asks again in Latin script when Whisper writes Hinglish in Devanagari, and refuses a translation', async () => {
    const whisper = (text: string) => ({
      duration: 5,
      segments: [{ start: 0, end: 5, text, no_speech_prob: 0.01 }],
    });
    const groqWith = (latin: string) => {
      const languages: (string | null)[] = [];
      const groq = new GroqMedia({
        apiKey: 'test',
        baseUrl: 'https://groq.example',
        transcribeModel: 'w',
        fetch: (async (_url: string, init: RequestInit) => {
          const language = (init.body as FormData).get('language') as string | null;
          languages.push(language);
          // The Latin-script retry carries the Hinglish hint.
          if (language === 'en') expect((init.body as FormData).get('prompt')).toMatch(/Hinglish/);
          return Response.json(
            whisper(language === 'en' ? latin : 'मुझे एक website चाहिए, दिवारी से पहले'),
          );
        }) as typeof fetch,
      });
      return { groq, languages };
    };
    const hinglish = groqWith('Mujhe ek website chahiye, Diwali se pehle ho jaye.');
    const result = await hinglish.groq.transcribe!({
      audio,
      mimeType: 'audio/ogg',
      timeoutMs: 1000,
    });
    expect(hinglish.languages).toEqual([null, 'en']);
    expect(result.segments[0]?.text).toBe('Mujhe ek website chahiye, Diwali se pehle ho jaye.');

    const translated = groqWith('I need a website before Diwali.');
    await expect(
      translated.groq.transcribe!({ audio, mimeType: 'audio/ogg', timeoutMs: 1000 }),
    ).rejects.toMatchObject({ kind: 'invalid_output' });
  });

  it('keeps the last words when their times run past the end of the recording', () => {
    expect(
      sentenceParts({
        duration: 21.5,
        segments: [{ start: 0, end: 21.5, text: ' toh best hoga.', no_speech_prob: 0.03 }],
        words: [
          { word: 'toh', start: 19.1, end: 19.4 },
          { word: 'best', start: 19.4, end: 28.4 },
          { word: 'hoga.', start: 28.4, end: 29.9 },
        ],
      }),
    ).toEqual([{ startMs: 19_100, endMs: 21_500, text: 'toh best hoga.' }]);
  });

  it('reads screenshots without boxes, and reports failures without echoing the body', async () => {
    const groq = new GroqMedia({
      apiKey: 'test',
      baseUrl: 'https://groq.example',
      visionModel: 'vision-test',
      fetch: (async () =>
        Response.json({
          choices: [
            {
              message: {
                content: '{"messages":[{"side":"left","text":"Need a logo","time":null}]}',
              },
            },
          ],
        })) as unknown as typeof fetch,
    });
    expect(await groq.readImage!({ image: png, mimeType: 'image/png', timeoutMs: 1000 })).toEqual({
      messages: [{ side: 'left', text: 'Need a logo' }],
      provider: 'groq',
    });

    const failing = new GroqMedia({
      apiKey: 'test',
      baseUrl: 'https://groq.example',
      transcribeModel: 'w',
      fetch: (async () =>
        new Response('{"error":{"message":"secret words heard"}}', {
          status: 429,
        })) as unknown as typeof fetch,
    });
    await expect(
      failing.transcribe!({ audio, mimeType: 'audio/ogg', timeoutMs: 1000 }),
    ).rejects.toMatchObject({ kind: 'rate_limited', message: 'Groq error 429' });
  });
});
