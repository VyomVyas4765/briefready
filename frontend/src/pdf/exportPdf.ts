import type { Analysis } from '@briefready/shared';
import { composeBrief, composeClientBrief } from '@briefready/shared';
import type { DocumentProps } from '@react-pdf/renderer';
import { pdf } from '@react-pdf/renderer';
import type { ReactElement } from 'react';
import { createElement } from 'react';
import { composeProfile, useSettings } from '../state/settings';
import { BriefPdf, registerFonts } from './BriefPdf';

/** "briefready-website-brief-2026-12-09.pdf", dated in the user's own time zone. */
export function pdfFileName(analysis: Analysis, now = new Date()): string {
  const slug =
    analysis.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'brief';
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
  return `briefready-${slug}-${date}.pdf`;
}

type HandOver = 'shared' | 'downloaded' | 'cancelled';

export interface PdfExport {
  /** `ready`: the PDF is made but the share sheet needs a fresh tap (call `handOver` from one). */
  status: HandOver | 'ready';
  handOver: () => Promise<HandOver>;
}

function download(file: File): 'downloaded' {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

/** The share sheet on phones that can share files, a download everywhere else. */
async function handOver(file: File, title: string, freshTap: boolean): Promise<HandOver | 'ready'> {
  const phone = window.matchMedia('(max-width: 767px)').matches;
  if (phone && navigator.canShare?.({ files: [file] })) {
    // Browsers only open the share sheet shortly after a tap, and making the PDF can take longer than that
    // on a slow phone. Then the user is asked to tap once more rather than getting a refusal.
    if (!freshTap && navigator.userActivation && !navigator.userActivation.isActive) return 'ready';
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      // Closing the share sheet is a choice, not a failure: don't download behind the user's back.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  return download(file);
}

/**
 * Renders the brief as a PDF in the browser (nothing is uploaded) and hands it over: the client version by
 * default, or the full analysis ("My notes").
 */
export async function exportPdf(
  analysis: Analysis,
  audience: 'client' | 'internal' = 'client',
): Promise<PdfExport> {
  registerFonts(window.location.origin);
  const { profile, includeOriginal, clientLanguage } = useSettings.getState();
  const compose = audience === 'client' ? composeClientBrief : composeBrief;
  const doc = compose(analysis, {
    unmask: true,
    includeOriginal,
    profile: composeProfile(profile),
    locale: clientLanguage,
  });
  const contact = [profile.email.trim(), profile.phone.trim()].filter(Boolean).join(' · ');
  // BriefPdf renders a <Document>; the renderer's types only accept the Document element itself.
  const element = createElement(BriefPdf, { doc, ...(contact ? { contact } : {}) });
  const blob = await pdf(element as unknown as ReactElement<DocumentProps>).toBlob();
  const name = pdfFileName(analysis).replace(
    /\.pdf$/,
    audience === 'internal' ? '-my-notes.pdf' : '.pdf',
  );
  const file = new File([blob], name, { type: 'application/pdf' });
  const again = async () => (await handOver(file, doc.title, true)) as HandOver;
  return { status: await handOver(file, doc.title, false), handOver: again };
}
