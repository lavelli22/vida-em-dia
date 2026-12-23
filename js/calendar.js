// Arquivo de Calendário (.ics): é ele que faz o iPhone avisar com o app fechado.
import { nextDate, STEP, DEFAULT_WARN } from './calc.js';
const text = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1');
// O padrão iCalendar limita cada linha a 75 bytes.
function fold(line) {
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 73) { out += '\r\n '; n = 1; } out += ch; n += b; }
  return out;
}
const flat = d => d.replace(/-/g, '');
const FREQ = { diario: 'FREQ=DAILY', semanal: 'FREQ=WEEKLY', quinzenal: 'FREQ=WEEKLY;INTERVAL=2', mensal: 'FREQ=MONTHLY', bimestral: 'FREQ=MONTHLY;INTERVAL=2', trimestral: 'FREQ=MONTHLY;INTERVAL=3', semestral: 'FREQ=MONTHLY;INTERVAL=6', anual: 'FREQ=YEARLY' };
// Uma regra mensal no dia 29, 30 ou 31 pularia os meses curtos: nesses casos vão datas separadas (até 12).
function series(date, repeat, until, day) {
  if (!repeat) return [{ date }];
  if (!STEP[repeat] || day <= 28) return [{ date, rule: FREQ[repeat] + (until ? `;UNTIL=${flat(until)}T235959` : '') }];
  const out = []; let d = date;
  for (let i = 0; i < 12 && d && !(until && d > until); i++) { out.push({ date: d }); d = nextDate(d, repeat, day); }
  return out;
}
function vevent({ id, date, rule, time, title, place, note, alarms, minutes, skip = [] }, stamp) {
  const h = (time || '09:00').replace(':', '') + '00';
  return ['BEGIN:VEVENT', `UID:${id}@vida-em-dia`, `DTSTAMP:${stamp}`, `DTSTART:${flat(date)}T${h}`, `DURATION:PT${minutes}M`, `SUMMARY:${text(title)}`,
    ...(rule ? ['RRULE:' + rule] : []), ...skip.map(d => `EXDATE:${flat(d)}T${h}`), ...(place ? ['LOCATION:' + text(place)] : []), ...(note ? ['DESCRIPTION:' + text(note)] : []),
    ...alarms.flatMap(a => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(title)}`, `TRIGGER:${a}`, 'END:VALARM']), 'END:VEVENT'];
}
export function buildIcs(events, dues, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vida em Dia//PT-BR', 'CALSCALE:GREGORIAN'];
  for (const e of events) for (const s of series(e.date, e.repeat, e.until, +e.date.slice(8))) {
    const m = e.remind ?? 60;
    L.push(...vevent({ id: `${e.id}-${flat(s.date)}`, ...s, time: e.time, title: e.title, place: e.place, note: [e.prep && 'Preparar: ' + e.prep, e.note].filter(Boolean).join('\n'), minutes: 60, skip: s.rule ? e.skip || [] : [], alarms: e.time ? [`-PT${m}M`] : ['PT0M'] }, stamp));
  }
  for (const d of dues) for (const s of series(d.date, d.repeat, d.until, d.day || +d.date.slice(8))) {
    const warn = d.warn ?? DEFAULT_WARN[d.kind] ?? 7;
    L.push(...vevent({ id: `${d.id}-${flat(s.date)}`, ...s, title: 'Vence: ' + d.name, minutes: 15, alarms: [...(warn ? [`-P${warn}D`] : []), 'PT0M'] }, stamp));
  }
  return [...L, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
