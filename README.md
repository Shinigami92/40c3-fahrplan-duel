# 40C3 Fahrplan duel

Plan your [40C3](https://fahrplan.events.ccc.de/congress/2026/fahrplan/) talks head-to-head. A static web app (PWA) for phone and desktop: no server, no login, everything stays in your browser's `localStorage`.

1. **Preferences.** Sliders for 10 topics (AI, security, privacy, politics, hardware, code, science, art, shows, community), AI tone (critical ↔ optimistic), language (German ↔ English), depth (accessible ↔ deep technical) and recordings give every talk a match score.
2. **Duels.** Two talks that run at the same time, with speakers (photo + bio) and whether the talk is recorded.
   Pick *This one*, *Not for me*, *Neither*, *Best match* (higher match wins) or *Maybe*: maybes are put aside and come back
   as **final decisions** once everything else is settled. Keyboard on desktop: <kbd>←</kbd> <kbd>→</kbd> pick, <kbd>N</kbd> neither, <kbd>L</kbd> maybe, <kbd>M</kbd> best match, <kbd>⌫</kbd> undo.
3. **Plan.** Per day the best **4** (configurable per day) of what's left, by match score and duels won.
   One tap to **Swap in** a talk at the same time, **Add** one that fits around your plan, or **Take** one that lost a duel.
   When two planned talks are in the same room at most 2 hours apart, the talks between them there show up dimmed, in case you want to just stay.
4. **Export.** `.ics` file for all planned talks, or a Google Calendar link per talk.
5. **Share & import.** One link or copyable code holds all your decisions and preferences (compressed, about 2 KB). Use it to
   move to another device, or send it to friends: add them as a friend and their planned talks show up as badges in your duels and plan.
   **See plan** (in the friends list, and under *Right now* during the congress) lists what a friend is in now and has next, and what of it fits your own plan.
   Star talks under “Fits around your plan” (or in any talk’s details) to keep them “on the fly”: options for spontaneous visits, outside the plan and its per-day limit, exported to the calendar as optional, free events.
   The share dialog also shows a QR code with just your planned talks, small enough to scan from a phone screen.
   Each device has a random id in its codes, so a newer code from the same person updates them (even after a rename), and a different person with a name you already use gets a different name.
   A backup file (JSON) saves everything, friends included.
6. **German and English.** Follows the browser language; the DE/EN button in the header switches and remembers it. Talk titles and abstracts stay in the language the speakers wrote them in.
7. **Accessible.** Works with screen readers and keyboard only: focus follows each decision, the next pair is announced, talk titles carry their language so they are pronounced right, and single-key shortcuts can be turned off. Checked with axe-core (WCAG 2.2 AA, no violations).
8. **Offline.** Installable PWA ("Add to Home Screen"); the schedule and speaker photos are cached, so it works on the congress Wi-Fi too.

## Develop

Needs Node 26+ and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # type check + production build in dist/
pnpm preview    # serve dist/ (with the service worker)
pnpm check-data # sanity checks for public/data
pnpm test:docker                     # build + Playwright tests in the CI image (needs Docker)
pnpm test:docker --update-snapshots  # after an intended visual change: new reference screenshots
```

### Tests

`tests/e2e/` has Playwright tests against the production build:

- `app.spec.ts`: comparing, planning, undo, talk details, language switch, calendar export, share link → friend in another browser.
- `congress.spec.ts`: opening on the plan, the next talk, staying in the same room, a friend's plan.
- `old-ids.spec.ts`: saved decisions, share codes and backups from before the talk ids changed still work.
- `visual.spec.ts`: screenshots of every screen, desktop and phone, before and during the congress. Reference images are in `tests/e2e/__screenshots__/`.
- `live-data.spec.ts`: smoke test with the real `public/data`, so a schedule refresh the app can't use fails the deploy.

The app tests use the frozen schedule in `tests/fixtures/` and a fixed clock, so they don't change with every refresh.
Screenshots depend on the operating system, so `pnpm test:docker` runs everything in the same Linux image as CI (`linux/amd64`, also on Apple silicon).
`pnpm test` runs the tests directly (after `pnpm build` and `pnpm exec playwright install chromium`); outside Linux it skips the screenshots.

Stack: Vue 3, Vue Router (hash mode), Tailwind CSS 4, Vite, vite-plugin-pwa. The build uses a relative base, so `dist/` works at any path.

| Path               | What                                                          |
| ------------------ | ------------------------------------------------------------- |
| `src/lib/engine.ts` | Match score, duel engine (replays decisions), planner per day |
| `src/lib/store.ts` | Your state in `localStorage`, validation of imported data      |
| `src/lib/share.ts` | Share codes (deflate + base64url) and backup files             |
| `src/lib/ics.ts`   | Calendar export                                                |
| `src/views/`       | Start (preferences), duel and plan screens                     |
| `src/i18n/`        | UI texts: `en.ts`, and `de.ts` (type-checked to have every key) |
| `public/data/`     | Scraped schedule, hand-made tags, speaker photos               |
| `public/icon.svg`  | App icon; regenerate the PNG/ICO variants with `pnpm icons`    |

## Deploy to GitHub Pages

1. Push to `main`.
2. Repository → Settings → Pages → Source: **GitHub Actions**.

`.github/workflows/deploy.yml` checks the data, builds, runs the Playwright tests and publishes; if anything fails, the site stays as it was
and the report is attached to the run. `.github/workflows/refresh-data.yml` re-scrapes the schedule daily
(and on demand from the Actions tab), checks it, commits changes and redeploys.

Dependencies, GitHub Actions (by commit) and the Playwright image (by digest) are pinned to exact versions. Keep the image's version
in `deploy.yml` in step with `@playwright/test`.

### What protects the live site from a broken scrape

The Fahrplan and hub are HTML pages whose layout changes without notice, which has broken the scraper before.

1. `scripts/scrape.py` stops without writing anything when the overview has no talks, when more than 5% of event pages fail,
   when more than 20% of hub-only events can't be parsed, or when the talk count drops by more than 20% (`--force` if that is real).
2. `scripts/check-data.ts` (refresh workflow before committing, deploy workflow before building) checks every field, times, ids against
   `ids.json`, that speaker photos exist, leftover HTML or page text, and how many talks have an abstract, language, speakers,
   recording status and hand-made tags: a parser that loses a field leaves the count alone but empties the field everywhere.
3. The deploy runs the Playwright tests, including the smoke test with the real data.

## Data

- `public/data/schedule.json` + `public/data/avatars/` are scraped with `pnpm scrape` (Python 3 stdlib; the Fahrplan has no JSON/XML export and the
  [hub API](https://api.events.ccc.de/congress/2026/docs) needs a login):
  - Fahrplan grid + event pages: times, rooms, tracks, abstracts, speakers with bio and photo (resized to 160 px with Pillow, macOS `sips` or ImageMagick, whichever is available)
  - [hub schedule](https://events.ccc.de/congress/2026/hub/de/schedule/) filtered by `recorded:1` / `recorded:0`: recording status
  - hub event pages for hub-only events (live music, readings and shows on *Späti x Komona*; off by default under *Stages*)
- During the congress (from midnight on day 1) the app opens on the plan if you have chosen talks for that day. The plan shows what is running now, what's next and where your friends are, dims talks that are over and collapses finished days; duels skip clashes that are over. To try it before 27 Dec, add `?now=2026-12-28T16:00%2B01:00` before the `#` (e.g. `http://localhost:5173/?now=2026-12-28T16:00%2B01:00#/plan`); the clock runs on from there.
- `public/data/ids.json` gives every talk a stable number (append-only; the scraper adds new talks at the end and never reuses a number). Share codes and QR codes refer to talks by it, so old codes keep working when the Fahrplan changes. Don't reorder or delete entries.
- `public/data/tags.json` was tagged by hand from each talk's title and abstract: `topics` (first = main topic), `ai` stance from -2 (strongly critical)
  to 2 (enthusiastic), `null` if the talk isn't about AI, and `level` 1–3. Talks missing from it fall back to their track. It is keyed by talk id: when the Fahrplan changed its slugs in Dec 2026, every tag silently stopped matching until it was re-keyed (`pnpm check-data` now fails below 80%).

- `public/data/aliases.json` maps talk ids that changed to the current ones (the Fahrplan put a number in front of every slug in Dec 2026).
  Saved decisions, friends, share codes and backups with an old id or number are read as the current talk. Only ever add entries; `pnpm check-data` makes sure each points at a final id from `ids.json`.

Decisions about talks that disappear from the Fahrplan are dropped automatically.

## Getting the plan into Google Calendar

- **iPhone:** *Download .ics* → open it → *Add All* → choose your Google calendar (the Google account must be added in iOS Settings → Calendar).
- **Desktop:** *Download .ics*, then calendar.google.com → Settings → *Import & export* → import the file into a calendar.
- **Single talks:** *Google Cal ↗* next to each planned talk.
