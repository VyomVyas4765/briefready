import { Download } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { Kbd } from '../components/ui/Kbd';

const REPO_URL = 'https://github.com/VyomVyas4765/briefready';
const UPDATED = '11 December 2026';
/** Built from extension/ with the site (frontend/plugins/extensionZip.ts). */
const EXTENSION_ZIP = '/downloads/briefready-extension.zip';

type Doc = {
  title: string;
  intro: ReactNode;
  /** A main action under the intro (the extension's download). */
  action?: ReactNode;
  sections: { heading: string; body: ReactNode }[];
};

/**
 * Privacy, Terms, About and the browser extension (docs/04 §5.9), in plain words. The privacy facts follow
 * docs/02 §9 exactly; if the data handling changes, this page changes with it.
 */
const DOCS: Record<'privacy' | 'terms' | 'about' | 'extension', Doc> = {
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
        heading: 'The browser extension',
        body: (
          <p>
            The extension for Chrome and Edge reads the text you select only when you choose “Check
            with BriefReady” (or press its shortcut), and hands it to its side panel, which is this
            site. It keeps the text only until the panel opens it, sends nothing itself, and has no
            access to your pages otherwise. From there the text is handled exactly like pasted text.{' '}
            <Link to="/extension">About the extension</Link>.
          </p>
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
  extension: {
    title: 'BriefReady for Chrome and Edge',
    intro: (
      <>
        Check a client's message where you read it: on WhatsApp Web, in Gmail or on any page. Select
        it, right-click, and choose “Check with BriefReady”.
      </>
    ),
    action: (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button asChild size="lg">
          <a href={EXTENSION_ZIP} download>
            <Download aria-hidden="true" className="size-[18px]" />
            Download the extension
          </a>
        </Button>
        <span className="text-sm text-text-muted">
          Version 1.0.0 · zip, about 17 KB · also on{' '}
          <a
            href={`${REPO_URL}/releases`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-accent hover:underline"
          >
            GitHub
          </a>
        </span>
      </div>
    ),
    sections: [
      {
        heading: 'Add it in a minute',
        body: (
          <>
            <p>It isn't in the Chrome Web Store yet, so you add it yourself:</p>
            <ol>
              <li>
                Download the zip and unzip it. You get a folder called{' '}
                <strong>briefready-extension</strong>.
              </li>
              <li>
                Type <code>chrome://extensions</code> in Chrome's address bar, or{' '}
                <code>edge://extensions</code> in Edge.
              </li>
              <li>
                Turn on <strong>Developer mode</strong> (top right in Chrome, on the left in Edge).
              </li>
              <li>
                Click <strong>Load unpacked</strong> and choose the briefready-extension folder.
              </li>
              <li>
                Pin BriefReady from the extensions menu (the puzzle piece) so its icon stays in the
                toolbar.
              </li>
            </ol>
          </>
        ),
      },
      {
        heading: 'Use it',
        body: (
          <ul>
            <li>
              <strong>Right-click:</strong> select a client's message, right-click and choose “Check
              with BriefReady”. The side panel opens with the text in the box, line breaks and all.
              Press Analyse request.
            </li>
            <li>
              <strong>Keyboard:</strong> select the text and press <Kbd>Alt</Kbd> + <Kbd>Shift</Kbd>{' '}
              + <Kbd>K</Kbd>. You can change the keys at <code>chrome://extensions/shortcuts</code>.
            </li>
            <li>
              <strong>Toolbar:</strong> click the BriefReady icon to open the panel on a new brief.
            </li>
            <li>
              Briefs you make in the panel are in My briefs on this site too, in the same browser.
              The arrow at the top of the panel opens the same screen in a full tab. Recording a
              voice note and live calls open in a tab, where the browser can ask for your
              microphone.
            </li>
          </ul>
        ),
      },
      {
        heading: 'What it can see',
        body: (
          <>
            <p>
              Only the text you select, and only when you choose “Check with BriefReady” or press
              its shortcut. It has no standing access to the pages you visit: the browser lets it
              read a page just after you choose, and it reads only the selection.
            </p>
            <p>
              The text goes straight into the side panel, which is this site. Nothing is sent
              anywhere until you press Analyse request, and then contact details are hidden first,
              as with pasted text (see the <Link to="/privacy">Privacy policy</Link>). The extension
              sends nothing itself and keeps the selection only until the panel opens it.
            </p>
          </>
        ),
      },
    ],
  },
};

export function LegalPage({ page }: { page: keyof typeof DOCS }) {
  const doc = DOCS[page];
  return (
    <article className="mx-auto grid w-full max-w-doc grid-cols-[minmax(0,1fr)] gap-8 px-(--margin) py-14 md:py-20">
      <PageTitle title={doc.title} />
      <header className="grid gap-3">
        <h1 className="font-display-tight text-3xl md:text-hero">{doc.title}</h1>
        <p className="text-lg text-text-muted">{doc.intro}</p>
        {doc.action && <div className="mt-3">{doc.action}</div>}
      </header>
      {doc.sections.map((section) => (
        <section
          key={section.heading}
          className="grid gap-3 text-lg leading-relaxed [&_a]:font-medium [&_a]:text-accent [&_a:hover]:underline [&_code]:rounded-xs [&_code]:bg-surface [&_code]:[overflow-wrap:anywhere] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-base [&_li]:pl-1 [&_ol]:grid [&_ol]:list-decimal [&_ol]:gap-2 [&_ol]:pl-6 [&_p+p]:mt-1 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-6"
        >
          <h2 className="font-display-tight text-2xl">{section.heading}</h2>
          {section.body}
        </section>
      ))}
    </article>
  );
}
