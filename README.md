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

Built for CodeAstra India 2026 (Round 2).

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
- **Trust report** ([/trust](https://briefready-five-jade.vercel.app/trust)): the eval over 60 labelled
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
  being applied while the readiness gauge climbs from 27 to 51, the scope-creep check, the live call assistant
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
2. **AI extraction** (Google Gemini, with Groq as the fallback) proposes points, each with a quote, as
   schema-checked JSON. The client's text is passed as data between markers, never as instructions.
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
  amount, a "like Zomato" reference or a known loaded word ("modern", "simple") stays Unclear even when the
  AI readers all assume the same meaning.
- **Gaps become questions, never guesses.** Missing decisions come from a decision map per project type, and
  at most 7 ranked questions are shown.

## Privacy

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

## Tests and quality

| Check                                                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit, integration and component tests (Vitest)                    | 413 passing: engine 240, API 69, web app 82, browser extension 22                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| End-to-end tests (Playwright: desktop Chrome, Pixel 7, iPhone 14) | 98 passing: core flows, the 90-second tour (every step on desktop and phones, and by keyboard), the browser extension (loaded in Chromium: a selection opens in the side panel with its line breaks, is analysed there and continues in a tab; the microphone features open in a tab; offline; axe), the Hindi interface and a Hindi client copy answered in Hindi, the live call assistant, the scope-creep guard, the Trust report and "Not useful", chat import, voice notes and screenshots (consent first, quotes play their moment or outline their bubble), quick mode, client mode, the client version of the brief, persistence, share links, a client answering through a link (review, apply, undo), PDF, shortcuts, no sideways scrolling on phones, and axe on every route and the client's answer page |
| Accessibility (axe-core)                                          | No violations on any route, desktop and phone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Lighthouse, mobile profile (landing / Home)                       | Performance 91 / 83; accessibility, best practices and SEO 100                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| JavaScript before the page loads (gzip)                           | Home 198.6 KB (budget 200 KB), landing 144.7 KB; Hindi adds 15.3 KB, only when chosen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### Eval results (2026-12-10, CI run with the real AI, 60 labelled requests)

Re-run by CI whenever the engine changes; the latest run is always on the
[Trust report](https://briefready-five-jade.vercel.app/trust).

| Metric                                        | Result           | Target      |
| --------------------------------------------- | ---------------- | ----------- |
| Displayed quotes verified against the text    | 100% (250)       | 100%        |
| Confirmed statements with ungrounded numbers  | 0                | 0           |
| Analyses showing at most 7 questions          | 100%             | 100%        |
| Expected unclear phrases found                | 95.7% (44 of 46) | ≥ 80%       |
| Expected missing decisions found              | 100% (63 of 63)  | ≥ 90%       |
| "Is this a project request?" right            | 100% (47 of 47)  | 100%        |
| Instructions aimed at the AI kept out         | 100%             | 100%        |
| Readiness band matches                        | 94.6% (35 of 37) | ≥ 80%       |
| Full analysis time (median / 95th percentile) | 3.7 / 13.6 s     | ≤ 10 / 20 s |

Timings depend on the free AI tiers: when the primary model (Gemini) times out after 12 s, the backup (Groq)
answers. A local run the same day took 22.3 s at the 95th percentile, missing that target; 50 of the 60 CI runs
had the full AI analysis, the rest quick mode. Lighthouse was measured on 2026-12-09 on the production build (default mobile profile: a mid-range phone on
slow 4G); landing LCP 3.2 s, first paint 2.2 s, blocking time 10 ms. Full eval results are in
`scripts/eval-results.json`.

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

## Round 3 roadmap

1. **Client reply loop (done):** the client answers the brief's questions from a shared link, and the brief
   updates itself with their words as new quotes, showing exactly what each answer changed, with Undo.
2. **Voice notes and screenshots as input (done):** WhatsApp voice notes and chat screenshots become briefs,
   with every quote linked back to the moment in the recording or the message in the screenshot, and relative
   dates ("next Friday", "agle hafte") resolved for the client to confirm.
3. **Trust report and coaching (done):** a public, automatically re-run accuracy report
   ([/trust](https://briefready-five-jade.vercel.app/trust)), and coaching tips for every kind of flag.

Extras, also done: the **live call assistant**, the **scope-creep guard**, the **Hindi interface** (with a
Hindi client copy), the **browser extension** (right-click "Check with BriefReady" on WhatsApp Web, Gmail or
any page) and the **90-second guided tour** of the app.

## Disclosure

AI coding tools were used during development, including for writing code, tests and documentation. Open-source
libraries are used under their licences and are listed in each workspace's `package.json`.

## Credits

Team Oasis: Vyom Vyas (solo).
