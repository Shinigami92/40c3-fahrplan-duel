import { m } from '../i18n';
import type { Talk } from './types';

const icsDate = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545: at most 75 octets per line */
function fold(line: string) {
  const enc = new TextEncoder();
  let out = '';
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (len + b > 74) {
      out += `${cur}\r\n `;
      cur = '';
      len = 1;
    }
    cur += ch;
    len += b;
  }
  return out + cur;
}

const describe = (e: Talk) =>
  `${e.speakers ? `${e.speakers}\n\n` : ''}${e.abstract}\n\n${e.track} · ${m.value.langName[e.language] ?? e.language}${e.recorded === false ? ` · ${m.value.ics.notRecorded}` : e.recorded ? ` · ${m.value.ics.recorded}` : ''}\n${e.url}`;

/** Planned talks with a reminder; optional ones as tentative events that don't block time. */
export function buildIcs(list: Talk[], optional: Talk[] = []) {
  const now = icsDate(new Date().toISOString());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//40C3 Fahrplan duel//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEsc(m.value.ics.calName)}`, 'X-WR-TIMEZONE:Europe/Berlin'];
  for (const e of list)
    L.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@40c3-fahrplan-duel`,
      `DTSTAMP:${now}`,
      `DTSTART:${icsDate(e.start)}`,
      `DTEND:${icsDate(e.end)}`,
      `SUMMARY:${icsEsc(e.title)}`,
      `LOCATION:${icsEsc(`40C3 · ${e.room}`)}`,
      `DESCRIPTION:${icsEsc(describe(e))}`,
      `URL:${e.url}`,
      `CATEGORIES:${icsEsc(e.track)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEsc(e.title)}`,
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT',
    );
  for (const e of optional)
    L.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@40c3-fahrplan-duel`,
      `DTSTAMP:${now}`,
      `DTSTART:${icsDate(e.start)}`,
      `DTEND:${icsDate(e.end)}`,
      `SUMMARY:${icsEsc(`${m.value.ics.optional}: ${e.title}`)}`,
      `LOCATION:${icsEsc(`40C3 · ${e.room}`)}`,
      `DESCRIPTION:${icsEsc(describe(e))}`,
      `URL:${e.url}`,
      `CATEGORIES:${icsEsc(e.track)}`,
      'STATUS:TENTATIVE',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  L.push('END:VCALENDAR');
  return `${L.map(fold).join('\r\n')}\r\n`;
}

export function gcal(e: Talk) {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${icsDate(e.start)}/${icsDate(e.end)}`,
    details: describe(e),
    location: `40C3 · ${e.room}`,
    ctz: 'Europe/Berlin',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function downloadFile(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
