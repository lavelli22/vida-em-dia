// Cálculos puros: não acessam a tela nem o banco, por isso podem ser testados no Node.
// Dinheiro é sempre um número inteiro de centavos. Datas são texto AAAA-MM-DD no fuso local.
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = t => new Date(t).toISOString().slice(0, 10);
export const addDays = (s, n) => fromUtc(utc(s) + n * 864e5);
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const dow = s => new Date(utc(s)).getUTCDay(); // 0 = domingo
export const monthStart = s => s.slice(0, 8) + '01';
export const addMonths = (s, n) => { const [y, m] = s.split('-').map(Number); return fromUtc(Date.UTC(y, m - 1 + n, 1)); };
export const monthEnd = s => addDays(addMonths(s, 1), -1);
export const sum = a => a.reduce((x, y) => x + y, 0);
export const cents = v => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 100));

/* ---------- Repetições ---------- */
export const STEP = { mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };
// Soma meses mantendo o dia original: 31/01 vira 28/02 e volta a 31/03.
export function stepMonths(s, n, day = +s.slice(8)) {
  const first = addMonths(s, n);
  return first.slice(0, 8) + pad(Math.min(day, +monthEnd(first).slice(8)));
}
export function nextDate(date, repeat, day) {
  if (repeat === 'semanal') return addDays(date, 7);
  if (repeat === 'quinzenal') return addDays(date, 14);
  return STEP[repeat] ? stepMonths(date, STEP[repeat], day) : null;
}
export function eventOn(e, d) {
  if (d < e.date || (e.until && d > e.until) || (e.skip || []).includes(d)) return false;
  if (d === e.date) return true;
  const n = diffDays(e.date, d);
  if (e.repeat === 'diario') return true;
  if (e.repeat === 'semanal') return n % 7 === 0;
  if (e.repeat === 'quinzenal') return n % 14 === 0;
  if (!STEP[e.repeat]) return false;
  const months = (+d.slice(0, 4) - +e.date.slice(0, 4)) * 12 + +d.slice(5, 7) - +e.date.slice(5, 7);
  return months % STEP[e.repeat] === 0 && d === stepMonths(e.date, months);
}
export const isDone = (e, d) => (e.done || []).includes(d);
export const eventsOn = (events, d) => events.filter(e => eventOn(e, d)).sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title));
export function upcoming(events, from, days) {
  const out = [];
  for (let i = 0; i < days; i++) { const d = addDays(from, i); for (const e of eventsOn(events, d)) out.push({ e, d }); }
  return out;
}
// Compromissos únicos que passaram sem ser marcados.
export const missed = (events, today, days = 14) => events.filter(e => !e.repeat && e.date < today && diffDays(e.date, today) <= days && !isDone(e, e.date));

/* ---------- Vencimentos ---------- */
export const DEFAULT_WARN = { conta: 5, documento: 60, seguro: 30, garantia: 30, outro: 7 };
export function dueState(due, today) {
  const n = diffDays(today, due.date);
  if (due.closed) return { n, level: 'done', text: 'Encerrado' };
  if (n < 0) return { n, level: 'late', text: n === -1 ? 'Venceu ontem' : `Venceu há ${-n} dias` };
  if (n === 0) return { n, level: 'late', text: 'Vence hoje' };
  const text = n === 1 ? 'Vence amanhã' : `Vence em ${n} dias`;
  return { n, level: n <= (due.warn ?? DEFAULT_WARN[due.kind] ?? 7) ? 'soon' : 'ok', text };
}
export const openDues = dues => dues.filter(d => !d.closed).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
// Datas de um vencimento ainda em aberto até o fim do período. As atrasadas também contam: ainda precisam ser pagas.
export function dueDates(due, to) {
  const out = [];
  let d = due.closed ? null : due.date, guard = 0;
  while (d && d <= to && !(due.until && d > due.until) && guard++ < 400) { out.push(d); d = nextDate(d, due.repeat, due.day); }
  return out;
}

/* ---------- Dinheiro ---------- */
export const inMonth = (tx, m) => tx.filter(t => t.date.slice(0, 7) === m.slice(0, 7));
export function month(D, m, today) {
  const list = inMonth(D.tx, m), out = list.filter(t => t.kind === 'saida'), inn = list.filter(t => t.kind === 'entrada');
  const spent = sum(out.map(t => t.amount)), income = sum(inn.map(t => t.amount));
  const cats = new Map();
  for (const t of out) cats.set(t.cat || 'Outros', (cats.get(t.cat || 'Outros') || 0) + t.amount);
  const end = monthEnd(m), start = monthStart(m), current = start === monthStart(today), past = end < today;
  // No mês atual, contas atrasadas de meses anteriores entram porque ainda vão sair do bolso.
  const bills = past ? [] : D.dues.filter(d => d.kind !== 'garantia' && d.kind !== 'documento').flatMap(d => dueDates(d, end).filter(x => current || x >= start).map(date => ({ due: d, date })));
  // Fatura de cartão com compras já lançadas não soma de novo.
  const toPay = sum(bills.filter(b => !b.due.card).map(b => b.due.amount || 0)), unknown = bills.filter(b => !b.due.amount && !b.due.card).length;
  const limit = D.settings?.limit || null, base = limit ?? income;
  const left = base - spent - toPay, days = current ? diffDays(today, end) + 1 : 0;
  return { list, spent, income, cats, bills, toPay, unknown, limit, base, left, days, perDay: days && left > 0 ? Math.floor(left / days) : 0, balance: income - spent };
}
// Divide em parcelas sem perder centavos: a diferença vai para as primeiras.
export function split(total, n) {
  const base = Math.floor(total / n), rest = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/* ---------- Compras ---------- */
export const itemTotal = i => (i.price ? Math.round(i.price * (i.qty || 1)) : 0);
export function restock(p, today) {
  const end = addDays(p.last, p.lasts), n = diffDays(today, end);
  return { end, n, left: Math.max(0, Math.min(1, n / p.lasts)), low: n <= (p.ahead ?? 5) };
}
// Produtos que devem entrar na lista agora: acabando, ainda fora da lista e sem adiamento.
export const toBuy = (stock, market, today) => stock.filter(p => !p.paused && restock(p, today).low && !(p.snooze && p.snooze > today) && !market.some(i => i.stockId === p.id));
export function wishPlan(w, today) {
  const prices = (w.prices || []).filter(p => p.price > 0).sort((a, b) => a.price - b.price);
  const best = prices[0] || null, target = best?.price || w.price || 0, saved = w.saved || 0, missing = Math.max(0, target - saved);
  const months = w.by ? Math.max(1, (+w.by.slice(0, 4) - +today.slice(0, 4)) * 12 + +w.by.slice(5, 7) - +today.slice(5, 7) + (w.by.slice(8) >= today.slice(8) ? 0 : -1)) : null;
  const wait = w.think ? diffDays(today, w.think) : 0;
  return { best, target, saved, missing, months, late: !!w.by && w.by < today, perMonth: months && missing ? Math.ceil(missing / months) : 0, wait: Math.max(0, wait), ratio: target ? Math.min(1, saved / target) : 0, spread: prices.length > 1 ? prices.at(-1).price - best.price : 0 };
}
