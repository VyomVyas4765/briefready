# BriefReady

**Turn a vague client request into a brief you can quote on.**

> 🚧 Under construction: the Round 2 build for CodeAstra India 2026.

**Live:** https://briefready-five-jade.vercel.app

> The API runs on a free plan that sleeps when idle and takes up to a minute to wake. The app starts waking it
> as soon as any page opens. The samples open instantly, and an analysis started meanwhile shows quick results
> at once and switches to the full AI analysis when it arrives.

Freelancers often get project requests like _"Build a modern website quickly"_. BriefReady reads a
request like that and sorts it into three piles:

- **Confirmed:** what the client actually said, each point shown with their exact words (a quote that code
  checks is really in the message).
- **Unclear:** wording that can be read more than one way, such as "modern" or "quickly", with the competing
  readings.
- **Missing:** decisions the project needs that the request never mentions, such as pages, budget or who
  approves the work.

From that it builds an editable draft brief, a deliverables checklist and a short, ranked list of questions
to send the client. It shows the gaps and never fills them with guesses.

## Project layout

```
briefready/
├── frontend/      React + Vite web app (public/samples/: the sample requests, analysed ahead of time)
├── backend/       Express API: the AI stages, streaming, limits
│   └── src/       engine/ (AI stages) · llm/ (Gemini, Groq) · routes/
├── shared/        The analysis engine and data model, used by both the browser and the API
│   └── src/       input/ · rules/ · verify/ · gap/ · derive/ · brief/ · schemas/ · data/ · text/
├── data/          Decision maps, word lists, sample requests and edge cases that drive the engine
└── scripts/       Command-line tools: analyze, eval, calibrate, precompute (and the latest eval results)
```

The three code folders are npm workspaces, all in strict TypeScript. Inside `shared/src`, the folders follow
the pipeline: `input` (masking, WhatsApp import) → `rules` (highlights, project type, rule-based points) →
`verify` (quote and grounding checks) → `gap` (Expectation Gap Simulator) → `derive` (missing decisions,
questions, readiness) → `brief` (the brief, exports, edit guard, reply check).

## Running locally

**Prerequisites:** Node.js 24 and npm.

```bash
npm install
npm run dev        # API on http://localhost:8787 and the web app on http://localhost:5173
```

No API key is needed to run it: without keys every analysis uses quick mode (the built-in rules), and
`LLM_PROVIDER=mock` gives a stand-in AI for development. For the real AI, copy `backend/.env.example` to
`backend/.env` and add a Google Gemini key (primary) and, optionally, a Groq key (fallback). Keys live on
the server only.

| Command              | What it does                                                                    |
| -------------------- | ------------------------------------------------------------------------------- |
| `npm run dev`        | Runs the API and the web app together                                           |
| `npm run dev:web`    | Web app only                                                                    |
| `npm run dev:api`    | API only                                                                        |
| `npm run build`      | Production builds of the API and the web app                                    |
| `npm run typecheck`  | TypeScript checks in every workspace                                            |
| `npm run lint`       | ESLint (including accessibility rules for the web app)                          |
| `npm test`           | Unit, integration and component tests (Vitest)                                  |
| `npm run eval`       | Quality eval over every sample and edge case (real AI)                          |
| `npm run precompute` | Re-analyses the samples with the full AI engine into `frontend/public/samples/` |

### Use the app

Open http://localhost:5173/app:

1. **Paste** a client's request, or import a WhatsApp chat export (`.txt` or `.zip`) and pick which sender is
   the client. Or open one of the samples, which load instantly because they were analysed ahead of time.
2. **Review:** results stream in stage by stage. Tap a quote to find it in the original message. You can
   edit, move or delete points, add an answer you already know (kept as your assumption), or mark a missing
   decision as not needed. Every delete can be undone. Select words in the original message to add them as
   a confirmed point or mark them unclear. Below the piles: **How this could be read** (where the four AI
   readers split or agreed) and the **review aids** (loaded words, included or not, who decides, "like X"
   references, risks and contradictions).
3. **Brief:** edit the title, summary, checklist and questions, then copy the brief as plain text, for
   WhatsApp or as Markdown, download it as a `.md` file, or **export a PDF** (A4, with your name from
   Settings; made in the browser, nothing uploaded). The side rail has the **Reply check** (paste
   the reply you're about to send: it flags vague words, promises the brief doesn't back and which key
   questions you ask) and the **draft sitemap** for websites.

Also in the app: **My briefs** (search, filter, duplicate, delete with undo), **Examples**, **Settings** (your
name for exports, default copy format and mode, privacy and data, "Delete all my data") and **share links**: a
read-only copy of a brief at `/s/<id>` that anyone with the link can open for 7 days, with contact details
hidden by default and revocable at any time. In client mode ("Checking my own request") step 3 is **Improve
my request**: answer the questions and copy the improved request, or check it again.

**Install it** (Chrome, Edge, Android; iPhone via "Add to Home Screen"): the app, the samples and quick-mode
analysis then work offline, and on Android you can share text from WhatsApp straight into BriefReady.
**Keyboard:** Ctrl/⌘+Enter analyses, 1/2/3 switch piles, E edits the focused item, Ctrl/⌘+Shift+C copies the
brief, ? lists them all.

Briefs are saved in the browser's own storage (IndexedDB) as you edit; only share links are stored on a
server (MongoDB Atlas, deleted after 7 days). Share links need `MONGODB_URI` in `backend/.env`; without it
everything else works and sharing says it's unavailable.
Editing a confirmed point so it says more than the client did (a new amount, for example) turns it into an
assumption instead of silently changing what the client "said".

### See the design system

With `npm run dev` running, open http://localhost:5173/dev/components: every interface component in its
states, fed with the rules engine's real output for a sample request. The gallery exists only in development
builds.

### Try the engine from the command line

```bash
npm run analyze -- --sample modern-website          # full engine with the AI (keys in backend/.env)
npm run analyze -- --text "…" --mock                # full engine with the stand-in AI, no key needed
npm run analyze:rules -- --sample bakery-hinglish --brief   # rules only, plus the composed brief
npm run analyze:rules -- --all                               # every sample in data/samples.json
```

Each run prints the three piles (Confirmed, Unclear, Missing) with their quotes, the readers' readings, the
ranked questions, the review aids and the readiness score.

## How an analysis works

1. **In the browser:** contact details (emails, phone numbers, UPI ids, names) are masked before anything is
   sent; WhatsApp chat exports are parsed; vague words are highlighted instantly.
2. **AI extraction** (Google Gemini, with Groq as the fallback) proposes points, each with a quote, as
   schema-checked JSON. The client's text is passed as data between markers, never as instructions.
3. **Code verification:** every quote must be found in the client's own words (exactly, or by a close match
   replaced with the real text), and every number and name in a statement must appear in its quote.
4. **Expectation Gap Simulator:** four independent AI readers interpret each vague phrase; their answers are
   embedded and clustered by meaning (threshold calibrated on labelled pairs: 20 of 20 correct). Two or more
   meanings make the phrase Unclear.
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

### Eval results (2026-12-06, real AI, 12 samples + 19 edge cases)

| Metric                                        | Result      | Target      |
| --------------------------------------------- | ----------- | ----------- |
| Displayed quotes verified against the text    | 100% (118)  | 100%        |
| Confirmed statements with ungrounded numbers  | 0           | 0           |
| Analyses showing at most 7 questions          | 100%        | 100%        |
| Expected unclear phrases found                | 95%         | ≥ 80%       |
| Expected missing decisions found              | 100%        | ≥ 90%       |
| "Is this a project request?" on edge cases    | 100%        | 100%        |
| Readiness band matches                        | 85%         | ≥ 80%       |
| Full analysis time (median / 95th percentile) | 2.6 / 6.5 s | ≤ 10 / 20 s |

Run with `npm run eval`; full results in `scripts/eval-results.json`.

## Performance and accessibility

Measured on 2026-12-09 on the production build, Lighthouse 12 with its default mobile profile (a mid-range
phone on slow 4G), served with compression:

| Page          | Performance | Accessibility | Best practices | SEO | LCP   | First paint | Blocking time |
| ------------- | ----------- | ------------- | -------------- | --- | ----- | ----------- | ------------- |
| `/` (landing) | 91          | 100           | 100            | 100 | 3.2 s | 2.2 s       | 10 ms         |
| `/app` (Home) | 83          | 100           | 100            | 100 | 4.1 s | 2.5 s       | 70 ms         |

- **JavaScript before the page loads** (gzip, measured in Chrome): `/app` 190 KB (budget 200 KB), landing
  147 KB. The engine's schema library, the storage library, animation, toasts, dialogs, the share dialog
  and the PDF renderer load when they're first needed.
- **Accessibility:** axe-core finds no violations on any route, on desktop and at phone width.

## Tech stack

- **Web:** React, Vite, TypeScript, Tailwind CSS, React Router, i18next, Zustand, Dexie (IndexedDB), Radix UI
  primitives (accessible dialogs, menus, tabs), Motion (animation), sonner (toasts), lucide (icons),
  `@react-pdf/renderer` (PDF, loaded on first use), JSZip (chat exports), `vite-plugin-pwa` (install and
  offline); fonts self-hosted: Newsreader, Hanken Grotesk, Kalam and Noto Devanagari (SIL Open Font License)
- **API:** Node.js, Express, Zod, pino, helmet, express-rate-limit, lru-cache, p-limit
- **AI:** Google Gemini API through `@google/genai` (`gemini-3.6-flash` for extraction,
  `gemini-3.5-flash-lite` for the readers, `gemini-embedding-001` for meaning), with Groq
  (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`) as the fallback; model ids are set in the environment
- **Shared:** Zod schemas as the single source of truth for every type and API contract, and the pure
  TypeScript analysis engine (runs in the browser and in Node)
- **Quality:** Vitest, Testing Library (happy-dom), supertest, ESLint, Prettier, GitHub Actions

## Disclosure

AI coding tools were used during development, including for writing code, tests and documentation. Open-source
libraries are used under their licences and are listed in each workspace's `package.json`.

## Team

Team Oasis: Vyom Vyas (solo).
