# BriefReady

**Turn a vague client request into a brief you can quote on.**

> 🚧 Under construction: the Round 2 build for CodeAstra India 2026.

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
├── frontend/   React + Vite web app (landing page, review and brief flow, shared briefs)
├── backend/    Express API (analysis stream, share links, health)
├── shared/     Types, schemas and the analysis engine, used by both the browser and the API
├── data/       Decision maps, word lists, sample requests and edge cases that drive the engine
└── scripts/    Development helpers
```

The three code folders are npm workspaces, all in strict TypeScript.

## Running locally

**Prerequisites:** Node.js 24 (see `.nvmrc`) and npm.

```bash
npm install
npm run dev        # API on http://localhost:8787 and the web app on http://localhost:5173
```

No API key is needed: by default the API runs in mock mode. To change settings, copy
`backend/.env.example` to `backend/.env` (and optionally `frontend/.env.example` to `frontend/.env.local`).

| Command             | What it does                                           |
| ------------------- | ------------------------------------------------------ |
| `npm run dev`       | Runs the API and the web app together                  |
| `npm run dev:web`   | Web app only                                           |
| `npm run dev:api`   | API only                                               |
| `npm run build`     | Production builds of the API and the web app           |
| `npm run typecheck` | TypeScript checks in every workspace                   |
| `npm run lint`      | ESLint (including accessibility rules for the web app) |
| `npm test`          | Unit and integration tests (Vitest), with coverage     |

### Try the engine from the command line

The rules engine (the part that always works, even without the AI) can be run directly:

```bash
npm run analyze:rules -- --text "Build a modern website quickly"
npm run analyze:rules -- --sample bakery-hinglish --brief   # a sample from data/samples.json, plus the brief
npm run analyze:rules -- --all                               # every sample
```

It prints the three piles (Confirmed, Unclear, Missing) with their quotes, the ranked questions, the review
aids and the readiness score.

## How the engine stays honest

- **Every Confirmed point carries the client's exact words.** In the rules engine, quotes come straight from
  matches in the text; AI-proposed quotes are checked by code against the original before they are shown.
- **No invented numbers or names.** A statement may only contain numbers, names and platforms that appear in
  its quote; edits that add one become a clearly labelled Assumption.
- **Gaps become questions, never guesses.** Missing decisions come from a decision map per project type, and
  at most 7 ranked questions are shown.

## Tech stack

- **Web:** React, Vite, TypeScript, Tailwind CSS, React Router, i18next
- **API:** Node.js, Express, Zod, pino, helmet
- **Shared:** Zod schemas as the single source of truth for every type and API contract, and the pure
  TypeScript analysis engine (runs in the browser and in Node)
- **Quality:** Vitest, supertest, ESLint, Prettier, GitHub Actions

## Disclosure

AI coding tools were used during development, including for writing code, tests and documentation. Open-source
libraries are used under their licences and are listed in each workspace's `package.json`.

## Team

Team Oasis: Vyom Vyas (solo).
