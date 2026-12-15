# 40C3 Fahrplan duel

Plan your [40C3](https://fahrplan.events.ccc.de/congress/2026/fahrplan/) talks head-to-head. A static web app (PWA) for phone and desktop: no server, no login, everything stays in your browser's `localStorage`.

1. **Preferences.** Sliders for 10 topics (AI, security, privacy, politics, hardware, code, science, art, shows, community), AI tone (critical ↔ optimistic), language (German ↔ English), depth (accessible ↔ deep technical) and recordings give every talk a match score.
2. **Duels.** Two talks that run at the same time, with speakers (photo + bio) and whether the talk is recorded.
   Pick *This one*, *Not for me*, *Neither*, *Best match* (higher match wins) or *Maybe*: maybes are put aside and come back
   as **final decisions** once everything else is settled. Keyboard on desktop: <kbd>←</kbd> <kbd>→</kbd> pick, <kbd>N</kbd> neither, <kbd>L</kbd> maybe, <kbd>M</kbd> best match, <kbd>⌫</kbd> undo.
3. **Plan.** Per day the best **4** (configurable per day) of what's left, by match score and duels won.
   One tap to **Swap in** a talk at the same time, **Add** one that fits around your plan, or **Take** one that lost a duel.
4. **Export.** `.ics` file for all planned talks, or a Google Calendar link per talk.
5. **Share & import.** One link or copyable code holds all your decisions and preferences (compressed, about 2 KB). Use it to
   move to another device, or send it to friends: add them as a friend and their planned talks show up as badges in your duels and plan.
   Star talks under “Fits around your plan” (or in any talk’s details) to keep them “on the fly”: options for spontaneous visits, outside the plan and its per-day limit, exported to the calendar as optional, free events.
   The share dialog also shows a QR code with just your planned talks, small enough to scan from a phone screen.
   Each device has a random id in its codes, so a newer code from the same person updates them (even after a rename), and a different person with a name you already use gets a different name.
   A backup file (JSON) saves everything, friends included.
6. **German and English.** Follows the browser language; the DE/EN button in the header switches and remembers it. Talk titles and abstracts stay in the language the speakers wrote them in.
7. **Accessible.** Works with screen readers and keyboard only: focus follows each decision, the next pair is announced, talk titles carry their language so they are pronounced right, and single-key shortcuts can be turned off. Checked with axe-core (WCAG 2.2 AA, no violations).
8. **Offline.** Installable PWA ("Add to Home Screen"); the schedule and speaker photos are cached, so it works on the congress Wi-Fi too.

## Develop

Needs Node 24+ and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # type check + production build in dist/
pnpm preview    # serve dist/ (with the service worker)
```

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

`.github/workflows/deploy.yml` builds and publishes. `.github/workflows/refresh-data.yml` re-scrapes the schedule daily
(and on demand from the Actions tab), commits changes and redeploys.

## Data

- `public/data/schedule.json` + `public/data/avatars/` are scraped with `pnpm scrape` (Python 3 stdlib; the Fahrplan has no JSON/XML export and the
  [hub API](https://api.events.ccc.de/congress/2026/docs) needs a login):
  - Fahrplan grid + event pages: times, rooms, tracks, abstracts, speakers with bio and photo (resized to 160 px with Pillow, macOS `sips` or ImageMagick, whichever is available)
  - [hub schedule](https://events.ccc.de/congress/2026/hub/de/schedule/) filtered by `recorded:1` / `recorded:0`: recording status
  - hub event pages for hub-only events (live music, readings and shows on *Späti x Komona*; off by default under *Stages*)
- During the congress the plan shows what is running now and what's next, dims talks that are over and collapses finished days; duels skip clashes that are over. To try it before 27 Dec, add `?now=2026-12-28T16:00%2B01:00` before the `#` (e.g. `http://localhost:5173/?now=2026-12-28T16:00%2B01:00#/plan`); the clock runs on from there.
- `public/data/ids.json` gives every talk a stable number (append-only; the scraper adds new talks at the end and never reuses a number). Share codes and QR codes refer to talks by it, so old codes keep working when the Fahrplan changes. Don't reorder or delete entries.
- `public/data/tags.json` was tagged by hand from each talk's title and abstract: `topics` (first = main topic), `ai` stance from -2 (strongly critical)
  to 2 (enthusiastic), `null` if the talk isn't about AI, and `level` 1–3. Talks missing from it fall back to their track.

Decisions about talks that disappear from the Fahrplan are dropped automatically.

## Getting the plan into Google Calendar

- **iPhone:** *Download .ics* → open it → *Add All* → choose your Google calendar (the Google account must be added in iOS Settings → Calendar).
- **Desktop:** *Download .ics*, then calendar.google.com → Settings → *Import & export* → import the file into a calendar.
- **Single talks:** *Google Cal ↗* next to each planned talk.
