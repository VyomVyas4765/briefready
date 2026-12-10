/**
 * Builds speech and image reading from the environment. Voice notes: Groq's Whisper first (segment times),
 * Gemini if it fails. Screenshots: Gemini first (it places every bubble), Groq's vision model if it fails.
 */
import type { Env } from '../env';
import { GeminiMedia } from './gemini';
import { GroqMedia } from './groq';
import { MediaChain, type MediaAdapter } from './MediaAdapter';
import { MockMedia } from './mock';

export interface Media {
  speech: MediaChain;
  images: MediaChain;
}

export function createMediaFromEnv(env: Env): Media {
  if (env.LLM_PROVIDER === 'mock') {
    const mock = new MockMedia();
    return { speech: new MediaChain([mock]), images: new MediaChain([mock]) };
  }
  // The light reader model by default: it reads images and audio well, on its own quota (not extraction's).
  const geminiModel = env.LLM_MODEL_MEDIA ?? env.LLM_MODEL_READER;
  const gemini: MediaAdapter | undefined =
    env.GEMINI_API_KEY && geminiModel
      ? new GeminiMedia({ apiKey: env.GEMINI_API_KEY, model: geminiModel })
      : undefined;
  const groq: MediaAdapter | undefined =
    env.GROQ_API_KEY && (env.GROQ_MODEL_TRANSCRIBE || env.GROQ_MODEL_VISION)
      ? new GroqMedia({
          apiKey: env.GROQ_API_KEY,
          baseUrl: env.GROQ_BASE_URL,
          ...(env.GROQ_MODEL_TRANSCRIBE ? { transcribeModel: env.GROQ_MODEL_TRANSCRIBE } : {}),
          ...(env.GROQ_MODEL_VISION ? { visionModel: env.GROQ_MODEL_VISION } : {}),
        })
      : undefined;
  const list = (...providers: (MediaAdapter | undefined)[]) =>
    providers.filter((p): p is MediaAdapter => p !== undefined);
  return {
    speech: new MediaChain(list(groq, gemini)),
    images: new MediaChain(list(gemini, groq)),
  };
}
