import type { BriefDoc, BriefItem, BriefLocale, BriefSection } from '@briefready/shared';
import { docLabels } from '@briefready/shared';
import { Document, Font, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

/**
 * The client-ready PDF (docs/01 F20): an A4 brief in the app's type and colours. Built from the same composed
 * brief as the text exports, so it never says more than they do. Loaded only when Export PDF is first used.
 */

const INK = '#1d2130';
const MUTED = '#565b69';
const SUBTLE = '#8a8e99';
const ACCENT = '#2446c7';
const PAPER = '#f7f6f1';
const RULE = '#e3e1d9';
const TAG: Record<NonNullable<BriefItem['tag']>, { fg: string; bg: string }> = {
  Confirmed: { fg: '#1f7548', bg: '#e4f1e8' },
  Unclear: { fg: '#94570a', bg: '#f7ecda' },
  Missing: { fg: '#ae3443', bg: '#f8e3e5' },
  Assumption: { fg: '#575e6e', bg: '#ecedf1' },
  'To be confirmed': { fg: '#565b69', bg: '#ffffff' },
  Later: { fg: '#565b69', bg: '#efeee8' },
};

let registered = false;
/** The app's own fonts, as static TTFs (public/fonts/pdf). Devanagari fills in Hindi and the ₹ sign. */
export function registerFonts(base: string) {
  if (registered) return;
  registered = true;
  const url = (file: string) => `${base}/fonts/pdf/${file}`;
  Font.register({
    family: 'Hanken',
    fonts: [{ src: url('hanken-400.ttf') }, { src: url('hanken-600.ttf'), fontWeight: 600 }],
  });
  Font.register({ family: 'Newsreader', src: url('newsreader-400.ttf') });
  Font.register({ family: 'NotoSansDeva', src: url('noto-sans-devanagari-400.ttf') });
  Font.register({ family: 'NotoSerifDeva', src: url('noto-serif-devanagari-400.ttf') });
  // Words are never broken with hyphens: a brief quotes people exactly.
  Font.registerHyphenationCallback((word) => [word]);
}

const UI = ['Hanken', 'NotoSansDeva'];
const SERIF = ['Newsreader', 'NotoSerifDeva'];

const s = StyleSheet.create({
  page: {
    paddingTop: 48,
    paddingBottom: 64,
    paddingHorizontal: 52,
    fontFamily: UI,
    fontSize: 10.5,
    lineHeight: 1.5,
    color: INK,
  },
  brand: { fontSize: 9, color: ACCENT, fontWeight: 600, letterSpacing: 0.4, marginBottom: 18 },
  internal: {
    fontSize: 9.5,
    fontWeight: 600,
    color: '#94570a',
    backgroundColor: '#f7ecda',
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: 9,
    marginBottom: 14,
  },
  topic: { fontSize: 8, fontWeight: 600, color: MUTED, letterSpacing: 0.5, marginBottom: 1 },
  label: { fontWeight: 600 },
  send: { fontSize: 9.5, marginTop: 3 },
  title: { fontFamily: SERIF, fontSize: 26, lineHeight: 1.1, marginBottom: 8 },
  status: { fontSize: 10, color: MUTED, marginBottom: 3 },
  meta: { fontSize: 9.5, color: MUTED },
  rule: { borderBottomWidth: 1, borderBottomColor: RULE, marginTop: 16, marginBottom: 6 },
  section: { marginTop: 16 },
  heading: { fontFamily: SERIF, fontSize: 15, marginBottom: 7 },
  paragraph: { fontSize: 11, lineHeight: 1.55 },
  original: {
    fontFamily: SERIF,
    fontSize: 11,
    backgroundColor: PAPER,
    borderLeftWidth: 2,
    borderLeftColor: ACCENT,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  item: { marginBottom: 7 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start' },
  itemText: { flex: 1 },
  tag: {
    fontSize: 7.5,
    fontWeight: 600,
    paddingVertical: 1.5,
    paddingHorizontal: 5,
    borderRadius: 6,
    marginRight: 7,
    marginTop: 1.5,
  },
  quote: {
    fontFamily: SERIF,
    fontSize: 10.5,
    color: MUTED,
    marginTop: 3,
    marginLeft: 10,
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: RULE,
  },
  detail: { fontSize: 9.5, color: MUTED, marginTop: 2 },
  box: {
    width: 9,
    height: 9,
    borderWidth: 1,
    borderColor: SUBTLE,
    borderRadius: 2,
    marginRight: 8,
    marginTop: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxTick: { width: 5, height: 5, backgroundColor: ACCENT, borderRadius: 1 },
  number: { width: 16, color: SUBTLE },
  options: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, marginLeft: 16 },
  option: {
    fontSize: 8.5,
    color: MUTED,
    backgroundColor: PAPER,
    borderRadius: 7,
    paddingVertical: 2,
    paddingHorizontal: 6,
    marginRight: 4,
    marginBottom: 4,
  },
  footer: {
    position: 'absolute',
    bottom: 28,
    left: 52,
    right: 52,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 8,
    color: SUBTLE,
    borderTopWidth: 1,
    borderTopColor: RULE,
    paddingTop: 8,
  },
});

export function BriefPdf({ doc, contact }: { doc: BriefDoc; contact?: string }) {
  return (
    <Document title={doc.title} author={doc.preparedBy ?? 'BriefReady'} creator="BriefReady">
      <Page size="A4" style={s.page}>
        <Text style={s.brand}>BRIEFREADY</Text>
        {doc.audience === 'internal' && (
          <Text style={s.internal}>My notes · internal, not for the client</Text>
        )}
        <Text style={s.title}>{doc.title}</Text>
        <Text style={s.status}>{doc.statusLine}</Text>
        <Text style={s.meta}>
          {[doc.preparedBy, contact, doc.date].filter(Boolean).join('  ·  ')}
        </Text>
        <View style={s.rule} />
        {doc.sections.map((section) => (
          <Section key={section.id} section={section} locale={doc.locale} />
        ))}
        <View style={s.footer} fixed>
          <Text>{doc.locale === 'hi' ? 'BriefReady से तैयार' : 'Prepared with BriefReady'}</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              doc.locale === 'hi'
                ? `${pageNumber} / ${totalPages}`
                : `${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

/** Rows that read "Label: details" (sign-off, "Also to agree", "Usually part of this work"). */
const labelled = (section: BriefSection, item: BriefItem) =>
  section.id === 'signoff' ||
  (section.id === 'open' && !item.question) ||
  item.id === 'scope-usual';

function Section({ section, locale }: { section: BriefSection; locale: BriefLocale | undefined }) {
  if (!section.text && !section.items?.length) return null;
  const numbered = section.id === 'questions' || section.id === 'open';
  return (
    <View style={s.section}>
      {/* The heading stays with the start of its content (never alone at the foot of a page). */}
      <Text style={s.heading} minPresenceAhead={90}>
        {section.heading}
      </Text>
      {section.text &&
        (section.id === 'original' ? (
          // A short message stays in one piece; only a long chat may run on to the next page.
          <Text style={s.original} wrap={section.text.length > 1200}>
            {section.text}
          </Text>
        ) : (
          <Text style={s.paragraph}>{section.text}</Text>
        ))}
      {section.items?.map((item, index) => (
        <Item
          key={item.id}
          item={item}
          number={numbered && (item.question || section.id === 'questions') ? index + 1 : undefined}
          labelled={labelled(section, item)}
          locale={locale}
        />
      ))}
    </View>
  );
}

function Item({
  item,
  number,
  labelled,
  locale,
}: {
  item: BriefItem;
  number: number | undefined;
  labelled: boolean;
  locale: BriefLocale | undefined;
}) {
  const tag = item.tag ? TAG[item.tag] : null;
  const words = docLabels(locale);
  // Letter spacing pulls Devanagari's joined letters apart.
  const unspaced = locale === 'hi' ? { letterSpacing: 0 } : {};
  return (
    <View style={s.item} wrap={false}>
      <View style={s.itemRow}>
        {number !== undefined && <Text style={s.number}>{number}.</Text>}
        {item.checked !== undefined && (
          <View style={s.box}>{item.checked && <View style={s.boxTick} />}</View>
        )}
        {tag && (
          <Text
            style={[
              s.tag,
              {
                color: tag.fg,
                backgroundColor: tag.bg,
                ...(item.tag === 'To be confirmed' ? { borderWidth: 0.75, borderColor: RULE } : {}),
              },
            ]}
          >
            {words.tag(item.tag!)}
          </Text>
        )}
        {labelled ? (
          <Text style={s.itemText}>
            <Text style={s.label}>{item.text}: </Text>
            {item.detail}
          </Text>
        ) : item.question ? (
          <View style={s.itemText}>
            <Text style={[s.topic, unspaced]}>{item.text.toUpperCase()}</Text>
            <Text>{item.question}</Text>
          </View>
        ) : (
          <Text style={s.itemText}>{item.text}</Text>
        )}
      </View>
      {item.quote && <Text style={s.quote}>“{item.quote}”</Text>}
      {item.detail && !labelled && (
        <Text style={[s.detail, { marginLeft: number !== undefined ? 16 : 0 }]}>{item.detail}</Text>
      )}
      {item.options && item.options.length > 0 && (
        <View style={s.options}>
          {item.options.map((option) => (
            <Text key={option} style={s.option}>
              {option}
            </Text>
          ))}
        </View>
      )}
      {item.send && (
        <Text style={[s.send, { marginLeft: number !== undefined ? 16 : 0 }]}>
          <Text style={s.label}>{words.pleaseSend} </Text>
          {item.send}
        </Text>
      )}
    </View>
  );
}
