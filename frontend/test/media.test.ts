import type { Analysis } from '@briefready/shared';
import { prepareVoiceInput, rulesPipeline } from '@briefready/shared';
import { describe, expect, it } from 'vitest';
import { mediaTypeOf, pickMedia } from '../src/lib/media';
import { withLocalInput } from '../src/state/briefStore';

const file = (name: string, type: string, size = 1000) =>
  Object.defineProperty(new File(['x'], name, { type }), 'size', { value: size });

describe('choosing media', () => {
  it('names files the browser can’t (WhatsApp’s .opus), and refuses the rest', () => {
    expect(mediaTypeOf(file('PTT-20261209-WA0003.opus', ''))).toBe('audio/ogg');
    expect(mediaTypeOf(file('note.m4a', 'audio/x-m4a'))).toBe('audio/x-m4a');
    expect(mediaTypeOf(file('rec.webm', 'video/webm'))).toBe('audio/webm');
    expect(mediaTypeOf(file('Screenshot.PNG', ''))).toBe('image/png');
    expect(mediaTypeOf(file('brief.pdf', 'application/pdf'))).toBeUndefined();
  });

  it('takes one voice note or up to 10 screenshots, within the size limits', () => {
    expect(pickMedia([file('a.opus', '')])).toMatchObject({ kind: 'audio' });
    expect(pickMedia([file('1.png', 'image/png'), file('2.jpg', 'image/jpeg')])).toMatchObject({
      kind: 'images',
      files: [{ type: 'image/png' }, { type: 'image/jpeg' }],
    });
    expect(pickMedia([file('a.opus', ''), file('1.png', 'image/png')])).toBe('mixed');
    expect(pickMedia([file('a.opus', ''), file('b.mp3', 'audio/mpeg')])).toBe('too_many');
    expect(pickMedia(Array.from({ length: 11 }, (_, i) => file(`${i}.png`, 'image/png')))).toBe(
      'too_many',
    );
    expect(pickMedia([file('big.png', 'image/png', 7 * 1024 * 1024)])).toBe('too_big');
    expect(pickMedia([file('notes.pdf', 'application/pdf')])).toBe('unsupported');
    expect(pickMedia([])).toBe('empty');
  });
});

describe('after the full analysis', () => {
  it('keeps what only this device knows: the moments in the voice note and the original text', () => {
    const local = prepareVoiceInput(
      [
        { startMs: 0, endMs: 4000, text: 'Need a website for my salon.' },
        { startMs: 4000, endMs: 9000, text: 'Call me on 98765 43210.' },
      ],
      9000,
    );
    // The server rebuilds messages from the transcript: no moments, no media, no original text.
    const fromServer: Analysis = rulesPipeline(
      {
        kind: 'chat',
        masked: local.masked,
        messages: local.messages!.map(({ id, role, text, span }) => ({
          id,
          sender: 'Client',
          role,
          text,
          ...(span ? { span } : {}),
        })),
      },
      { id: 'server' },
    );
    const merged = withLocalInput(fromServer, local);
    expect(merged.input.messages![1]).toMatchObject({ startMs: 4000, endMs: 9000, at: '0:04' });
    expect(merged.input.media).toEqual({ kind: 'audio', count: 1, durationMs: 9000 });
    expect(merged.input.raw).toContain('98765 43210');
  });
});
