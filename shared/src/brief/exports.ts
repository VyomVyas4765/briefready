/**
 * Text exports of a composed brief: plain text (the default copy), WhatsApp formatting and Markdown. Every
 * format keeps the questions and the "To be confirmed" tags.
 */
import type { BriefDoc, BriefItem, BriefSection } from '../types';
import { docLabels } from './clientLocale';

const WHATSAPP_LIMIT = 4_000;

function footer(doc: BriefDoc): string {
  return docLabels(doc.locale).footer(doc.preparedBy, doc.date);
}

/** Tags worth printing next to an item (the section heading already says Confirmed/Unclear/Missing). */
function tagOf(item: BriefItem, doc: BriefDoc): string | undefined {
  return item.tag === 'To be confirmed' || item.tag === 'Assumption' || item.tag === 'Later'
    ? docLabels(doc.locale).tag(item.tag)
    : undefined;
}

/** The full analysis says so at the top, so it's never mistaken for the version to send. */
const INTERNAL = 'My notes · internal, not for the client';

/** Rows that read "Label: details" (sign-off, "Also to agree", "Usually part of this work"). */
const labelled = (section: BriefSection, item: BriefItem) =>
  section.id === 'signoff' ||
  (section.id === 'open' && !item.question) ||
  item.id === 'scope-usual';

// ── Plain text ───────────────────────────────────────────────────────────────

function plainItem(doc: BriefDoc, section: BriefSection, item: BriefItem, index: number): string[] {
  const tag = tagOf(item, doc);
  const { options, pleaseSend } = docLabels(doc.locale);
  const lines: string[] = [];
  if (item.question) {
    lines.push(`${index + 1}. ${item.text}: ${item.question}`);
    if (item.options?.length) lines.push(`   ${options} ${item.options.join(' / ')}`);
    if (item.detail) lines.push(`   ${item.detail}`);
    if (item.send) lines.push(`   ${pleaseSend} ${item.send}`);
    return lines;
  } else if (labelled(section, item)) {
    lines.push(`- ${item.text}: ${item.detail ?? ''}`);
  } else if (section.id === 'checklist') {
    lines.push(`[${item.checked ? 'x' : ' '}] ${item.text}${tag ? ` [${tag}]` : ''}`);
  } else if (section.id === 'questions') {
    lines.push(`${index + 1}. ${item.text}`);
    if (item.options?.length) lines.push(`   ${options} ${item.options.join(' / ')}`);
  } else {
    lines.push(`- ${item.text}${tag ? ` [${tag}]` : ''}${item.detail ? ` (${item.detail})` : ''}`);
  }
  if (item.quote) lines.push(`  “${item.quote}”`);
  if (item.send) lines.push(`  ${pleaseSend} ${item.send}`);
  return lines;
}

export function toPlainText(doc: BriefDoc): string {
  const lines = [
    ...(doc.audience === 'internal' ? [INTERNAL.toUpperCase(), ''] : []),
    doc.title.toUpperCase(),
    doc.statusLine,
  ];
  if (doc.preparedBy) lines.push(docLabels(doc.locale).preparedBy(doc.preparedBy, doc.date));
  for (const section of doc.sections) {
    if (!section.text && !section.items?.length) continue;
    lines.push('', section.heading.toUpperCase());
    if (section.text) lines.push(section.id === 'original' ? `“${section.text}”` : section.text);
    section.items?.forEach((item, index) => lines.push(...plainItem(doc, section, item, index)));
  }
  lines.push('', footer(doc));
  return lines.join('\n');
}

// ── WhatsApp ─────────────────────────────────────────────────────────────────

function whatsAppSections(doc: BriefDoc, originalLimit?: number): string {
  const { pleaseSend, fullBriefAttached } = docLabels(doc.locale);
  const lines = [
    ...(doc.audience === 'internal' ? [`_${INTERNAL}_`, ''] : []),
    `*${doc.title}*`,
    `_${doc.statusLine}_`,
  ];
  for (const section of doc.sections) {
    if (!section.text && !section.items?.length) continue;
    lines.push('', `*${section.heading}*`);
    if (section.text) {
      let text = section.text;
      if (section.id === 'original') {
        if (originalLimit !== undefined && text.length > originalLimit) {
          text = `${text.slice(0, Math.max(0, originalLimit)).trimEnd()}… ${fullBriefAttached}`;
        }
        text = `_“${text}”_`;
      }
      lines.push(text);
    }
    section.items?.forEach((item, index) => {
      const tag = tagOf(item, doc);
      if (item.question) {
        lines.push(`${index + 1}. *${item.text}:* ${item.question}`);
        if (item.options?.length) lines.push(`   _${item.options.join(' / ')}_`);
        if (item.detail) lines.push(`   ${item.detail}`);
        if (item.send) lines.push(`   ${pleaseSend} ${item.send}`);
        return;
      } else if (labelled(section, item)) {
        lines.push(`• ${item.text}: ${item.detail ?? ''}`);
      } else if (section.id === 'questions') {
        lines.push(`${index + 1}. ${item.text}`);
        if (item.options?.length) lines.push(`   _${item.options.join(' / ')}_`);
      } else {
        lines.push(
          `• ${item.text}${tag ? ` [${tag}]` : ''}${item.detail ? ` (${item.detail})` : ''}`,
        );
      }
      if (item.quote) lines.push(`   _“${item.quote}”_`);
      if (item.send) lines.push(`   ${pleaseSend} ${item.send}`);
    });
  }
  lines.push('', footer(doc));
  return lines.join('\n');
}

/** WhatsApp formatting, kept under 4,000 characters by shortening the original request first. */
export function toWhatsApp(doc: BriefDoc): string {
  let text = whatsAppSections(doc);
  if (text.length <= WHATSAPP_LIMIT) return text;
  const original = doc.sections.find((section) => section.id === 'original')?.text ?? '';
  const excess = text.length - WHATSAPP_LIMIT;
  text = whatsAppSections(doc, Math.max(0, original.length - excess - 40));
  if (text.length <= WHATSAPP_LIMIT) return text;
  return `${text.slice(0, WHATSAPP_LIMIT - 1)}…`;
}

// ── Markdown ─────────────────────────────────────────────────────────────────

export function toMarkdown(doc: BriefDoc): string {
  const { options, pleaseSend } = docLabels(doc.locale);
  const lines = [
    ...(doc.audience === 'internal' ? [`> ${INTERNAL}`, ''] : []),
    `# ${doc.title}`,
    '',
    `**${doc.statusLine}**`,
  ];
  if (doc.preparedBy) lines.push('', docLabels(doc.locale).preparedBy(doc.preparedBy, doc.date));
  for (const section of doc.sections) {
    if (!section.text && !section.items?.length) continue;
    lines.push('', `## ${section.heading}`, '');
    if (section.text) {
      lines.push(
        section.id === 'original'
          ? section.text
              .split('\n')
              .map((line) => `> ${line}`)
              .join('\n')
          : section.text,
      );
    }
    section.items?.forEach((item, index) => {
      const tag = tagOf(item, doc);
      const tagText = tag ? ` **${tag}**` : '';
      if (item.question) {
        lines.push(`${index + 1}. **${item.text}:** ${item.question}`);
        if (item.options?.length) lines.push(`   - ${options} ${item.options.join(' / ')}`);
        if (item.detail) lines.push(`   - ${item.detail}`);
        if (item.send) lines.push(`   - ${pleaseSend} ${item.send}`);
        return;
      } else if (labelled(section, item)) {
        lines.push(`- **${item.text}:** ${item.detail ?? ''}`);
      } else if (section.id === 'checklist') {
        lines.push(`- [${item.checked ? 'x' : ' '}] ${item.text}${tagText}`);
      } else if (section.id === 'questions') {
        lines.push(`${index + 1}. ${item.text}`);
        if (item.options?.length) lines.push(`   - ${options} ${item.options.join(' / ')}`);
      } else {
        lines.push(`- ${item.text}${tagText}${item.detail ? ` (${item.detail})` : ''}`);
      }
      if (item.quote) lines.push(`  > “${item.quote}”`);
      if (item.send) lines.push(`  - ${pleaseSend} ${item.send}`);
    });
  }
  lines.push('', '---', '', `_${footer(doc)}_`, '');
  return lines.join('\n');
}
