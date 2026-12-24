// Telas e navegação.
import * as DB from './db.js';
import { D, get } from './db.js';
import * as C from './calc.js';
import * as F from './forms.js';
import { parseNum, esc, today, $, $$, icon, num, money, fDate, fShort, fLong, fMonth, fMon, fRel, DOW, plural, toast, fail, sheet, ask, form, bars, meter } from './ui.js';
import { buildIcs } from './calendar.js';

const S = { tab: 'hoje', day: today(), cal: C.monthStart(today()), agenda: 'comp', compras: 'mercado', money: 'mes', year: +today().slice(0, 4), month: C.monthStart(today()), kind: '', q: '' };
const TABS = [['hoje', 'Hoje', 'home'], ['agenda', 'Agenda', 'cal'], ['dinheiro', 'Dinheiro', 'wallet'], ['compras', 'Compras', 'cart']];
const KI = { conta: 'wallet', documento: 'doc', seguro: 'shield', garantia: 'shield', outro: 'flag' };
const cap = s => s[0].toUpperCase() + s.slice(1);
const btn = (a, t, c = '') => `<button type="button" class="btn ${c}" data-a="${esc(a)}">${esc(t)}</button>`;
const sec = (t, body, link = '') => `<section><div class="sech"><h2>${esc(t)}</h2>${link}</div>${body}</section>`;
const link = (a, t) => `<button type="button" class="link" data-a="${esc(a)}">${esc(t)}</button>`;
const empty = (t, a, l) => `<div class="empty"><p>${esc(t)}</p>${a ? btn(a, l, 'ghost') : ''}</div>`;
const seg = (key, opts) => `<div class="seg" role="group">${opts.map(([k, l, n]) => `<button type="button" data-a="seg:${key}:${k}" aria-pressed="${S[key] === k}">${l}${n ? ` <b>${n}</b>` : ''}</button>`).join('')}</div>`;

/* ---------- Linhas ---------- */
const eventRow = (e, d, showDay) => { const ok = C.isDone(e, d); return `<div class="row ${ok ? 'ok' : ''}"><button type="button" class="tick" role="checkbox" aria-checked="${ok}" data-a="done:${e.id}:${d}" aria-label="Concluir ${esc(e.title)}">${icon('check')}</button><button type="button" class="grow" data-a="event:${e.id}:${d}"><b>${esc(e.title)}</b><small>${[showDay && fRel(d), e.time || (showDay ? '' : 'Dia todo'), e.place].filter(Boolean).map(esc).join(', ')}</small>${e.prep && !ok ? `<small class="prep">Preparar: ${esc(e.prep)}</small>` : ''}</button></div>`; };
const dueRow = d => { const s = C.dueState(d, today()); return `<div class="row due ${{ ok: 'far', done: 'ok' }[s.level] || s.level}"><button type="button" class="grow" data-a="due:${d.id}"><b>${esc(d.name)}</b><small><em>${s.text}</em>${s.n > 1 || s.n < 0 ? ', ' + fShort(d.date) : ''}${d.repeat ? ', ' + F.repeatText(d.repeat).toLowerCase() : ''}</small></button>${d.amount ? `<span class="val">${money(d.amount)}</span>` : ''}<button type="button" class="mini" data-a="settle:${d.id}">${{ documento: 'Renovei', garantia: 'Encerrar' }[d.kind] || 'Paguei'}</button></div>`; };

/* ---------- Régua dos próximos dias ---------- */
function ruler() {
  const t = today(), dues = new Map();
  for (const d of D.dues) for (const x of C.dueDates(d, C.addDays(t, 20))) dues.set(x, (dues.get(x) || 0) + 1);
  return `<div class="ruler" role="list" aria-label="Próximos 21 dias">${Array.from({ length: 21 }, (_, i) => { const d = C.addDays(t, i), e = C.eventsOn(D.events, d).length, v = dues.get(d) || 0; return `<button type="button" role="listitem" class="${i ? '' : 'now'}" data-a="day:${d}" aria-label="${esc(`${fLong(d)}: ${plural(e, 'compromisso', 'compromissos')}, ${plural(v, 'vencimento', 'vencimentos')}`)}"><span class="stack">${'<i class="d"></i>'.repeat(Math.min(v, 3))}${'<i></i>'.repeat(Math.min(e, 4))}</span><b>${+d.slice(8)}</b><small>${i ? DOW[C.dow(d)] : 'hoje'}</small></button>`; }).join('')}</div><p class="key"><span><i></i>compromisso</span><span><i class="d"></i>vencimento</span></p>`;
}

const V = {};
V.hoje = () => {
  const t = today(), m = C.month(D, t, t), open = C.openDues(D.dues), late = open.filter(d => C.dueState(d, t).level === 'late'), soon = open.filter(d => C.dueState(d, t).level === 'soon');
  const miss = C.missed(D.events, t), ev = C.eventsOn(D.events, t), tm = C.addDays(t, 1), ev2 = C.eventsOn(D.events, tm), list = D.market.filter(i => !i.ok), ready = D.wishes.filter(w => !w.bought && !w.dropped && w.think && w.think <= t);
  const total = DB.TYPES.reduce((n, k) => n + D[k].length, 0), oldest = total ? Math.min(...DB.TYPES.flatMap(k => D[k].map(r => r.createdAt))) : Date.now(), nag = total > 5 && Date.now() - (D.settings.lastBackup || oldest) > 14 * 864e5;
  const body = !total ? `<section class="start"><h2>Comece pelo que mais escapa</h2><p>Cadastre uma coisa de cada vez. O app junta tudo nesta tela.</p>${[['add:conta', 'wallet', 'Uma conta que vence todo mês'], ['add:documento', 'doc', 'A validade de um documento'], ['add:evento', 'cal', 'Um compromisso marcado'], ['limit', 'flag', 'Quanto posso gastar no mês']].map(([a, i, l]) => `<button type="button" data-a="${a}">${icon(i)}<span>${l}</span>${icon('right')}</button>`).join('')}</section>`
    : `${late.length || miss.length ? sec('Resolver agora', `<div class="list">${late.map(dueRow).join('')}${miss.map(e => eventRow(e, e.date, true)).join('')}</div>`) : ''}
    ${sec('Compromissos de hoje', ev.length ? `<div class="list">${ev.map(e => eventRow(e, t)).join('')}</div>` : '<p class="hint">Nada marcado para hoje.</p>', link('add:evento', 'Adicionar'))}
    ${ev2.length ? sec('Amanhã', `<div class="list">${ev2.map(e => eventRow(e, tm)).join('')}</div>`) : ''}
    ${soon.length ? sec('Vence em breve', `<div class="list">${soon.slice(0, 6).map(dueRow).join('')}</div>`, soon.length > 6 ? link('goto:agenda:venc', `Ver todos (${soon.length})`) : '') : ''}
    <section class="duo"><button type="button" class="tile" data-a="goto:dinheiro"><small>${m.left < 0 ? 'Passou do limite do mês em' : 'Ainda pode gastar'}</small><b class="${m.left < 0 ? 'neg' : ''}">${m.base || m.spent || m.toPay ? money(Math.abs(m.left)) : 'Definir'}</b><small>${m.perDay ? money(m.perDay) + ' por dia até o fim do mês' : m.base ? 'neste mês' : 'Informe um limite ou uma entrada'}</small></button>
    <button type="button" class="tile" data-a="goto:compras:mercado"><small>Lista de mercado</small><b>${list.length ? plural(list.length, 'item', 'itens') : 'Vazia'}</b><small>${esc(list.slice(0, 3).map(i => i.name).join(', ')) || 'Nada para comprar'}</small></button></section>
    ${ready.length ? sec('Já pensou o bastante?', `<div class="list">${ready.map(w => `<div class="row"><button type="button" class="grow" data-a="wish:${w.id}"><b>${esc(w.name)}</b><small>O prazo para pensar terminou. Ainda quer?</small></button></div>`).join('')}</div>`) : ''}
    ${nag ? `<div class="note"><p><b>Faça um backup.</b> Seus dados existem só neste aparelho.</p>${btn('backup', 'Salvar backup', 'ghost')}</div>` : ''}`;
  return { title: cap(fLong(t)), hero: ruler(), body };
};

V.agenda = () => {
  const t = today(), late = C.openDues(D.dues).filter(d => C.dueState(d, t).level === 'late').length;
  const hero = seg('agenda', [['comp', 'Compromissos'], ['venc', 'Vencimentos', late]]);
  if (S.agenda === 'venc') {
    const all = C.openDues(D.dues).filter(d => !S.kind || d.kind === S.kind), st = d => C.dueState(d, t), g = (a, b) => all.filter(d => st(d).n >= a && st(d).n <= b), closed = D.dues.filter(d => d.closed && (!S.kind || d.kind === S.kind));
    const group = (n, l) => (l.length ? sec(n, `<div class="list">${l.map(dueRow).join('')}</div>`) : '');
    return { title: 'Agenda', hero, body: `${D.dues.length ? `<div class="filters">${[['', 'Todos'], ...Object.entries(F.KIND)].map(([k, l]) => `<button type="button" data-a="kind:${k}" aria-pressed="${S.kind === k}">${l}</button>`).join('')}</div>` : ''}
      ${all.length ? group('Vencidos ou hoje', g(-1e6, 0)) + group('Próximos 7 dias', g(1, 7)) + group('Até 30 dias', g(8, 30)) + group('Mais adiante', g(31, 1e6)) : empty(D.dues.length ? 'Nada em aberto aqui.' : 'Contas, CNH, seguro do carro, garantia da geladeira: tudo que tem data fica aqui.', 'add:conta', 'Adicionar vencimento')}${all.length ? btn('add:' + (S.kind === 'documento' ? 'documento' : 'conta'), 'Adicionar vencimento', 'ghost') : ''}
      ${closed.length ? `<details><summary>Encerrados (${closed.length})</summary><div class="list">${closed.map(d => `<div class="row ok"><button type="button" class="grow" data-a="due:${d.id}"><b>${esc(d.name)}</b><small>${fDate(d.date)}</small></button></div>`).join('')}</div></details>` : ''}` };
  }
  const first = S.cal, last = C.monthEnd(first), dues = new Set(D.dues.flatMap(d => C.dueDates(d, last))), cells = [];
  for (let d = first; d <= last; d = C.addDays(d, 1)) { const e = C.eventsOn(D.events, d).length; cells.push(`<button type="button" data-a="pick:${d}" class="${d === t ? 'now' : ''}" aria-pressed="${d === S.day}" aria-label="${esc(fLong(d))}, ${plural(e, 'compromisso', 'compromissos')}${dues.has(d) ? ', tem vencimento' : ''}">${+d.slice(8)}<span>${e ? '<i></i>' : ''}${dues.has(d) ? '<i class="d"></i>' : ''}</span></button>`); }
  const ev = C.eventsOn(D.events, S.day), dd = D.dues.filter(d => C.dueDates(d, S.day).includes(S.day)), next = C.upcoming(D.events, C.addDays(t, 1), 60).filter((x, i, l) => !C.isDone(x.e, x.d) && l.findIndex(y => y.e === x.e && !C.isDone(y.e, y.d)) === i).slice(0, 8); // de cada repetido, só a próxima vez
  return { title: 'Agenda', hero, body: `<div class="cal"><div class="monthnav"><button type="button" class="ib" data-a="cal:-1" aria-label="Mês anterior">${icon('left')}</button><h2>${fMonth(first)}</h2><button type="button" class="ib" data-a="cal:1" aria-label="Próximo mês">${icon('right')}</button></div><div class="grid7 dows">${[1, 2, 3, 4, 5, 6, 0].map(d => `<span>${DOW[d]}</span>`).join('')}</div><div class="grid7">${'<span></span>'.repeat((C.dow(first) + 6) % 7)}${cells.join('')}</div></div>
    ${sec(S.day === t ? 'Hoje' : cap(fLong(S.day)), ev.length || dd.length ? `<div class="list">${ev.map(e => eventRow(e, S.day)).join('')}${dd.map(d => (d.date === S.day ? dueRow(d) : `<div class="row"><button type="button" class="grow" data-a="due:${d.id}"><b>${esc(d.name)}</b><small>Vencimento previsto</small></button>${d.amount ? `<span class="val">${money(d.amount)}</span>` : ''}</div>`)).join('')}</div>` : '<p class="hint">Dia livre.</p>', link('addon:' + S.day, 'Adicionar'))}
    ${next.length ? sec('Próximos', `<div class="list">${next.map(x => eventRow(x.e, x.d, true)).join('')}</div>`) : ''}` };
};

const moneySeg = () => seg('money', [['mes', 'Mês'], ['ano', 'Ano todo'], ['bancos', 'Bancos']]);
const total = l => C.sum(l.map(x => x.amount));
function yearView() {
  const t = today(), now = C.monthStart(t);
  const rows = Array.from({ length: 12 }, (_, i) => {
    const m = `${S.year}-${String(i + 1).padStart(2, '0')}-01`, tx = C.inMonth(D.tx, m), out = tx.filter(x => x.kind === 'saida');
    const bills = m < now ? 0 : C.sum(C.month(D, m, t).bills.filter(b => !b.due.card).map(b => b.due.amount || 0));
    const banks = {}; for (const x of out) if (x.bank || x.parts) banks[x.bank || 'Sem banco'] = (banks[x.bank || 'Sem banco'] || 0) + x.amount;
    return { m, out: total(out) + bills, inn: total(tx.filter(x => x.kind === 'entrada')), banks };
  });
  return { title: 'Dinheiro', hero: moneySeg() + `<div class="monthnav"><button type="button" class="ib" data-a="year:-1" aria-label="Ano anterior">${icon('left')}</button><strong>${S.year}</strong><button type="button" class="ib" data-a="year:1" aria-label="Próximo ano">${icon('right')}</button></div>`,
    body: `<section class="slip"><small>Gastos e contas de ${S.year}</small><p class="big">${money(C.sum(rows.map(r => r.out)))}</p></section>
    <div class="list">${rows.map(r => `<div class="row"><button type="button" class="grow" data-a="openmonth:${r.m}"><b>${cap(fMonth(r.m))}</b><small>${[r.inn && 'entra ' + money(r.inn), ...Object.entries(r.banks).map(([b, v]) => esc(b) + ' ' + money(v))].filter(Boolean).join(' · ')}</small></button><span class="val">${money(r.out)}</span></div>`).join('')}</div>
    <p class="hint">Toque em um mês para ver os detalhes. Contas fixas sem valor e faturas marcadas como “lanço uma a uma” não entram na soma das contas.</p>` };
}
function bankView() {
  const t = today(), now = C.monthStart(t), names = F.bankNames(), saved = D.settings.banks || {};
  const mine = b => D.tx.filter(x => x.kind === 'saida' && (x.bank || null) === b && (x.bank || x.parts));
  const card = (b, label) => { const l = mine(b), left = l.filter(x => x.parts && x.date >= now); return `<section class="slip"><small>${esc(label)}</small><div class="lines">${b ? `<div><span>Saldo</span><i></i><b>${saved[b] == null ? 'não informado' : money(saved[b])}</b></div>` : ''}<div><span>Lançado neste mês</span><i></i><b>${money(total(C.inMonth(l, now)))}</b></div><div class="tot"><span>Parcelas a partir deste mês</span><i></i><b>${money(total(left))}</b></div></div>${b ? `<button type="button" class="btn ghost wide" data-a="bank:${encodeURIComponent(b)}">Atualizar saldo</button>` : '<p class="hint">Abra um lançamento em Mês e informe o banco.</p>'}</section>`; };
  return { title: 'Dinheiro', hero: moneySeg(), body: `${names.map(b => card(b, b)).join('')}${mine(null).length ? card(null, 'Sem banco') : ''}${btn('bank:', 'Adicionar banco')}<p class="hint">O saldo é o que você informar. Ele não muda sozinho.</p>` };
}
V.dinheiro = () => {
  if (S.money === 'ano') return yearView();
  if (S.money === 'bancos') return bankView();
  const t = today(), m = C.month(D, S.month, t), now = S.month === C.monthStart(t), past = C.monthEnd(S.month) < t, limits = D.settings.cats || {};
  const line = (l, v, c = '') => `<div class="${c}"><span>${l}</span><i></i><b>${v}</b></div>`;
  const cats = [...new Set([...m.cats.keys(), ...Object.keys(limits).filter(k => limits[k])])].map(k => [k, m.cats.get(k) || 0, limits[k] || 0]).sort((a, b) => b[1] - a[1]), top = Math.max(1, ...cats.map(c => c[1]));
  const six = Array.from({ length: 6 }, (_, i) => { const x = C.addMonths(S.month, i - 5), l = C.inMonth(D.tx, x).filter(k => k.kind === 'saida'); return { label: fMon(x), tip: fMonth(x), value: D.tx.length && x <= C.monthStart(t) ? C.sum(l.map(k => k.amount)) : null }; });
  const q = S.q.toLowerCase(), list = m.list.filter(x => !q || `${x.desc || ''} ${x.cat} ${x.method || ''}`.toLowerCase().includes(q)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const head = past ? (m.balance < 0 ? 'Faltou no mês' : 'Sobrou no mês') : m.left < 0 ? 'Passa do previsto em' : now ? 'Ainda pode gastar' : 'Previsão de sobra', big = past ? m.balance : m.left;
  let day = '';
  return { title: 'Dinheiro', hero: moneySeg() + `<div class="monthnav"><button type="button" class="ib" data-a="month:-1" aria-label="Mês anterior">${icon('left')}</button><strong>${cap(fMonth(S.month))}</strong><button type="button" class="ib" data-a="month:1" aria-label="Próximo mês">${icon('right')}</button></div>`,
    body: `<section class="slip"><small>${head}</small><p class="big ${big < 0 ? 'neg' : ''}">${money(Math.abs(big))}</p>${m.perDay ? `<p class="hint">${money(m.perDay)} por dia, contando hoje</p>` : ''}<div class="lines">${past ? line('Entradas', money(m.income)) + line('Gastos', '− ' + money(m.spent)) : `${m.limit ? line('Limite do mês', money(m.limit)) : line('Entradas', money(m.income))}${line('Já gasto', '− ' + money(m.spent))}${line('Contas a pagar', '− ' + money(m.toPay))}${line(m.left < 0 ? 'Falta' : 'Sobra', money(Math.abs(m.left)), 'tot')}`}</div>
      ${!past && m.unknown ? `<p class="hint">${plural(m.unknown, 'conta sem valor ficou', 'contas sem valor ficaram')} fora desta soma.</p>` : ''}${m.limit && m.income ? `<p class="hint">Entradas do mês: ${money(m.income)}.</p>` : ''}
      <div class="row2">${btn('add:gasto', 'Lançar gasto')}${btn('add:entrada', 'Entrada', 'ghost')}</div>${btn('parts', 'Compra parcelada no cartão', 'ghost wide')}${link('limit', m.limit ? 'Mudar limites' : 'Definir limite do mês')}</section>
    ${m.bills.length ? sec('Contas do mês', `<div class="list">${m.bills.sort((a, b) => a.date.localeCompare(b.date)).map(b => (b.date === b.due.date ? dueRow(b.due) : `<div class="row"><button type="button" class="grow" data-a="due:${b.due.id}"><b>${esc(b.due.name)}</b><small>Previsto para ${fShort(b.date)}</small></button>${b.due.amount ? `<span class="val">${money(b.due.amount)}</span>` : ''}</div>`)).join('')}</div>`) : ''}
    ${cats.length ? sec('Por categoria', `<div class="cats">${cats.map(([k, v, l]) => `<div class="${l && v > l ? 'over' : ''}"><span>${esc(k)}</span><b>${money(v)}${l ? ` <small>de ${money(l)}</small>` : ''}</b>${meter(l ? v / l : v / top, k)}${l && v > l ? `<small>Passou ${money(v - l)}</small>` : ''}</div>`).join('')}</div>`) : ''}
    ${six.some(x => x.value) ? sec('Gastos em 6 meses', bars(six, { title: 'Toque numa coluna', fmt: money, goal: D.settings.limit || 0 })) : ''}
    ${sec('Lançamentos', m.list.length ? `<input type="search" id="q" placeholder="Buscar neste mês" aria-label="Buscar neste mês" value="${esc(S.q)}"><div class="list">${list.map(x => { const h = x.date !== day ? `<h3>${fRel(x.date)}</h3>` : ''; day = x.date; return `${h}<div class="row"><button type="button" class="grow" data-a="tx:${x.id}"><b>${esc(x.desc || x.cat)}</b><small>${[x.desc && x.cat, x.method, x.bank, x.parts && `parcela ${x.part} de ${x.parts}`].filter(Boolean).map(esc).join(', ')}</small></button><span class="val ${x.kind === 'entrada' ? 'in' : ''}">${x.kind === 'entrada' ? '+ ' : ''}${money(x.amount)}</span></div>`; }).join('') || '<p class="hint">Nada encontrado.</p>'}</div>${link('csv', 'Baixar o mês em planilha (CSV)')}` : '<p class="hint">Nenhum lançamento neste mês.</p>')}` };
};

V.compras = () => {
  const t = today(), left = D.market.filter(i => !i.ok).length, hero = seg('compras', [['mercado', 'Mercado', left], ['repor', 'Reposição'], ['planos', 'Planejadas']]);
  if (S.compras === 'repor') {
    const l = D.stock.map(p => ({ p, r: C.restock(p, t) })).sort((a, b) => !!a.p.paused - !!b.p.paused || a.r.n - b.r.n);
    return { title: 'Compras', hero, body: `${l.length ? `<div class="list">${l.map(({ p, r }) => `<div class="row stock ${r.low && !p.paused ? 'soon' : ''}"><button type="button" class="grow" data-a="stock:${p.id}"><b>${esc(p.name)}</b><small>${p.paused ? 'Pausado' : r.n < 0 ? 'Deve ter acabado em ' + fShort(r.end) : r.n === 0 ? 'Deve acabar hoje' : `Dura até ${fShort(r.end)}, ${plural(r.n, 'dia', 'dias')}`}</small>${meter(r.left, 'Quanto ainda resta')}</button><button type="button" class="mini" data-a="out:${p.id}">Acabou</button><button type="button" class="mini" data-a="bought:${p.id}">Comprei</button></div>`).join('')}</div>` : empty('Cadastre o que sempre acaba: café, shampoo, ração. O app calcula quando repor e põe na lista de mercado.', 'add:repor', 'Adicionar produto')}${l.length ? btn('add:repor', 'Adicionar produto', 'ghost') : ''}` };
  }
  if (S.compras === 'planos') {
    const l = D.wishes.filter(w => !w.bought && !w.dropped).sort((a, b) => a.prio - b.prio || (a.by || '9').localeCompare(b.by || '9')), old = D.wishes.filter(w => w.bought || w.dropped), pl = l.map(w => C.wishPlan(w, t)), per = C.sum(pl.map(p => p.perMonth));
    return { title: 'Compras', hero, body: `${per ? `<p class="lead">Para cumprir os prazos, guarde <b>${money(per)}</b> por mês.</p>` : ''}${l.length ? `<div class="list">${l.map((w, i) => { const p = pl[i]; return `<div class="row"><button type="button" class="grow" data-a="wish:${w.id}"><b>${esc(w.name)}</b><small>${[F.prioText(w.prio), p.wait ? `pensar por mais ${plural(p.wait, 'dia', 'dias')}` : '', w.by && 'até ' + fShort(w.by)].filter(Boolean).join(', ')}</small>${p.target ? meter(p.ratio, 'Guardado') + `<small>${money(p.saved)} de ${money(p.target)}</small>` : ''}</button></div>`; }).join('')}</div>` : empty('Compare preços, veja quanto guardar por mês e dê um tempo antes de gastar.', 'add:plano', 'Planejar compra')}${l.length ? btn('add:plano', 'Planejar outra compra', 'ghost') : ''}
      ${old.length ? `<details><summary>Compradas e desistências (${old.length})</summary><div class="list">${old.map(w => `<div class="row ok"><button type="button" class="grow" data-a="wish:${w.id}"><b>${esc(w.name)}</b><small>${w.bought ? `Comprada em ${fDate(w.boughtOn)}${w.paid ? ', ' + money(w.paid) : ''}` : 'Desistiu'}</small></button></div>`).join('')}</div></details>` : ''}` };
  }
  const est = C.sum(D.market.map(C.itemTotal)), got = D.market.filter(i => i.ok), noPrice = D.market.filter(i => !i.price).length;
  return { title: 'Compras', hero, body: `<form id="quick" class="quickadd"><input id="qi" type="text" placeholder="Ex.: 2 leite" aria-label="Novo item da lista" autocomplete="off" maxlength="60" enterkeyhint="done"><input id="qp" type="text" inputmode="decimal" placeholder="R$ cada" aria-label="Preço de cada um" style="flex:0 0 92px;width:92px"><button class="btn" aria-label="Adicionar">${icon('plus')}</button></form>
    ${D.market.length ? F.SECTORS.map(s => [s, D.market.filter(i => (F.SECTORS.includes(i.sector) ? i.sector : 'Outros') === s).sort((a, b) => !!a.ok - !!b.ok || a.name.localeCompare(b.name))]).filter(x => x[1].length).map(([s, l]) => `<section><h3>${s}</h3><div class="list">${l.map(i => `<div class="row ${i.ok ? 'ok' : ''}"><button type="button" class="tick" role="checkbox" aria-checked="${!!i.ok}" data-a="mk:${i.id}" aria-label="${esc(i.name)}">${icon('check')}</button><button type="button" class="grow" data-a="item:${i.id}"><b>${esc(i.name)}</b><small>${[(i.qty || 1) !== 1 && num(i.qty, 2) + ' unidades', i.stockId && 'reposição'].filter(Boolean).join(', ')}${i.price && (i.qty || 1) !== 1 ? `<small style="display:block">Total ${money(C.itemTotal(i))}</small>` : ''}</button><input type="text" inputmode="decimal" data-price="${i.id}" placeholder="R$" aria-label="Preço de ${esc(i.name)}" value="${i.price ? (i.price / 100).toFixed(2).replace('.', ',') : ''}" style="width:84px;flex:0 0 84px;text-align:right"></div>`).join('')}</div></section>`).join('')
      + `<section class="slip"><div class="lines">${est ? `<div><span>Marcados</span><i></i><b>${money(C.sum(got.map(C.itemTotal)))}</b></div><div class="tot"><span>Estimativa da lista</span><i></i><b>${money(est)}</b></div>` : ''}</div>${noPrice ? `<p class="hint">${plural(noPrice, 'item sem preço', 'itens sem preço')}. Informe no campo ao lado de cada um.</p>` : ''}<button type="button" class="btn wide" data-a="finish" ${got.length ? '' : 'disabled'}>${got.length ? `Fechar compra (${got.length})` : 'Marque o que já pegou'}</button></section>` : '<p class="hint center">Lista vazia. Escreva o primeiro item acima.</p>'}` };
};

/* ---------- Detalhes ---------- */
const facts = l => `<dl>${l.filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
function eventSheet(id, d) {
  const e = get('events', id);
  return sheet(e.title, `${facts([['Quando', cap(fLong(d)) + (e.time ? ', ' + e.time : '')], ['Local', e.place], ['Repete', F.repeatText(e.repeat) + (e.until ? ' até ' + fDate(e.until) : '')], ['Preparar', e.prep], ['Observação', e.note]])}<div class="row2">${btn(`done:${id}:${d}`, C.isDone(e, d) ? 'Marcar pendente' : 'Concluir')}${btn('editevent:' + id, 'Editar', 'ghost')}</div>${btn('icsevent:' + id, 'Pôr no Calendário do iPhone', 'ghost')}${e.repeat ? btn(`skip:${id}:${d}`, 'Pular só este dia', 'ghost') : ''}`);
}
async function dueSheet(id) {
  const d = get('dues', id), pays = D.payments.filter(p => p.dueId === id).sort((a, b) => b.createdAt - a.createdAt), ph = (await Promise.all((d.photos || []).map(DB.getPhoto))).filter(Boolean);
  sheet(d.name, `${facts([['Tipo', F.KIND[d.kind]], [d.closed ? 'Venceu em' : 'Vence em', `${fDate(d.date)} (${C.dueState(d, today()).text.toLowerCase()})`], ['Valor', d.amount && money(d.amount) + (d.vary ? ', varia' : '')], ['Repete', F.repeatText(d.repeat) + (d.until ? ' até ' + fDate(d.until) : '')], ['Custa por ano', d.repeat && d.amount && !d.until ? money(d.amount * ({ semanal: 52, quinzenal: 26 }[d.repeat] || 12 / C.STEP[d.repeat])) : ''], ['Guardado em', d.where], ['Fatura', d.card && 'não soma nos gastos'], ['Observação', d.note]])}
    ${ph.length ? `<div class="photos">${ph.map(p => `<figure><img src="${esc(p.data)}" alt="Foto guardada"></figure>`).join('')}</div>` : ''}<div class="row2">${d.closed ? '' : btn('settle:' + id, { documento: 'Renovei', garantia: 'Encerrar' }[d.kind] || 'Paguei')}${btn('editdue:' + id, 'Editar', 'ghost')}</div>${d.closed ? '' : btn('icsdue:' + id, 'Pôr no Calendário do iPhone', 'ghost')}
    ${pays.length ? `<h3>Histórico</h3><div class="list">${pays.slice(0, 24).map(p => `<div class="row"><div class="grow"><b>${d.kind === 'documento' ? 'Renovado' : 'Pago'} em ${fDate(p.paidOn)}</b><small>Vencimento ${fDate(p.due)}</small></div>${p.amount ? `<span class="val">${money(p.amount)}</span>` : ''}</div>`).join('')}</div>${btn('unpay:' + id, 'Desfazer o último', 'ghost')}` : ''}`);
}
function wishSheet(id) {
  const w = get('wishes', id), p = C.wishPlan(w, today()), open = !w.bought && !w.dropped;
  sheet(w.name, `${facts([['Prioridade', F.prioText(w.prio)], ['Meta', p.target && money(p.target) + (p.best ? `, em ${p.best.store}` : '')], ['Guardado', p.target && `${money(p.saved)}, faltam ${money(p.missing)}`], ['Quero até', w.by && fDate(w.by) + (p.late && open ? ' (prazo passou)' : '')], ['Por mês', open && p.perMonth && money(p.perMonth)], ['Pensar até', w.think && open && fDate(w.think)], ['Por quê', w.note]])}${p.target && open ? meter(p.ratio, 'Guardado') : ''}
    <h3>Preços pesquisados</h3>${(w.prices || []).length ? `<div class="list">${w.prices.map((x, i) => ({ x, i })).sort((a, b) => a.x.price - b.x.price).map(({ x, i }, n) => `<div class="row"><div class="grow"><b>${esc(x.store)}</b><small>${n ? 'mais ' + money(x.price - p.best.price) : 'melhor preço'}${x.date ? ', em ' + fShort(x.date) : ''}</small></div><span class="val">${money(x.price)}</span><button type="button" class="ib" data-a="dropprice:${id}:${i}" aria-label="Excluir preço">${icon('x')}</button></div>`).join('')}</div>` : '<p class="hint">Anote o preço em pelo menos duas lojas.</p>'}${open ? btn('price:' + id, 'Anotar preço', 'ghost') : ''}
    ${open ? `<div class="row2">${btn('buy:' + id, 'Comprei')}${btn('put:' + id, 'Guardei dinheiro', 'ghost')}</div><div class="row2">${btn('editwish:' + id, 'Editar', 'ghost')}${btn('drop:' + id, 'Desisti', 'ghost')}</div>` : `<div class="row2">${btn('reopen:' + id, 'Voltar aos planos', 'ghost')}${btn('editwish:' + id, 'Editar', 'ghost')}</div>`}`);
}
const addSheet = () => sheet('Adicionar', `<div class="adds">${[['evento', 'cal', 'Compromisso'], ['conta', 'bell', 'Vencimento'], ['gasto', 'wallet', 'Gasto'], ['entrada', 'plus', 'Entrada'], ['mercado', 'cart', 'Item de mercado'], ['repor', 'loop', 'Reposição'], ['plano', 'bag', 'Compra planejada']].map(([a, i, l]) => `<button type="button" data-a="add:${a}">${icon(i)}<span>${l}</span></button>`).join('')}</div>`);
const settings = () => sheet('Ajustes', `<h3>Gastos</h3>${btn('limit', 'Limites do mês e por categoria', 'ghost')}
  <h3>Avisos no iPhone</h3><p class="hint">Com o app fechado, quem avisa é o Calendário do iPhone. Envie tudo de uma vez ou um item por vez, pela tela do item. Enviar de novo pode duplicar, e o que mudar aqui não muda lá sozinho.</p>${btn('icsall', 'Enviar tudo ao Calendário', 'ghost')}
  <h3>Backup</h3><p class="hint">${D.settings.lastBackup ? 'Último em ' + new Date(D.settings.lastBackup).toLocaleDateString('pt-BR') + '.' : 'Nenhum backup feito ainda.'} O arquivo não tem senha: guarde em lugar seguro.</p><div class="row2">${btn('backup', 'Salvar backup')}<label class="btn ghost file">Restaurar<input type="file" id="imp" accept=".json,application/json"></label></div>
  <h3>Aparência</h3><div class="seg inpage" role="group">${[['', 'Automática'], ['light', 'Clara'], ['dark', 'Escura']].map(([k, l]) => `<button type="button" data-a="theme:${k}" aria-pressed="${(D.settings.theme || '') === k}">${l}</button>`).join('')}</div>
  <h3>Dados</h3><p class="hint">Tudo fica só neste aparelho. Nada é enviado pela internet.</p>${btn('wipe', 'Apagar tudo', 'danger ghost')}`);
const limitForm = () => form({ title: 'Limites', values: { limit: D.settings.limit, ...Object.fromEntries(F.CATS.map((c, i) => ['c' + i, D.settings.cats?.[c]])) }, fields: [{ k: 'limit', label: 'Quanto quero gastar no mês, no total', type: 'money', hint: 'Inclui as contas. Em branco, o app usa as entradas do mês.' }, { type: 'head', label: 'Por categoria', hint: 'Preencha só as que quer controlar.' }, ...F.CATS.map((c, i) => ({ k: 'c' + i, label: c, type: 'money' }))],
  onSave: async v => { await DB.saveSettings({ limit: v.limit, cats: Object.fromEntries(F.CATS.map((c, i) => [c, v['c' + i]]).filter(x => x[1])) }); toast('Limites salvos'); } });

/* ---------- Arquivos ---------- */
async function deliver(name, textOut, type) {
  const file = new File([textOut], name, { type }), ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  try {
    if (ios && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
    return true;
  } catch (e) { if (e.name !== 'AbortError') fail(e); return false; }
}
const ics = (ev, du) => (ev.length || du.length ? deliver('vida-em-dia.ics', buildIcs(ev, du), 'text/calendar') : toast('Nada para enviar ainda.'));
async function backup() { if (await deliver(`vida-em-dia-backup-${today()}.json`, JSON.stringify(await DB.exportAll()), 'application/json')) { await DB.saveSettings({ lastBackup: Date.now() }); toast('Backup gerado. Confira se o arquivo foi salvo.'); } }
function csv() {
  const cell = s => { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; // evita que um texto vire fórmula na planilha
  const rows = C.inMonth(D.tx, S.month).sort((a, b) => a.date.localeCompare(b.date)).map(x => [fDate(x.date), x.kind === 'entrada' ? 'Entrada' : 'Gasto', x.desc, x.cat, x.method, x.parts ? `${x.part}/${x.parts}` : ''].map(cell).join(';') + ';' + (x.kind === 'entrada' ? '' : '-') + (x.amount / 100).toFixed(2).replace('.', ','));
  return deliver(`gastos-${S.month.slice(0, 7)}.csv`, '\ufeff' + ['Data;Tipo;Descrição;Categoria;Forma;Parcela;Valor', ...rows].join('\r\n'), 'text/csv');
}
async function restore(file) {
  try {
    const o = JSON.parse(await file.text().then(x => x || '{}')), i = DB.checkBackup(o), has = DB.TYPES.some(k => D[k].length);
    if (await ask('Restaurar backup?', `O arquivo tem ${plural(i.records, 'registro', 'registros')}.${has ? ' Os dados atuais deste aparelho serão substituídos.' : ''}`, 'Restaurar', has)) { await DB.restore(o, true); theme(); $$('dialog[open]').forEach(d => d.close()); toast('Backup restaurado'); }
  } catch (e) { toast(e instanceof SyntaxError ? 'Este arquivo não é um backup válido.' : e.message, null, null, 6000); }
}

/* ---------- Ações ---------- */
const go = tab => { S.tab = tab; S.q = ''; render(); scrollTo(0, 0); };
const ADD = { evento: () => F.eventForm(null), conta: () => F.dueForm(null), documento: () => F.dueForm(null, { kind: 'documento' }), gasto: () => F.txForm(null, { kind: 'saida' }), entrada: () => F.txForm(null, { kind: 'entrada' }), repor: () => F.stockForm(null), plano: () => F.wishForm(null), mercado: () => { S.compras = 'mercado'; go('compras'); $('#qi')?.focus(); } };
const KEEP = new Set(['theme', 'backup', 'icsall', 'icsevent', 'icsdue', 'limit', 'wipe']); // ações que não fecham a janela aberta
const A = {
  parts: F.partsForm, bank: b => F.bankForm(b ? decodeURIComponent(b) : ''), year: n => { S.year += +n; render(); }, openmonth: m => { S.month = m; S.money = 'mes'; render(); scrollTo(0, 0); },
  tab: go, add: k => ADD[k](), plus: addSheet, settings, limit: limitForm, goto: (t, s) => { if (s) S[t] = s; go(t); }, seg: (k, v) => { S[k] = v; render(); scrollTo(0, 0); }, kind: k => { S.kind = k || ''; render(); },
  day: d => { S.day = d; S.cal = C.monthStart(d); S.agenda = 'comp'; go('agenda'); }, pick: d => { S.day = d; render(); }, cal: n => { S.cal = C.addMonths(S.cal, +n); S.day = S.cal === C.monthStart(today()) ? today() : S.cal; render(); }, month: n => { S.month = C.addMonths(S.month, +n); S.q = ''; render(); }, addon: d => F.eventForm(null, { date: d }),
  done: F.toggleEvent, event: eventSheet, editevent: id => F.eventForm(get('events', id)), skip: F.skipEvent, icsevent: id => ics([get('events', id)], []),
  due: dueSheet, settle: F.settle, editdue: id => F.dueForm(get('dues', id)), icsdue: id => ics([], [get('dues', id)]), unpay: F.undoPayment,
  tx: id => F.txForm(get('tx', id)), csv, mk: async id => { const i = get('market', id); await DB.save('market', { ...i, ok: !i.ok }); }, item: id => F.marketForm(get('market', id)), finish: F.finishMarket,
  stock: id => F.stockForm(get('stock', id)), out: F.ranOut, bought: F.bought, wish: wishSheet, editwish: id => F.wishForm(get('wishes', id)), price: F.priceForm, dropprice: F.dropPrice, put: F.saveMoney, buy: F.buyWish, drop: F.giveUp, reopen: F.reopenWish,
  icsall: () => ics(D.events.filter(e => (e.repeat ? !e.until || e.until >= today() : e.date >= today() && !C.isDone(e, e.date))), C.openDues(D.dues)), backup,
  theme: async k => { await DB.saveSettings({ theme: k || '' }); theme(); $$('[data-a^="theme:"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === 'theme:' + (k || ''))); },
  wipe: async () => { if (await ask('Apagar tudo?', 'Todos os registros deste aparelho serão apagados. Não dá para desfazer. Salve um backup antes.', 'Apagar tudo', true)) { await DB.wipe(); theme(); $$('dialog[open]').forEach(d => d.close()); go('hoje'); toast('Tudo apagado'); } },
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const [k, ...args] = b.dataset.a.split(':'), d = b.closest('dialog');
  if (d && !KEEP.has(k)) d.close();
  try { await A[k](...args); } catch (x) { fail(x); }
});
const cents = s => { const n = parseNum(s); return n > 0 && n < 1e8 ? Math.round(n * 100) : null; };
document.addEventListener('change', e => { const id = e.target.dataset?.price; if (!id) return; const i = get('market', id), price = cents(e.target.value); if (e.target.value.trim() && !price) return toast('Digite um preço válido.'); DB.save('market', { ...i, price }).catch(fail); });
document.addEventListener('submit', e => { if (e.target.id !== 'quick') return; e.preventDefault(); const v = $('#qi').value; F.quickItem(v, cents($('#qp').value)).then(() => { const p = $('#qp'); if (p) p.value = ''; const i = $('#qi'); if (i) { i.value = ''; i.focus(); } }).catch(fail); });
document.addEventListener('change', e => { if (e.target.id === 'imp' && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ''; } });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); const q = $('#q'); q.focus(); q.setSelectionRange(S.q.length, S.q.length); } });

/* ---------- Desenho ---------- */
function theme() { const t = D.settings.theme; if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
function render() {
  const v = V[S.tab](), typed = $('#qi')?.value || '', typedP = $('#qp')?.value || '', rx = $('.ruler')?.scrollLeft || 0, fx = $('.filters')?.scrollLeft || 0;
  $('#top').innerHTML = `<div class="topbar"><h1>${esc(v.title)}</h1><button type="button" class="ib" data-a="settings" aria-label="Ajustes">${icon('gear')}</button></div>${v.hero || ''}`;
  $('#main').innerHTML = v.body;
  if ($('#qi')) $('#qi').value = typed;
  if ($('#qp')) $('#qp').value = typedP;
  if ($('.ruler')) $('.ruler').scrollLeft = rx; if ($('.filters')) $('.filters').scrollLeft = fx;
  const tab = ([k, l, i]) => `<button type="button" data-a="tab:${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></button>`;
  $('#nav').innerHTML = `${TABS.slice(0, 2).map(tab).join('')}<button type="button" class="plus" data-a="plus" aria-label="Adicionar">${icon('plus')}</button>${TABS.slice(2).map(tab).join('')}`;
}
let lastDay = today();
const wake = () => { if (document.hidden) return; if (today() !== lastDay) { lastDay = today(); S.day = lastDay; S.cal = S.month = C.monthStart(lastDay); if (!$('dialog[open]')) render(); } F.syncStock().catch(fail); };
document.addEventListener('visibilitychange', wake); setInterval(wake, 60000);

async function boot() {
  try { await DB.open(); } catch (e) { console.error(e); $('#main').innerHTML = '<div class="note"><p><b>Não foi possível abrir seus dados.</b> Saia da navegação privada, feche outras janelas do app e abra de novo.</p></div>'; return; }
  theme(); DB.onChange(() => { render(); F.syncStock().catch(fail); }); render(); await F.syncStock();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    try {
      const reg = await navigator.serviceWorker.register('sw.js'), offer = w => toast('Nova versão disponível', 'Atualizar', () => w.postMessage('skip'), 60000);
      let had = !!navigator.serviceWorker.controller;
      if (reg.waiting && had) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
    } catch (e) { console.warn('Modo offline indisponível', e); }
  }
}
boot().catch(fail);
