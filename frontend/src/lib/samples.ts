import type { Analysis } from '@briefready/shared';

/** One entry of public/samples/index.json (written by `npm run precompute`). */
export interface SampleInfo {
  id: string;
  title: string;
  chipLabel: string;
  featured: boolean;
  mode: 'freelancer' | 'client';
  kind: 'text' | 'chat' | 'voice';
  tags: string[];
  excerpt: string;
}

let index: Promise<SampleInfo[]> | null = null;

/** The sample list, fetched once (a failed fetch, e.g. offline, is tried again next time). */
export function loadSampleIndex(): Promise<SampleInfo[]> {
  index ??= fetch('/samples/index.json')
    .then((r) => {
      if (!r.ok) throw new Error(`samples index: ${r.status}`);
      return r.json() as Promise<{ samples: SampleInfo[] }>;
    })
    .then((data) => data.samples)
    .catch(() => {
      index = null;
      return [];
    });
  return index;
}

/** Sample analyses are stored under "sample-<id>" so they never collide with the user's own briefs. */
export const sampleAnalysisId = (sampleId: string) => `sample-${sampleId}`;

/**
 * Loads a precomputed sample (full engine, prepared ahead of time), validated like any stored brief.
 * Opens in well under 300ms and works offline once cached (docs/01 F21).
 */
export async function loadSample(sampleId: string): Promise<Analysis | null> {
  try {
    const response = await fetch(`/samples/${encodeURIComponent(sampleId)}.json`);
    if (!response.ok) return null;
    const { AnalysisSchema } = await import('@briefready/shared/schemas');
    const parsed = AnalysisSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
