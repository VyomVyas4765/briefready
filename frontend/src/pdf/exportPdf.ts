import type { Analysis } from '@briefready/shared';
import { composeBrief } from '@briefready/shared';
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

/**
 * Renders the brief as a PDF in the browser (nothing is uploaded) and hands it over: the share sheet on phones
 * that can share files, a download everywhere else.
 */
export async function exportPdf(analysis: Analysis): Promise<'shared' | 'downloaded'> {
  registerFonts(window.location.origin);
  const { profile, includeOriginal } = useSettings.getState();
  const doc = composeBrief(analysis, {
    unmask: true,
    includeOriginal,
    profile: composeProfile(profile),
  });
  const contact = [profile.email.trim(), profile.phone.trim()].filter(Boolean).join(' · ');
  // BriefPdf renders a <Document>; the renderer's types only accept the Document element itself.
  const element = createElement(BriefPdf, { doc, ...(contact ? { contact } : {}) });
  const blob = await pdf(element as unknown as ReactElement<DocumentProps>).toBlob();
  const name = pdfFileName(analysis);
  const file = new File([blob], name, { type: 'application/pdf' });

  const phone = window.matchMedia('(max-width: 767px)').matches;
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: doc.title });
      return 'shared';
    } catch {
      // Cancelled or refused: fall back to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
