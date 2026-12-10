import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';

const REPO_URL = 'https://github.com/VyomVyas4765/briefready';
const UPDATED = '9 December 2026';

type Doc = { title: string; intro: ReactNode; sections: { heading: string; body: ReactNode }[] };

/**
 * Privacy, Terms and About (docs/04 §5.9), in plain words. The privacy facts follow docs/02 §9 exactly; if
 * the data handling changes, this page changes with it.
 */
const DOCS: Record<'privacy' | 'terms' | 'about', Doc> = {
  privacy: {
    title: 'Privacy policy',
    intro: (
      <>
        BriefReady is built so that as little as possible leaves your device. There are no accounts,
        no analytics and no tracking cookies. Last updated {UPDATED}.
      </>
    ),
    sections: [
      {
        heading: 'What stays on your device',
        body: (
          <ul>
            <li>
              <strong>The request you paste or import, exactly as written,</strong> and the list of
              contact details that were hidden. These never leave your browser.
            </li>
            <li>
              <strong>Your briefs,</strong> saved in your browser's own storage (IndexedDB) on this
              device. They are not on our servers.
            </li>
            <li>
              <strong>Voice notes and screenshots you add,</strong> kept with their brief on this
              device so you can play or see them beside the text.
            </li>
            <li>
              <strong>Your profile and preferences,</strong> kept in your browser (localStorage).
              Your name only appears on briefs you export or share.
            </li>
          </ul>
        ),
      },
      {
        heading: 'What is sent for analysis',
        body: (
          <>
            <p>
              Before anything is sent, your browser replaces emails, phone numbers, UPI ids and
              names with placeholders like [PHONE_1]. Only that masked text goes to our server,
              which passes it to an AI service: the Google Gemini API, or Groq if Gemini is
              unavailable. If both are unavailable, the analysis runs on built-in rules and nothing
              goes to an AI service.
            </p>
            <p>
              Our server keeps the finished analysis in memory for up to 24 hours, so the same
              request isn't analysed twice. It is never written to disk, and the text is never
              logged.
            </p>
            <p>
              <strong>Voice notes and screenshots</strong> can't be masked before they're read, so
              BriefReady asks first, every time. Only after you agree, the file goes to our server
              and on to an AI service to be turned into text: a voice note to Groq (or Google Gemini
              if Groq is busy), screenshots to Google Gemini (or Groq). Our server doesn't store the
              file or log what it says. The text comes back to your browser, which masks contact
              details before the analysis, as with pasted text.
            </p>
            <p>
              <strong>Live calls</strong> start only after you confirm the other person knows and
              agrees. Every 10 seconds the newest audio goes to our server and on to the same
              transcription service as voice notes; nothing is stored there. The text is masked on
              your device, and the whole recording stays on your device.
            </p>
            <p>
              <strong>“Not useful”</strong> on a flag sends only the kind of flag (and, for a vague
              word, which word from BriefReady's own list). Nothing from the request goes with it.
              The counts are public on the Trust report.
            </p>
            <p>
              We use the AI services' free tiers. Under Google's terms for unpaid use, Google may
              use what is sent to improve its products, and people may review it; Groq processes it
              under its own terms. That is why contact details are masked first. Even so, please
              don't paste anything you wouldn't want a third party to see.
            </p>
          </>
        ),
      },
      {
        heading: 'Share links',
        body: (
          <p>
            Only if you create one. A share link stores the client version of the brief (contact
            details hidden unless you switch that off) in our database (MongoDB Atlas) so anyone
            with the link can read it. The original request is included only when “Include the
            original request in exports” is on (with the same hiding); the list of hidden details
            never is. Your client can answer the brief's questions on the link: their answers are
            stored with it (phone numbers and emails they type are hidden in their browser first)
            until your device reads them. Everything is deleted automatically after 7 days, or
            straight away when you revoke the link.
          </p>
        ),
      },
      {
        heading: 'Deleting your data',
        body: (
          <p>
            Settings → Privacy and data → <strong>Delete all my data</strong> removes every brief,
            setting and share link this device created. Clearing your browser's data for this site
            does the same on this device.
          </p>
        ),
      },
      {
        heading: 'Questions',
        body: (
          <p>
            Open an issue on{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
            .
          </p>
        ),
      },
    ],
  },
  terms: {
    title: 'Terms',
    intro: <>Short and plain. Last updated {UPDATED}.</>,
    sections: [
      {
        heading: 'What BriefReady is',
        body: (
          <p>
            A free tool, built for CodeAstra India 2026, that helps you understand a project
            request: what's confirmed, what's unclear, what's missing, and what to ask. It's
            provided as is, without warranties, and it may change or stop.
          </p>
        ),
      },
      {
        heading: 'Its output is a draft',
        body: (
          <p>
            Briefs, questions and scores are aids, not advice. Check them before you quote, sign or
            send anything. BriefReady shows where its points come from so you can.
          </p>
        ),
      },
      {
        heading: 'Using it fairly',
        body: (
          <ul>
            <li>Only paste messages you're allowed to share with a tool like this.</li>
            <li>Don't try to overload, scrape or misuse the service; requests are rate-limited.</li>
            <li>
              Anyone with a share link can read that brief, and answer its questions, until it
              expires or you revoke it.
            </li>
          </ul>
        ),
      },
      {
        heading: 'Privacy',
        body: (
          <p>
            How your data is handled is in the <Link to="/privacy">Privacy policy</Link>.
          </p>
        ),
      },
    ],
  },
  about: {
    title: 'About BriefReady',
    intro: <>Know what your client actually asked for.</>,
    sections: [
      {
        heading: 'Why it exists',
        body: (
          <p>
            Freelancers get requests like "Build a modern website quickly". BriefReady sorts a
            request into what the client actually said (each point shown with their exact words),
            what could be read more than one way, and the decisions nobody has made yet, then gives
            you the questions to ask. It shows the gaps and never fills them with guesses.
          </p>
        ),
      },
      {
        heading: 'How it stays honest',
        body: (
          <p>
            Every confirmed point carries a quote that code checks is really in the client's words.
            Four independent AI readers interpret each vague phrase; when they disagree, it's marked
            Unclear. If the AI is unavailable, built-in rules still produce a brief.
          </p>
        ),
      },
      {
        heading: 'Who made it',
        body: (
          <p>
            Team Oasis, for CodeAstra India 2026. The code is on{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
            .
          </p>
        ),
      },
      {
        heading: 'Contact',
        body: (
          <p>
            Questions, bugs or ideas: open an issue on{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
            .
          </p>
        ),
      },
    ],
  },
};

export function LegalPage({ page }: { page: keyof typeof DOCS }) {
  const doc = DOCS[page];
  return (
    <article className="mx-auto grid w-full max-w-doc gap-8 px-(--margin) py-14 md:py-20">
      <PageTitle title={doc.title} />
      <header className="grid gap-3">
        <h1 className="font-display-tight text-3xl md:text-hero">{doc.title}</h1>
        <p className="text-lg text-text-muted">{doc.intro}</p>
      </header>
      {doc.sections.map((section) => (
        <section
          key={section.heading}
          className="grid gap-3 text-lg leading-relaxed [&_a]:font-medium [&_a]:text-accent [&_a:hover]:underline [&_li]:pl-1 [&_p+p]:mt-1 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-6"
        >
          <h2 className="font-display-tight text-2xl">{section.heading}</h2>
          {section.body}
        </section>
      ))}
    </article>
  );
}
