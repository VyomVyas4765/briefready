import type { BriefDoc, BriefItem, BriefSection } from '@briefready/shared';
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
        <Text style={s.title}>{doc.title}</Text>
        <Text style={s.status}>{doc.statusLine}</Text>
        <Text style={s.meta}>
          {[doc.preparedBy, contact, doc.date].filter(Boolean).join('  ·  ')}
        </Text>
        <View style={s.rule} />
        {doc.sections.map((section) => (
          <Section key={section.id} section={section} />
        ))}
        <View style={s.footer} fixed>
          <Text>Prepared with BriefReady</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

function Section({ section }: { section: BriefSection }) {
  const numbered = section.id === 'questions';
  return (
    <View style={s.section}>
      {/* The heading stays with at least the start of its content. */}
      <Text style={s.heading} minPresenceAhead={40}>
        {section.heading}
      </Text>
      {section.text &&
        (section.id === 'original' ? (
          <Text style={s.original}>{section.text}</Text>
        ) : (
          <Text style={s.paragraph}>{section.text}</Text>
        ))}
      {section.items?.map((item, index) => (
        <Item key={item.id} item={item} number={numbered ? index + 1 : undefined} />
      ))}
    </View>
  );
}

function Item({ item, number }: { item: BriefItem; number?: number }) {
  const tag = item.tag ? TAG[item.tag] : null;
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
            {item.tag}
          </Text>
        )}
        <Text style={s.itemText}>{item.text}</Text>
      </View>
      {item.quote && <Text style={s.quote}>“{item.quote}”</Text>}
      {item.detail && (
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
    </View>
  );
}
