/**
 * The complete rules-only analysis: quick mode in the browser (no AI, works offline), and the base the server
 * builds on. Input → a full, valid Analysis.
 */
import { ENGINE } from '../config';
import { classifyProjectType } from '../classify/projectType';
import {
  decisionMaps as defaultMaps,
  lexicon as defaultLexicon,
  type DecisionMaps,
  type Lexicon,
} from '../data';
import { clientScopes, relevantSlots } from '../derive/context';
import { NOTICE_TEXT } from '../derive/notices';
import { applyAmbiguities, lexiconAmbiguityFor, selectGapPhrases } from '../gap/phrases';
import { compileLexicon, type CompiledLexicon } from '../lexicon/compiled';
import { mask } from '../privacy/mask';
import { blockedSpans, extractRulePoints } from '../rules/extractors';
import { instantScan } from '../scan/instantScan';
import { sentences } from '../text/clauses';
import { findAll, termsRegex } from '../text/terms';
import type {
  Analysis,
  AnalysisInput,
  Mode,
  ProjectTypeGuess,
  ProjectTypeId,
  Span,
} from '../types';
import { ENGINE_VERSION } from '../version';
import { deriveAll } from './deriveAll';

// Control characters other than tab and newline are stripped from input.
// eslint-disable-next-line no-control-regex -- matching control characters is the point of this regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Browser step 0 for typed or pasted text: clean, cap at the input limit, and mask contact details. */
export function prepareTextInput(raw: string, options: { lexicon?: Lexicon } = {}): AnalysisInput {
  const cleaned = raw.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '');
  const kept =
    cleaned.length > ENGINE.MAX_INPUT_CHARS ? cleaned.slice(0, ENGINE.MAX_INPUT_CHARS) : cleaned;
  const { masked, maskMap } = mask(kept, options.lexicon ? { lexicon: options.lexicon } : {});
  const input: AnalysisInput = { kind: 'text', masked, raw: kept, maskMap };
  if (kept.length < cleaned.length) {
    input.truncated = { originalChars: cleaned.length, keptChars: kept.length };
  }
  return input;
}

/**
 * Rules-mode "is this a project request?": no request words and no project words, plus one of: mostly
 * keyboard-mash, two or more sentences, or nothing left once greetings and filler words are removed.
 */
export function looksLikeRequest(
  text: string,
  scopes: readonly Span[],
  lex: CompiledLexicon,
  maps: DecisionMaps,
): boolean {
  const scoped = scopes.map((scope) => text.slice(scope.start, scope.end)).join('\n');
  if (findAll(lex.requestSignals, scoped).length) return true;
  if (findAll(projectWordsRegex(maps), scoped).length) return true;

  const tokens = (scoped.match(/[A-Za-z]{3,}/g) ?? []).map((token) => token.toLowerCase());
  const mash = tokens.filter(
    (token) =>
      lex.keyboardMash.has(token) || !/[aeiouy]/.test(token) || /[^aeiouy]{4,}/.test(token),
  );
  if (tokens.length && mash.length / tokens.length > 0.5) return false;
  const sentenceCount = scoped
    .split(/[.!?\n]+/)
    .filter((part) => /[\p{L}\p{N}]/u.test(part)).length;
  if (sentenceCount >= 2) return false;
  const leftover = scoped
    .replace(lex.greetings, ' ')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter((word) => !lex.stopwords.has(word));
  if (!leftover?.length) return false;
  return true;
}

const projectWordsCache = new WeakMap<DecisionMaps, RegExp>();

function projectWordsRegex(maps: DecisionMaps): RegExp {
  let regex = projectWordsCache.get(maps);
  if (!regex) {
    regex = termsRegex(
      maps.projectTypes.flatMap((type) => [...type.typeKeywords, ...type.signalKeywords]),
    );
    projectWordsCache.set(maps, regex);
  }
  return regex;
}

export interface RulesPipelineOptions {
  mode?: Mode;
  /** The project type the user chose (overrides detection). */
  typeHint?: ProjectTypeId;
  /** "Analyse anyway": treat the text as a project request even if it doesn't look like one. */
  forceRequest?: boolean;
  /** Add the "Quick mode" notice (true when this is the fallback for the AI). */
  quickModeNotice?: boolean;
  id?: string;
  now?: Date;
  lexicon?: Lexicon;
  maps?: DecisionMaps;
}

/** A random id. randomUUID is missing on plain-http pages (e.g. testing on a phone over the LAN). */
export function newId(): string {
  const uuid = typeof crypto !== 'undefined' ? crypto?.randomUUID?.() : undefined;
  return uuid ?? `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function rulesPipeline(input: AnalysisInput, options: RulesPipelineOptions = {}): Analysis {
  const started = performance.now();
  const lexicon = options.lexicon ?? defaultLexicon;
  const maps = options.maps ?? defaultMaps;
  const lex = compileLexicon(lexicon);

  // Safety net: the server may receive text over the limit; cut it and say so.
  let analysisInput = input;
  if (input.kind === 'text' && input.masked.length > ENGINE.MAX_INPUT_CHARS) {
    analysisInput = {
      ...input,
      masked: input.masked.slice(0, ENGINE.MAX_INPUT_CHARS),
      truncated: input.truncated ?? {
        originalChars: input.masked.length,
        keptChars: ENGINE.MAX_INPUT_CHARS,
      },
    };
    if (input.raw && input.raw.length > ENGINE.MAX_INPUT_CHARS)
      analysisInput.raw = input.raw.slice(0, ENGINE.MAX_INPUT_CHARS);
  }

  const text = analysisInput.masked;
  const scopes = clientScopes(analysisInput);
  const highlights = instantScan(text, lex);
  const injectionDetected = highlights.some((highlight) => highlight.kind === 'injection');
  const requestSentences = scopes
    .flatMap((scope) => sentences(text, scope))
    .filter(
      (sentence) =>
        findAll(lex.requestSignals, text.slice(sentence.start, sentence.end)).length > 0,
    );
  const detected = classifyProjectType(text, scopes, maps, (span) =>
    requestSentences.some((sentence) => sentence.start <= span.start && span.end <= sentence.end),
  );
  const projectTypes: ProjectTypeGuess[] = options.typeHint
    ? [{ id: options.typeHint, confidence: 1, source: 'user' }]
    : detected;
  const isProjectRequest = options.forceRequest ?? looksLikeRequest(text, scopes, lex, maps);

  const types = projectTypes.map((type) => type.id);
  const relevant = new Set(relevantSlots(types, maps).order);
  let points = isProjectRequest
    ? extractRulePoints({
        text,
        scopes,
        types,
        relevantSlots: relevant,
        lex,
        maps,
        ...(analysisInput.messages ? { messages: analysisInput.messages } : {}),
      })
    : [];

  if (isProjectRequest) {
    const phrases = selectGapPhrases({
      text,
      scopes,
      highlights,
      blocked: blockedSpans(text, scopes, lex),
      lex,
      maps,
    });
    points = applyAmbiguities({
      text,
      points,
      results: phrases.map((phrase) => ({ phrase, ambiguity: lexiconAmbiguityFor(phrase, lex) })),
      lex,
      maps,
      ...(analysisInput.messages ? { messages: analysisInput.messages } : {}),
    }).points;
  }

  const now = (options.now ?? new Date()).toISOString();
  const analysis = deriveAll(
    {
      id: options.id ?? newId(),
      createdAt: now,
      updatedAt: now,
      engineVersion: ENGINE_VERSION,
      engineMode: 'rules',
      mode: options.mode ?? 'freelancer',
      title: '',
      input: analysisInput,
      projectTypes,
      isProjectRequest,
      injectionDetected,
      highlights,
      points,
      notices: options.quickModeNotice
        ? [{ id: 'rules_mode', kind: 'rules_mode', message: NOTICE_TEXT.rules_mode }]
        : [],
    },
    { lexicon, maps },
  );
  analysis.timings = { rules: Math.round((performance.now() - started) * 10) / 10 };
  return analysis;
}
