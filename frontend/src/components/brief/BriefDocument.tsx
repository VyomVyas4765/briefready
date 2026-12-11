import type { BriefDoc, BriefItem, BriefLocale, BriefSection } from '@briefready/shared';
import { Check, Paperclip, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguageReady } from '../../i18n';
import { cx } from '../../lib/cx';
import { SectionHeading } from './BriefLayout';
import type { BadgeStatus } from './StatusBadge';
import { StatusBadge } from './StatusBadge';

const TAG_STATUS: Record<NonNullable<BriefItem['tag']>, BadgeStatus> = {
  Confirmed: 'confirmed',
  Unclear: 'unclear',
  Missing: 'missing',
  'To be confirmed': 'tbc',
  Assumption: 'assumption',
  Later: 'later',
};

/** An item that is only a label: no tag, quote, details, options, question or tick box. */
const plain = (item: BriefItem) =>
  !item.tag &&
  !item.quote &&
  !item.detail &&
  !item.options?.length &&
  !item.question &&
  !item.send &&
  item.checked === undefined;

/** Rows that read "Label: details" (sign-off, "Also to agree", "Usually part of this work"). */
const labelled = (section: BriefSection, item: BriefItem) =>
  section.id === 'signoff' ||
  (section.id === 'open' && !item.question) ||
  item.id === 'scope-usual';

/**
 * A composed brief as a document: shared links, and the Brief page's Client view (exactly what the client
 * receives). Internal versions say so at the top. `renderSection` can draw a section its own way (the
 * shared page makes "Before I can quote" answerable); returning undefined keeps the usual one.
 */
export function BriefDocument({
  doc,
  children,
  renderSection,
}: {
  doc: BriefDoc;
  children?: ReactNode;
  renderSection?: (section: BriefSection) => ReactNode | undefined;
}) {
  const { t } = useTranslation();
  const locale = useDocLocale(doc.locale);
  return (
    <>
      {doc.audience === 'internal' && (
        <p className="rounded-md bg-unclear-bg px-4 py-2 text-sm font-medium text-unclear">
          {t('brief.internalBanner')}
        </p>
      )}
      <DocHeader doc={doc} />
      {doc.sections.map((section) =>
        renderSection?.(section) !== undefined ? (
          <Fragment key={section.id}>{renderSection(section)}</Fragment>
        ) : section.id === 'nextStep' && children ? (
          <section key={section.id} className="grid gap-3" lang={locale}>
            <SectionHeading>{section.heading}</SectionHeading>
            {children}
          </section>
        ) : (
          <DocSection key={section.id} section={section} locale={locale} />
        ),
      )}
    </>
  );
}

/**
 * A Hindi client copy shows its own labels ("कृपया भेजें:") and `lang` in Hindi once those strings are here,
 * even when the app itself is in English.
 */
function useDocLocale(locale: BriefLocale | undefined): BriefLocale | undefined {
  const ready = useLanguageReady(locale);
  return ready ? locale : undefined;
}

/** The document's title block: title, status line, who prepared it and when. */
export function DocHeader({ doc }: { doc: BriefDoc }) {
  return (
    <header className="grid gap-3" lang={doc.locale}>
      <h1 className="font-display-tight text-2xl md:text-3xl">{doc.title}</h1>
      <p className="text-sm text-text-muted">{doc.statusLine}</p>
      <p className="text-sm text-text-muted">
        {[doc.preparedBy, doc.date].filter(Boolean).join(' · ')}
      </p>
    </header>
  );
}

export function DocSection({
  section,
  locale,
}: {
  section: BriefSection;
  /** The brief's language (for its labels and `lang`); the app's own language when absent. */
  locale?: BriefLocale | undefined;
}) {
  const numbered = section.id === 'questions' || section.id === 'open';
  if (!section.text && !section.items?.length) return null;
  return (
    <section className="grid gap-3 break-inside-avoid-page" lang={locale}>
      <SectionHeading>{section.heading}</SectionHeading>
      {section.text &&
        (section.id === 'original' ? (
          <blockquote className="rounded-md bg-surface px-4 py-3 font-display text-quote whitespace-pre-wrap">
            {section.text}
          </blockquote>
        ) : (
          <p className="text-lg leading-relaxed whitespace-pre-wrap">{section.text}</p>
        ))}
      {section.items && section.items.length > 0 && section.items.every(plain) ? (
        // Items that are only a label ("What to send") read best as a plain list, not a stack of cards.
        <ul className="grid list-disc gap-1 pl-5 marker:text-text-subtle">
          {section.items.map((item) => (
            <li key={item.id}>{item.text}</li>
          ))}
        </ul>
      ) : (
        section.items &&
        section.items.length > 0 && (
          <ul className="grid gap-2.5">
            {section.items.map((item, index) => (
              <DocItem
                key={item.id}
                item={item}
                number={
                  numbered && (item.question || section.id === 'questions') ? index + 1 : undefined
                }
                labelled={labelled(section, item)}
                locale={locale}
              />
            ))}
          </ul>
        )
      )}
    </section>
  );
}

function DocItem({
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
  const { t } = useTranslation(undefined, locale ? { lng: locale } : {});
  return (
    <li className="grid gap-1.5 rounded-md bg-surface/60 px-4 py-3">
      <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1">
        {number !== undefined && (
          <span className="min-w-5 font-medium text-text-subtle tabular-nums">{number}.</span>
        )}
        {item.checked !== undefined &&
          (item.checked ? (
            <Check aria-label={t('sharedPage.done')} className="mt-1 size-4 text-confirmed" />
          ) : (
            <Square aria-hidden="true" className="mt-1 size-4 text-text-subtle" />
          ))}
        {item.tag && <StatusBadge status={TAG_STATUS[item.tag]} size="sm" lng={locale} />}
        {labelled ? (
          <span className="min-w-0 flex-1">
            <span className="font-medium">{item.text}:</span> {item.detail}
          </span>
        ) : item.question ? (
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-meta font-semibold tracking-wide text-text-muted uppercase">
              {item.text}
            </span>
            <span className="font-medium">{item.question}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1">{item.text}</span>
        )}
      </div>
      <div className={cx('grid gap-1.5', number !== undefined && 'pl-7.5')}>
        {item.quote && <p className="font-display text-quote text-text-muted">“{item.quote}”</p>}
        {item.detail && !labelled && <p className="text-sm text-text-muted">{item.detail}</p>}
        {item.options && item.options.length > 0 && (
          <p className="flex flex-wrap gap-1.5">
            {item.options.map((option) => (
              <span key={option} className="rounded-full bg-surface px-2.5 py-0.5 text-sm">
                {option}
              </span>
            ))}
          </p>
        )}
        {item.send && (
          <p className="flex items-start gap-1.5 text-sm">
            <Paperclip aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-text-muted" />
            <span>
              <span className="font-medium">{t('brief.pleaseSend')}</span> {item.send}
            </span>
          </p>
        )}
      </div>
    </li>
  );
}
