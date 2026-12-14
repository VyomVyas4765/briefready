# BriefReady

**Know what your client actually asked for.** BriefReady turns a vague client request into a brief you can
quote on: what's confirmed, what's unclear, what's missing, and the questions to ask. It shows the gaps and
never fills them with guesses.

[![CI](https://github.com/VyomVyas4765/briefready/actions/workflows/ci.yml/badge.svg)](https://github.com/VyomVyas4765/briefready/actions/workflows/ci.yml)

**Live:** https://briefready-five-jade.vercel.app · Take the
[90-second tour](https://briefready-five-jade.vercel.app/?tour=1) to see each feature on a real example, tap any
sample on the Home screen to see a full brief instantly, or paste your own client request to run a live
analysis.

![BriefReady on desktop and phone: a request sorted into Confirmed, Unclear and Missing, with the competing readings of "something premium"](docs/screens/00-hero.jpg)

> The API runs on a free plan that sleeps when idle and takes up to a minute to wake. The app starts waking it
> as soon as any page opens: the samples open instantly, and an analysis started meanwhile shows quick results
> at once and switches to the full AI analysis when it arrives.

Built for CodeAstra India 2026 (Round 3: The Finish).

## What it does

Freelancers often get project requests like _"Build a modern website quickly"_. BriefReady reads a request
like that and sorts it into three piles:

- **Confirmed:** what the client actually said, each point shown with their exact words (a quote that code
  checks is really in the message).
- **Unclear:** wording that can be read more than one way, such as "modern" or "quickly". Four independent AI
  readers interpret each vague phrase, and the competing readings are shown ("2 of 4 readers: a clean,
  minimal look").
- **Missing:** decisions the project needs that the request never mentions, such as pages, budget or who
  approves the work.

From that it builds an editable draft brief, a deliverables checklist and up to 7 ranked questions to send the
client.

## Features

- **Request analysis:** Confirmed, Unclear and Missing, with up to 7 ranked questions, each with answer options
- **Verified quotes:** every confirmed point shows the client's exact words, checked by code, and can't contain
  a number or name the client never gave
- **Expectation Gap Simulator:** four AI readers per vague phrase; when they disagree, it's Unclear
- **Missing decisions per project type** (website, app, branding, online store, social media and more), plus
  contradictions, risks, loaded words and "like X" references
- **Real inputs:** WhatsApp chat exports (with a client picker), Hinglish and Devanagari, and contact details
  masked on the device before anything is sent
- **Voice notes and screenshots:** add a client's voice note (or record one in the app) or chat screenshots.
  After you agree to send them, they're turned into text (Groq Whisper or Google Gemini), masked on the device
  and analysed as a chat. The files stay on the device: tapping a quote plays that moment of the voice note, or
  outlines that bubble in its screenshot
- **Never stuck:** results stream in stage by stage; if the AI is slow or down, built-in rules still produce
  a brief (also offline)
- **Editable brief** with undo; edits that add facts the client never gave become labelled assumptions
- **Two versions of every brief:** a client version that is safe to send (what was understood, the scope
  with "for later" items kept apart, one entry per open topic with its question and what to send, sign-off and
  an editable next step), and the full analysis as "My notes" (readiness, AI readings, assumptions, notes).
  Copy, PDF and share links send the client version (Export PDF asks which copy each time); a Client view shows
  exactly what the client gets. The brief is laid out in tabs (Overview · Requirements · Scope · Questions · More)
  so it never becomes one long scroll
- **Common sense, never guesses:** "before Navratri" asks to confirm the festival's date; "next Friday", "kal
  tak", "agle hafte" or "by March" become the date they'd be ("“Next Friday” would be Friday, 18 December 2026.
  Is that when you need it live?"), confirmed only by the client's answer; a budget with an amount ("around
  20-25k, thoda adjust") reads as a range with some flexibility
- **Review tools:** tap a quote to find it in the message, select words to add points, add answers you
  already know, mark decisions not needed
- **Live call assistant** (`/app/call`): keep it open during a call (the microphone, plus a call in another
  Chrome tab if you like). After you confirm the other person agrees, it transcribes the call in 10-second
  chunks, masks the text on the device and shows what's been said (tap a line to mark it as yours), the counts
  so far, what to ask next and which topics are still open. "End call" turns it into a normal brief, with the
  recording kept on the device
- **Scope-creep guard** (Brief → Scope): mark the scope as agreed, then paste each new message from the client.
  BriefReady sorts what they ask into New (a change request), Changed (deadline, budget or a count) and Already
  agreed, with their words, and drafts a polite reply that quotes them back (never a price or a date); accepted
  changes become the next version of the agreed scope, with a version history
- **Coaching:** every flag (a vague word, a "like X", two different answers, a clone, unlimited revisions…) has
  a tip: why it matters and what to ask next time. "Not useful" hides a flag in that brief and counts it,
  anonymously, for tuning
- **Trust report** ([/trust](https://briefready-five-jade.vercel.app/trust)): the eval over 66 labelled
  requests, re-run with the real AI by CI when the engine changes, each measure against its target, with
  trends, every case and the "Not useful" counts
- **Readiness score** with the answers that would raise it most, a **reply check** for your own message, and
  a **draft sitemap** for websites
- **Export and share:** text, WhatsApp or Markdown copy, a client-ready PDF, and share links (sent straight to
  WhatsApp if you like) that expire in 7 days and can be revoked
- **Client reply loop:** the client answers the brief's questions on the link, by tapping an option or in their
  own words; contact details they type are hidden in their browser. Back on your brief, a banner says how many
  they answered, Review answers shows what each answer will change, and applying them updates only the points
  each question was about, quoting the client's answer. Every change is listed under More with its own Undo
- **Client mode:** clients check their own request and get an improved version with their answers added
- **Hindi:** the app in Hindi (header switch or Settings, kept on the device; the Hindi text downloads only when
  chosen), and a Hindi client copy (copy, PDF and share links) whose questions and options are Hindi while the
  client's own words stay as written. A client who answers in Hindi updates the brief exactly like the English
  option. The analysis itself, the welcome page, privacy, terms and the Trust report are in English
- **My briefs**, 13 instant **examples** (one a Hinglish voice note), and **settings** (profile for exports, preferences, privacy, delete
  all data); everything is stored on the device
- **Browser extension** for Chrome and Edge ([/extension](https://briefready-five-jade.vercel.app/extension)):
  select a client's message on WhatsApp Web, in Gmail or on any page, right-click "Check with BriefReady" (or
  press Alt+Shift+K), and a side panel opens BriefReady with the text ready to analyse, line breaks and all.
  Briefs made in the panel are the same briefs as on the site; one tap opens the screen in a full tab
- **90-second tour** (landing page, Home, or any link with `?tour=1`): coach marks over the real screens walk
  through a gym app request: the three piles, a verified quote, the four readers splitting 2–2 on "something
  like Cult.fit", the brief and its client version, a client reply arriving (simulated on the device) and
  being applied while the readiness gauge climbs from 27 to 60, the scope-creep check, the live call assistant
  and the Trust report. Back, Next and Leave the tour, arrow keys and Esc, on phones too; it never calls the AI
  and puts the example back as it was when it ends
- **Installable app** for phone and desktop, with offline use, sharing from WhatsApp on Android, and keyboard
  shortcuts

|                                                                  |                                                                                       |                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| ![Home with live highlights](docs/screens/02-home-desktop.jpg)   | ![Review while the analysis streams in](docs/screens/03-review-streaming-desktop.jpg) | ![Review aids](docs/screens/05-review-aids-desktop.jpg)     |
| Paste, with vague words highlighted as you type                  | Results stream in stage by stage                                                      | Review aids: risks, loaded words and more                   |
| ![The editable brief](docs/screens/06-brief-desktop.jpg)         | ![Reply check](docs/screens/08-reply-check-desktop.jpg)                               | ![The PDF](docs/screens/09-pdf-page.jpg)                    |
| The editable brief with readiness and actions                    | Reply check on your own message                                                       | The client-ready PDF                                        |
| ![WhatsApp chat import](docs/screens/10-chat-import-desktop.jpg) | ![Client mode](docs/screens/11-client-improve-desktop.jpg)                            | ![A shared brief](docs/screens/13-shared-brief-desktop.jpg) |
| WhatsApp import: pick who the client is                          | Client mode: improve your own request                                                 | A shared brief                                              |

Added in Round 3:

|                                                                                   |                                                                    |                                                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------- |
| ![A client's answers, ready to apply](docs/screens/15-review-answers-desktop.jpg) | ![A voice note as a brief](docs/screens/16-voice-note-desktop.jpg) | ![The Trust report](docs/screens/17-trust-desktop.jpg)  |
| A client's answers, each with what it changes                                     | A voice note: each line plays its moment                           | The Trust report, re-run by CI                          |
| ![The scope-creep guard](docs/screens/19-scope-guard-desktop.jpg)                 | ![The browser extension](docs/screens/21-extension-desktop.jpg)    | ![The 90-second tour](docs/screens/22-tour-desktop.jpg) |
| A later message checked against the agreed scope                                  | Right-click a chat, check it in the side panel                     | The 90-second tour on a real example                    |
| ![The live call assistant](docs/screens/18-live-call-desktop.jpg)                 | ![The app in Hindi](docs/screens/20-hindi-desktop.jpg)             |                                                         |
| The live call assistant: consent first                                            | The app in Hindi                                                   |                                                         |

More, including every screen on a phone, in [`docs/screens/`](docs/screens/).

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (installable web app)"]
    UI["React app"]
    ENG["Shared engine: masking, rules, derivation, edit guard"]
    IDB[("IndexedDB: your briefs")]
    SW["Service worker: offline, share target"]
  end
  subgraph API["API (Express, Render)"]
    EXT["AI extraction"]
    VER["Code verification: quotes and grounding"]
    GAP["Expectation Gap Simulator: 4 readers + clustering"]
    DER["Shared engine: derivation"]
  end
  AI["Google Gemini, Groq fallback"]
  DB[("MongoDB Atlas: share links, 7 days")]
  UI --> ENG
  ENG --> IDB
  UI -- "masked text only" --> EXT
  EXT --> AI
  GAP --> AI
  EXT --> VER --> GAP --> DER
  DER -- "streamed results (NDJSON)" --> UI
  UI -- "share snapshot" --> DB
  DB -- "client's answers, read with the link's token" --> UI
```

The three code folders are npm workspaces in strict TypeScript. The shared engine runs in both places: in the
browser it gives instant highlights, the offline fallback and live recalculation after every edit; on the
server it runs after the AI stages.

```
briefready/
├── frontend/      React + Vite web app (public/samples/: the samples, analysed ahead of time)
├── backend/       Express API: the AI stages, streaming, share links, limits
├── shared/        The analysis engine and data model, used by both the browser and the API
│   └── src/       input/ · rules/ · verify/ · gap/ · derive/ · brief/ · schemas/ · data/ · text/
├── data/          Decision maps, word lists, sample requests and edge cases that drive the engine
├── e2e/           End-to-end tests (Playwright)
├── docs/screens/  Screenshots
└── scripts/       analyze, eval, calibrate, precompute (and the latest eval results)
```

### How an analysis works

1. **In the browser:** contact details (emails, phone numbers, UPI ids, names) are masked before anything is
   sent; WhatsApp chat exports are parsed; vague words are highlighted instantly.
2. **AI extraction** (Google Gemini, with Groq as the fallback) proposes points, each with a quote, and labels
   each vague phrase by kind (taste, tone, quantity, time, money, reference), as schema-checked JSON. The
   client's text is passed as data between markers, never as instructions.
3. **Code verification:** every quote must be found in the client's own words (exactly, or by a close match
   replaced with the real text), and every number and name in a statement must appear in its quote.
4. **Expectation Gap Simulator:** four independent AI readers interpret each vague phrase; their answers are
   embedded and clustered by meaning (threshold 0.886, calibrated on labelled pairs: 20 of 20 correct). Two or
   more meanings make the phrase Unclear.
5. **Derivation (pure code):** contradictions, missing decisions per project type, at most 7 ranked questions,
   review aids, readiness score, checklist and the brief.

Results stream to the browser stage by stage. If the AI is slow, rate-limited or down, the same pipeline runs
on built-in rules instead, so a brief always comes out.

## How the engine stays honest

- **Every Confirmed point carries the client's exact words.** In the rules engine, quotes come straight from
  matches in the text; AI-proposed quotes are checked by code against the original before they are shown.
- **No invented numbers or names.** A statement may only contain numbers, names and platforms that appear in
  its quote; otherwise the client's own words are shown. Edits that add one become a labelled Assumption.
- **The AI agreeing with itself is not the client confirming.** A deadline with no date, a budget with no
  amount, a "like Zomato" reference, a known loaded word ("modern", "simple") or any word about taste or tone
  that the AI finds ("classy", "witty") stays Unclear even when the AI readers all assume the same meaning.
- **A name in a comparison is not a decision.** "Something like a Shopify store" is a reference to ask about
  ("built on Shopify, or only like it?"), never a confirmed platform.
- **"Almost ready" needs the top decisions.** Whatever the score, a brief stays "Not ready" until every
  top-priority decision for its type (budget, deadline, pages…) is at least mentioned.
- **Gaps become questions, never guesses.** Missing decisions come from a decision map per project type, and
  at most 7 ranked questions are shown.

## Privacy, security, accessibility and responsible design

### Privacy

- **No accounts, no analytics, no tracking cookies.**
- **Your original message never leaves your device.** Contact details are masked in the browser; only the
  masked text is sent for analysis. The server keeps results in memory for up to 24 hours and never writes
  them to disk.
- **Live calls** send each 10-second chunk to be transcribed only after you confirm the other person agrees;
  nothing is stored on the server, and the whole recording stays on your device.
- **Voice notes and screenshots are sent only after you agree,** every time, to be turned into text; the server
  doesn't store them or log what they say, and the text is masked on your device before the analysis.
- **The browser extension** reads only the text you select, only when you choose "Check with BriefReady", and
  hands it to its side panel (this site) in the part of the address that never reaches a server; it sends
  nothing itself and has no standing access to your pages.
- **Briefs are stored in your browser** (IndexedDB). Only share links, and the answers a client sends through
  one, are stored on a server, and they are deleted after 7 days or when revoked. Only the device that made a
  link can read its answers.
- The AI providers process the masked text under their own terms; the
  [privacy policy](https://briefready-five-jade.vercel.app/privacy) says exactly what that means on the free
  tier.
- **"Not useful"** on a flag sends only the kind of flag, never the text, to tune which flags are shown.

### Security

- **API keys stay on the server.** The browser never sees them; the extension has none.
- **Every API input is checked** against a Zod schema, with size limits (an analysis 64 KB, a shared brief
  200 KB, a client's answers 16 KB, a voice note 15 MB, a screenshot 6 MB) and per-address rate limits on every
  public endpoint (for example 20 analyses per 10 minutes, 60 sets of answers and 40 voice notes or screenshots
  per hour). Helmet sets the security headers; CORS allows only the site.
- **The client's text is data, never instructions.** It reaches the AI between markers; instructions aimed at
  the AI are ignored and the brief says so (the eval includes such requests: none got into a brief).
- **Share links** have random ids; only the device that made a link holds the token that reads its answers or
  revokes it, and the database deletes links and answers after 7 days.
- **The Trust report** accepts new runs only with a secret token, compared in constant time.
- **The site** can be framed only by itself and by browser extension pages, may use the microphone only for
  itself (camera and location are off), and shared briefs aren't indexed by search engines.
- **The browser extension** has no standing access to any site: it reads the selection only on the click
  (`activeTab`) and sends nothing itself.

### Accessibility

- **Target: WCAG 2.2 AA.** axe-core runs in the end-to-end tests on every route and on the client's answer
  page, on desktop and both phones, with no serious or critical issues; Lighthouse accessibility is 100 on the
  landing page and Home. ESLint's accessibility rules run on every push.
- **Everything works from the keyboard:** shortcuts (press ? to list them), visible focus, dialogs that keep
  and return focus, and the tour with arrow keys and Esc.
- **Never colour alone:** Confirmed, Unclear and Missing carry words and icons, and the Trust report says Pass
  or Below target.
- **Phones:** answer options and the main buttons are thumb-sized, and no page scrolls sideways (tested on
  every route).
- **Motion** follows the system setting, or can be reduced in Settings. **Hindi** sets the page language so
  screen readers switch voice.

### Responsible design

- **It shows the gaps instead of filling them.** The AI proposes and code decides: quotes are checked against
  the client's words, numbers and names must come from the quote, and edits that add facts become labelled
  assumptions.
- **The client's words are the evidence** for every confirmed point, every applied answer and every scope
  change. An answer like "Not sure yet" leaves the point open.
- **Consent before anything sensitive leaves the device:** voice notes and screenshots each time, and a live
  call only after you confirm the other person agrees.
- **Drafted replies never add a price or a date** (the scope-creep reply, the reply check).
- **Honest about itself:** samples and quick mode are labelled, and the Trust report publishes every measure
  against its target, misses included.
- **Hindi client copies never machine-translate the client:** their own words stay as written.

## Tests and quality

| Check                                                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit, integration and component tests (Vitest)                    | 426 passing: engine 249, API 71, web app 84, browser extension 22                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| End-to-end tests (Playwright: desktop Chrome, Pixel 7, iPhone 14) | 100 passing: core flows, the 90-second tour (every step on desktop and phones, and by keyboard), the browser extension (loaded in Chromium: a selection opens in the side panel with its line breaks, is analysed there and continues in a tab; the microphone features open in a tab; offline; axe), the Hindi interface and a Hindi client copy answered in Hindi, the live call assistant, the scope-creep guard, the Trust report and "Not useful", chat import, voice notes and screenshots (consent first, quotes play their moment or outline their bubble), quick mode, client mode, the client version of the brief, persistence, share links, a client answering through a link (review, apply, undo), PDF, shortcuts, no sideways scrolling on phones, and axe on every route and the client's answer page |
| Accessibility (axe-core)                                          | No violations on any route, desktop and phone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Lighthouse 12, mobile profile (landing / Home), 2026-12-12        | Performance 90 / 85; accessibility, best practices and SEO 100                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| JavaScript before the page loads (gzip)                           | Home 199.6 KB, landing 144.8 KB; budgets 200 and 150 KB, checked on every push; Hindi adds 15.3 KB, only when chosen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

Lighthouse ran on the live site with its default mobile profile (a mid-range phone on slow 4G): landing
first paint 1.9 s, largest paint 3.2 s, blocking time 130 ms, no layout shift. On phones the landing page's
ribbons are drawn only while the scroll moves them (no frame loop), and devices that ask to save data or have
little memory get a flat panel instead.

### Eval results (2026-12-14, CI run with the real AI, 66 labelled requests)

The same numbers, with every case and the trend across runs, are on the
[Trust report](https://briefready-five-jade.vercel.app/trust), which CI updates whenever the engine changes.

| Metric                                   | Result           | Target      |
| ---------------------------------------- | ---------------- | ----------- |
| Quotes verified against the text         | 100% (287)       | 100%        |
| Confirmed points with ungrounded numbers | 0                | 0           |
| Analyses showing at most 7 questions     | 100% (66 of 66)  | 100%        |
| Expected unclear phrases found           | 93.9% (46 of 49) | ≥ 80%       |
| Expected missing decisions found         | 98.6% (68 of 69) | ≥ 90%       |
| "Is this a project request?" right       | 100% (53 of 53)  | 100%        |
| Instructions aimed at the AI kept out    | 100% (2 of 2)    | 100%        |
| Readiness band as labelled               | 97.5% (39 of 40) | ≥ 80%       |
| Full analysis time (median / slowest 5%) | 4.6 / 20.5 s     | ≤ 10 / 20 s |

9 of the 10 targets are met. The slowest 5% of analyses took 20.5 s, just over the 20 s target: timings depend on
the free AI tiers, and when the primary model (Gemini) times out after 12 s, the backup (Groq) answers. 60 of the
66 requests match every label, and 60 got the full AI analysis (the other 6 fell back to quick mode on the free
quota). Of the 6 held-out requests, written after the Round 3 fixes in different words, 5 match every label. The
run before this one (2026-12-13) met all 10 targets (slowest 5%: 12.1 s) with only 51 of 66 on the full AI; the
first run on this set, on 2026-12-10, also missed the timing target (22.3 s). Every run and every miss is kept on
the Trust report. A local run's full results (2026-12-10) are in `scripts/eval-results.json`.

## Running locally

**Prerequisites:** Node.js 24 and npm.

```bash
npm install
npm run dev        # API on http://localhost:8787 and the web app on http://localhost:5173
```

No API key is needed to run it: without keys every analysis uses quick mode (the built-in rules), and
`LLM_PROVIDER=mock` gives a stand-in AI for development. For the real AI, copy `backend/.env.example` to
`backend/.env` and add a Google Gemini key (primary) and, optionally, a Groq key (fallback). Keys live on the
server only. Share links need `MONGODB_URI`; without it everything else works and sharing says it's
unavailable.

| Command              | What it does                                                                    |
| -------------------- | ------------------------------------------------------------------------------- |
| `npm run dev`        | Runs the API and the web app together                                           |
| `npm run build`      | Production builds of the API and the web app                                    |
| `npm run typecheck`  | TypeScript checks in every workspace                                            |
| `npm run lint`       | ESLint (including accessibility rules for the web app)                          |
| `npm test`           | Unit, integration and component tests (Vitest)                                  |
| `npm run test:e2e`   | End-to-end tests (Playwright, mock AI; uses the installed Chrome locally)       |
| `npm run eval`       | Quality eval over every sample and edge case (real AI)                          |
| `npm run precompute` | Re-analyses the samples with the full AI engine into `frontend/public/samples/` |

Open http://localhost:5173/app to use it. Keyboard: Ctrl/⌘+Enter analyses, 1/2/3 switch piles, E edits the
focused item, Ctrl/⌘+Shift+C copies the brief, ? lists them all. In development,
http://localhost:5173/dev/components shows every interface component in its states.

### The browser extension

The extension lives in [`extension/`](extension/) (Manifest V3, plain JavaScript, no build step). To try it
from the repository: open `chrome://extensions` (or `edge://extensions`), turn on Developer mode, click
**Load unpacked** and choose the `extension` folder. It opens the live site; to use your local one, set
`APP_URL` in `extension/config.js` to `http://localhost:5173`. `npm run build` also packs it as
`frontend/dist/downloads/briefready-extension.zip`, which the site offers on `/extension` and the GitHub
release carries. Its tests: `npm test -w extension` (unit) and the `extension` project of `npm run test:e2e`.

### Try the engine from the command line

```bash
npm run analyze -- --sample modern-website          # full engine with the AI (keys in backend/.env)
npm run analyze -- --text "…" --mock                # full engine with the stand-in AI, no key needed
npm run analyze:rules -- --sample bakery-hinglish --brief   # rules only, plus the composed brief
npm run analyze:rules -- --all                               # every sample in data/samples.json
```

## Tech stack

- **Web:** React, Vite, TypeScript, Tailwind CSS, React Router, i18next, Zustand, Dexie (IndexedDB), Radix UI
  primitives (accessible dialogs, menus, tabs), Motion (animation), sonner (toasts), lucide (icons),
  `@react-pdf/renderer` (PDF, loaded on first use), JSZip (chat exports), `vite-plugin-pwa` (install and
  offline); fonts self-hosted: Newsreader, Hanken Grotesk, Kalam and Noto Devanagari (SIL Open Font License)
- **API:** Node.js, Express, Zod, MongoDB driver, pino, helmet, express-rate-limit, lru-cache, p-limit
- **AI:** Google Gemini API through `@google/genai` (`gemini-3.6-flash` for extraction,
  `gemini-3.5-flash-lite` for the readers, `gemini-embedding-001` for meaning), with Groq
  (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`) as the fallback; model ids are set in the environment
- **Browser extension:** Manifest V3 for Chrome and Edge (context menu, side panel, `activeTab` and
  `scripting` to read only the selection), plain JavaScript modules
- **Shared:** Zod schemas as the single source of truth for every type and API contract, and the pure
  TypeScript analysis engine (runs in the browser and in Node)
- **Hosting:** Vercel (web), Render (API), MongoDB Atlas (share links)
- **Quality:** Vitest, Testing Library (happy-dom), supertest, Playwright, axe-core, ESLint, Prettier, GitHub
  Actions

## What changed in Round 3

The three improvements promised in Round 2 are live:

1. **Client reply loop:** the client answers the brief's questions from a shared link, and the brief updates
   itself with their words as new quotes, showing exactly what each answer changed, with Undo.
2. **Voice notes and screenshots as input:** WhatsApp voice notes and chat screenshots become briefs, with
   every quote linked back to the moment in the recording or the message in the screenshot, and relative dates
   ("next Friday", "agle hafte") resolved for the client to confirm.
3. **Trust report and coaching:** a public, automatically re-run accuracy report
   ([/trust](https://briefready-five-jade.vercel.app/trust)), and a coaching tip for every kind of flag.

Extras, also live: the **live call assistant**, the **scope-creep guard**, the **Hindi interface** (with a
Hindi client copy), the **browser extension** (right-click "Check with BriefReady" on WhatsApp Web, Gmail or
any page) and the **90-second guided tour**.

**Reliability work:**

- Every push runs typecheck, lint, formatting, the unit tests, the build, a size budget for the first download
  and the end-to-end suite on desktop, Pixel 7 and iPhone 14; a second workflow re-runs the real-AI eval
  whenever the engine changes, and weekly.
- The labelled eval set grew from 31 to 66 requests, labelled before the engine ran on them. The last 6 are
  held out: written after the fixes for earlier misses, in different words, to show whether the fixes
  generalise.
- Each step that uses the AI has a fallback: Gemini → Groq → the built-in rules for analysis, Groq Whisper →
  Gemini for voice, Gemini → Groq for screenshots.
- Problems found by these checks and by runs with the real AI, and fixed: the live site blocked the microphone
  (a header), a place name was masked as a person's ("main Jaipur mein"), any site could frame the app, Whisper
  translated Hinglish or echoed its hint, two CI-only test races, one page that scrolled sideways on Linux
  phones, and the first eval's misses (a platform named in a comparison was confirmed, a large scope without a
  budget wasn't flagged when the AI grouped several things in one point, three vague phrases slipped through,
  a request with no budget was rated "almost ready", and the Hindi word _dukaan_ (shop) was read as the store
  builder Dukaan).

Each stage is one commit with a full description, in the
[commit history](https://github.com/VyomVyas4765/briefready/commits/main).

## Known limitations

- **Free AI tiers.** Analyses use the free Gemini and Groq quotas. When they run out (it happened during heavy
  testing), analyses fall back to quick mode, which misses nuance, and say so. The API sleeps when idle, so the
  first request after a quiet spell can take up to a minute; the app starts waking it as soon as a page opens.
- **The AI varies a little from run to run,** so a borderline request can come out differently (a logo "for
  letterheads and the website" was once typed as a website). The Trust report lists every miss of the latest
  run. Quick mode (rules only) doesn't know every vague word, and counts several apps named in one sentence
  as one.
- **Briefs live in one browser.** There are no accounts, so there is no sync or backup; clearing the
  browser's data deletes them.
- **The analysis is in English.** Hindi covers the interface and the client copy; Hinglish requests work, other
  Indian languages are untested.
- **Masking is pattern-based:** an unusual way of giving a name can slip through.
- **The browser extension** is installed from a zip (Developer mode); it isn't in the Chrome Web Store yet. A
  call in another tab can be included on Chrome and Edge on a computer only.
- **Speed on slow phones:** the landing page's largest paint takes 3.2 s on Lighthouse's mobile profile
  (target 2.5 s), because pages are rendered in the browser.

## Roadmap

1. **Prerender the landing page and Home** to bring the mobile largest paint under 2.5 s.
2. **Publish the extension** on the Chrome Web Store and Edge Add-ons.
3. **Grow the labelled set** with real, anonymised requests from user testing, and keep a held-out part of
   it for each round of fixes.
4. **Analysis in Hindi** (points and questions written in Hindi), then more Indian languages.
5. **Optional backup and sync** of briefs across devices, encrypted on the device.
6. **From brief to quote:** turn a ready brief into a quote and a milestone plan, still quoting the client.
7. **A separate AI quota for the Trust runs,** so the eval never competes with the live app.

## Disclosure

AI coding tools were used during development, including for writing code, tests and documentation. Open-source
libraries are used under their licences and are listed in each workspace's `package.json`.

## Credits

Team Oasis: Vyom Vyas (solo).
