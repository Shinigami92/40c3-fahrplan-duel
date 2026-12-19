#!/usr/bin/env python3
"""Scrape the 40C3 Fahrplan and hub into data/schedule.json (+ data/avatars/).

The 2026 Fahrplan has no schedule.json/xml export and the hub API needs a login,
so this parses HTML:
- Fahrplan grid: times, rooms, tracks
- Fahrplan event pages: abstract, description, language, speakers (bio + photo)
- hub schedule filtered by recorded:0 / recorded:1: whether a talk is recorded
- hub event pages for events only the hub lists (e.g. live music on extra stages)

Usage: python3 scripts/scrape.py
"""
import concurrent.futures as cf
import html
import json
import re
import shutil
import subprocess
import tempfile
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE = "https://fahrplan.events.ccc.de"
INDEX = BASE + "/congress/2026/fahrplan/"
HUB = "https://events.ccc.de"
HUB_SCHEDULE = HUB + "/congress/2026/hub/de/schedule/"
ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"  # served as-is by Vite / GitHub Pages
OUT = PUBLIC / "data" / "schedule.json"
IDS = PUBLIC / "data" / "ids.json"  # append-only: event slug -> stable number used in share codes
AVATARS = PUBLIC / "data" / "avatars"
HUB_COLOR = "#ff8f6b"  # hub-only events have no Fahrplan track colour
TZ = timezone(timedelta(hours=1))  # Hamburg in December = CET, no DST
UA = "40c3-fahrplan-swipe/1.0 (personal schedule helper)"


def get(url: str, binary: bool = False):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read()
                return body if binary else body.decode("utf-8")
        except Exception as e:  # noqa: BLE001
            if attempt == 3:
                raise
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("unreachable")


def text(fragment: str) -> str:
    """HTML fragment -> plain text with paragraph breaks kept."""
    s = re.sub(r"<br\s*/?>", "\n", fragment)
    s = re.sub(r"</(p|li|h\d|div)>", "\n\n", s)
    s = re.sub(r"<li[^>]*>", "• ", s)
    s = re.sub(r"""<(?:[^>"']|"[^"]*"|'[^']*')*>""", "", s)  # attribute values may contain ">"
    s = html.unescape(s)
    s = re.sub(r"\*\*(.+?)\*\*", r"\1", s)  # hub texts are partly raw Markdown
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n[ \t]+", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def slice_dt(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%d_%H-%M").replace(tzinfo=TZ)


def parse_index(page: str):
    """Talks in the Fahrplan grid. The site's markup changes now and then: try each known layout, keep the best."""
    found = [parse_index_cards(page), parse_index_links(page)]
    return max(found, key=len)


def parse_index_cards(page: str):
    """Layout since Dec 2026: one <div data-swipeable-favorite data-event-…> card per talk."""
    colors = dict(re.findall(r"\.fp-track-([a-z0-9-]+)\s*\{\s*--track:\s*(#[0-9a-fA-F]{3,8})", page))
    marks = [(m.start(), int(m.group(1))) for m in re.finditer(r'id="day-(\d+)"', page)]
    starts = [m.start() for m in re.finditer(r"<div[^>]*\sdata-swipeable-favorite\b", page)]
    events = []
    for k, pos in enumerate(starts):
        block = page[pos : starts[k + 1] if k + 1 < len(starts) else len(page)]
        attr = lambda name: (m := re.search(rf'\sdata-event-{name}="([^"]*)"', block)) and html.unescape(m.group(1))  # noqa: E731
        slug, href, s, e = attr("slug"), attr("url"), attr("start"), attr("end")
        if not (slug and href and s and e) or attr("schedule") not in (None, "fahrplan"):
            continue
        day = 0
        for p, d in marks:
            if p < pos:
                day = d
        track = re.search(r"fp-track-([a-z0-9-]+)", block)
        title = re.search(r"<h3[^>]*>(.*?)</h3>", block, re.S)
        sp = re.search(r'<p class="mt-1[^"]*">(.*?)</p>', block, re.S)
        track_name = re.search(r'<span class="[^"]*track-fg[^"]*">(.*?)</span>', block, re.S)
        start, end = datetime.fromisoformat(s).astimezone(TZ), datetime.fromisoformat(e).astimezone(TZ)
        tid = track.group(1) if track else ""
        events.append({
            "id": slug,
            "url": BASE + href,
            "title": text(title.group(1)) if title else attr("name") or slug,
            "speakers": text(sp.group(1)) if sp else "",
            "track": text(track_name.group(1)) if track_name else tid,
            "trackId": tid,
            "color": colors.get(tid, "#888888"),
            "room": attr("room") or "",
            "day": day,
            "start": start.isoformat(),
            "end": end.isoformat(),
            "duration": int((end - start).total_seconds() // 60),
        })
    return events


def parse_index_links(page: str):
    """Layout until Dec 2026: <a href=… class="… fp-track-…"> per talk."""
    colors = dict(re.findall(r"\.fp-track-([a-z0-9-]+)\s*\{\s*--track:\s*(#[0-9a-fA-F]{3,8})", page))
    # Day markers split the grid into congress days (late-night talks stay on their day).
    marks = [(m.start(), int(m.group(1))) for m in re.finditer(r'id="day-(\d+)"', page)]
    ev_re = re.compile(
        r'<a href="(?P<href>/congress/2026/fahrplan/event/(?P<slug>[^"/]+)/)"\s+class="[^"]*?fp-track-(?P<track>[a-z0-9-]+)"'
        r'.*?grid-row-start: slice-(?P<start>[0-9_-]+); grid-column: (?P<col>[a-z0-9-]+); grid-row-end: slice-(?P<end>[0-9_-]+)'
        r'.*?<h3[^>]*>(?P<title>.*?)</h3>(?P<rest>.*?)</a>',
        re.S,
    )
    events = []
    for m in ev_re.finditer(page):
        day = 0
        for pos, d in marks:
            if pos < m.start():
                day = d
        rest = m.group("rest")
        sp = re.search(r'<p class="mt-1[^"]*">(.*?)</p>', rest, re.S)
        track_name = re.search(r'<span class="flex-grow font-medium track-fg">(.*?)</span>', rest, re.S)
        room = re.search(r'fp-room[^"]*">(.*?)</span>', rest, re.S)
        start, end = slice_dt(m.group("start")), slice_dt(m.group("end"))
        events.append({
            "id": m.group("slug"),
            "url": BASE + m.group("href"),
            "title": text(m.group("title")),
            "speakers": text(sp.group(1)) if sp else "",
            "track": text(track_name.group(1)) if track_name else m.group("track"),
            "trackId": m.group("track"),
            "color": colors.get(m.group("track"), "#888888"),
            "room": text(room.group(1)) if room else m.group("col"),
            "day": day,
            "start": start.isoformat(),
            "end": end.isoformat(),
            "duration": int((end - start).total_seconds() // 60),
        })
    return events


def parse_event(page: str):
    out = {}
    lang = re.search(r'bi-translate"></i>(.*?)</span>', page, re.S)
    out["language"] = text(lang.group(1)) if lang else ""
    room = re.search(r'bi-geo-alt-fill"></i>(.*?)</span>', page, re.S)
    if room:
        out["room"] = text(room.group(1))
    blocks = re.findall(r'<div class="(max-w-3xl text-lg[^"]*|mt-4 max-w-3xl[^"]*)">(.*?)</div>', page, re.S)
    out["abstract"] = ""
    out["description"] = ""
    for cls, body in blocks:
        if cls.startswith("max-w-3xl text-lg"):
            out["abstract"] = text(body)
        else:
            out["description"] = text(body)
    people = []
    for code, body in re.findall(r'<a [^>]*?\bspeaker\b[^>]*?href="/congress/2026/fahrplan/speaker/([^/"]+)/">(.*?)</a>', page, re.S):
        name = re.search(r"<h3[^>]*>(.*?)</h3>", body, re.S)
        img = re.search(r'<img[^>]*src="([^"]+)"', body)
        bio = body.split("</h3>", 1)[1] if "</h3>" in body else ""
        # Since Dec 2026 the speaker card also lists "Other events with this speaker" after the bio: cut it off.
        bio = re.split(r'<(?:p class="mt-3|ul class="mt-1)', bio, maxsplit=1)[0]
        people.append({
            "id": code,
            "name": text(name.group(1)) if name else code,
            "bio": text(bio),
            "img": img.group(1) if img and "no-avatar" not in img.group(1) else None,
        })
    if people:
        out["speakers"] = ", ".join(p["name"] for p in people)
    out["people"] = people
    return out


def hub_slugs(page: str) -> set:
    return set(re.findall(r'href="/congress/2026/hub/de/event/([^/"]+)/"', page))


def parse_hub_event(slug: str, page: str, day_dates: dict):
    """A hub-only event page. Each field lists its pattern for the current layout (Dec 2026) first, then the older one."""
    def first(*pats):
        for pat in pats:
            m = re.search(pat, page, re.S)
            if m and text(m.group(1)):
                return text(m.group(1))
        return ""
    times = re.findall(r"\d\d:\d\d", first(r'hub-event-when__time">(.*?)</span>', r'hub-event-details__time">(.*?)</div>'))
    day = int(re.sub(r"\D", "", first(r'hub-event-when__day">(.*?)</span>', r'hub-event-details__day">(.*?)</div>')) or 0)
    if len(times) < 2 or day not in day_dates:
        return None
    base = datetime.fromisoformat(day_dates[day])

    def at(hhmm):
        h, m = map(int, hhmm.split(":"))
        dt = base.replace(hour=h, minute=m)
        return dt + timedelta(days=1) if h < 6 else dt  # after midnight still belongs to this congress day
    start, end = at(times[0]), at(times[1])
    if end <= start:
        end += timedelta(days=1)
    texts = re.findall(r'<div class="hub-text">(.*?)</div>\s*(?=<div class="hub-|</div>)', page, re.S)
    if not texts:
        texts = [first(r'<p class="hub-object-head__text">(.*?)</p>'),
                 first(r'aria-labelledby="event-description".*?<section class="hub-markdown[^"]*">(.*?)</section>')]
    lang = first(r'bi-translate"[^>]*></i>(.*?)</span>', r'bi-translate"></i>(.*?)</div>')
    track = re.search(r'href="/congress/2026/hub/de/tag/([^/"]+)/"', page)
    track_name = re.search(r'href="/congress/2026/hub/de/tag/[^/"]+/"[^>]*>.*?<bdi>(.*?)</bdi>', page, re.S)
    facts = re.search(r'<dl class="hub-facts">(.*?)</dl>', page, re.S)
    people = [{"id": c, "name": text(n), "bio": "", "img": None}
              for c, n in (re.findall(r'href="[^"]*/profile/([^/"]+)/"><bdi>(.*?)</bdi>', facts.group(1)) if facts else [])
              or re.findall(r'hub-tag--user[^>]*href="[^"]*/profile/([^/"]+)/".*?<bdi>(.*?)</bdi>', page, re.S)]
    abstract = text(texts[0]) if texts else ""
    return {
        "id": slug,
        "url": f"{HUB}/congress/2026/hub/de/event/{slug}/",
        "title": first(r'hub-head-main[^"]*">(.*?)</h1>', r'hub-head-main">(.*?)</div>'),
        "speakers": ", ".join(p["name"] for p in people),
        "track": text(track_name.group(1) if track_name else track.group(1)).replace("-", " ") if track else "Other",
        "trackId": "hub-" + (track.group(1).lower() if track else "other"),
        "color": HUB_COLOR,
        "room": first(r'bi-geo-alt"[^>]*></i>(.*?)</a>', r'bi-geo-alt-fill"></i>\s*<div[^>]*>(.*?)</div>'),
        "day": day,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "duration": int((end - start).total_seconds() // 60),
        "language": {"Deutsch": "German", "Englisch": "English"}.get(lang, lang),
        "abstract": abstract,
        "description": text(texts[1]) if len(texts) > 1 else "",
        "people": people,
        "hubOnly": True,
    }


def save_avatars(events):
    """Download speaker photos once and ship them with the app, so they work offline."""
    AVATARS.mkdir(parents=True, exist_ok=True)
    jobs = {}
    for ev in events:
        for p in ev.get("people", []):
            url = p.pop("img", None)
            if not url:
                p["avatar"] = None
                continue
            name = f"{p['id']}.jpg"
            p["avatar"] = f"data/avatars/{name}"
            if not (AVATARS / name).exists():
                jobs[name] = url if url.startswith("http") else BASE + url

    try:
        from PIL import Image  # optional: pip install pillow
    except ImportError:
        Image = None
    sips = shutil.which("sips")  # macOS
    magick = shutil.which("magick")  # ImageMagick

    def shrink(src: Path, dst: Path) -> bool:
        """160 px JPEG thumbnails; returns False if no resizer is available."""
        if Image:
            try:
                with Image.open(src) as im:
                    im = im.convert("RGB")
                    im.thumbnail((160, 160))
                    im.save(dst, "JPEG", quality=75)
                return True
            except Exception:  # noqa: BLE001
                pass
        if sips and subprocess.run([sips, "-Z", "160", "-s", "format", "jpeg", "-s", "formatOptions", "75", str(src), "--out", str(dst)],
                                   capture_output=True).returncode == 0:
            return True
        if magick and subprocess.run([magick, str(src), "-resize", "160x160>", "-quality", "75", f"jpeg:{dst}"],
                                     capture_output=True).returncode == 0:
            return True
        return False

    def fetch(item):
        name, url = item
        time.sleep(0.2)
        try:
            raw = get(url, binary=True)
            with tempfile.TemporaryDirectory() as tmp:
                src = Path(tmp) / ("in" + (Path(url.split("?")[0]).suffix or ".img"))
                src.write_bytes(raw)
                dst = AVATARS / name
                if not shrink(src, dst):
                    dst.write_bytes(raw)  # no resizer: keep the original
        except Exception as e:  # noqa: BLE001
            print(f"  avatar failed {url}: {e}", file=sys.stderr)
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(fetch, jobs.items()))
    # Drop links to photos that failed to download.
    for ev in events:
        for p in ev.get("people", []):
            if p["avatar"] and not (PUBLIC / p["avatar"]).exists():
                p["avatar"] = None
    print(f"avatars: {len(jobs)} downloaded, {len(list(AVATARS.iterdir()))} on disk")


def number_events(events):
    """Give every event a small number that never changes; share codes refer to talks by it.
    ids.json only ever grows, so codes stay valid when talks are added, moved or cancelled."""
    ids = json.loads(IDS.read_text()) if IDS.exists() else []
    seen = {x: i for i, x in enumerate(ids)}
    out = []
    for e in events:
        if e["id"] not in seen:
            seen[e["id"]] = len(ids)
            ids.append(e["id"])
        out.append({"id": e["id"], "n": seen[e["id"]], **{k: v for k, v in e.items() if k not in ("id", "n")}})
    IDS.write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in ids) + "\n]\n")
    return out


def main():
    print("fetching overview…")
    events = parse_index(get(INDEX))
    print(f"{len(events)} events in overview")
    if not events:
        # The Fahrplan's markup changed (it did in Dec 2026). Fail loudly instead of publishing an empty schedule.
        sys.exit("error: no talks found in the Fahrplan overview; the page layout probably changed, see parse_index()")

    failed = []

    def enrich(ev):
        time.sleep(0.2)
        try:
            ev.update(parse_event(get(ev["url"])))
        except Exception as e:  # noqa: BLE001
            failed.append(ev["url"])
            print(f"  failed {ev['url']}: {e}", file=sys.stderr)
        return ev

    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        for i, _ in enumerate(pool.map(enrich, events), 1):
            if i % 25 == 0:
                print(f"  {i}/{len(events)}")

    # A few flaky pages are fine (the talk keeps its overview data), many mean the event page changed or the site is down.
    if len(failed) > max(3, len(events) * 0.05):
        sys.exit(f"error: {len(failed)} of {len(events)} event pages failed; refusing to write a degraded schedule")

    print("fetching hub recording status…")
    recorded = {"1": hub_slugs(get(HUB_SCHEDULE + "recorded:1/")), "0": hub_slugs(get(HUB_SCHEDULE + "recorded:0/"))}
    known = {e["id"] for e in events}
    day_dates = {}
    for e in events:
        d = e["start"][:10] if int(e["start"][11:13]) >= 6 else None
        if d and (e["day"] not in day_dates or d < day_dates[e["day"]][:10]):
            day_dates[e["day"]] = d + "T00:00:00+01:00"
    extra = sorted((recorded["1"] | recorded["0"]) - known)
    print(f"{len(extra)} hub-only events")
    skipped = []
    for slug in extra:
        time.sleep(0.2)
        ev = parse_hub_event(slug, get(f"{HUB}/congress/2026/hub/de/event/{slug}/"), day_dates)
        if ev:
            events.append(ev)
        else:
            skipped.append(slug)
            print(f"  skipped hub event {slug}", file=sys.stderr)
    if len(skipped) > max(2, len(extra) * 0.2):
        sys.exit(f"error: {len(skipped)} of {len(extra)} hub events could not be parsed; the hub layout probably changed, see parse_hub_event()")
    for e in events:
        e["recorded"] = True if e["id"] in recorded["1"] else False if e["id"] in recorded["0"] else None

    save_avatars(events)
    events.sort(key=lambda e: (e["start"], e["room"]))
    events = number_events(events)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        before = len(json.loads(OUT.read_text()).get("events", []))
        if len(events) < before * 0.8 and "--force" not in sys.argv:
            sys.exit(f"error: only {len(events)} talks, {before} before; refusing to overwrite. Run with --force if that is real.")
    head = {
        "conference": "40C3",
        "source": INDEX,
        "hub": HUB_SCHEDULE,
        "fetched": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    # One event per line keeps diffs between scrapes readable.
    lines = ",\n".join(json.dumps(e, ensure_ascii=False) for e in events)
    OUT.write_text(json.dumps(head, ensure_ascii=False)[:-1] + ',"events":[\n' + lines + "\n]}\n")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
