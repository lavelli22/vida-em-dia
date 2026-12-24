// Formulários e ações que gravam. Cada ação oferece "Desfazer".
import { D, get, commit, save, saveSettings, remove, uid } from './db.js';
import { addDays, diffDays, nextDate, stepMonths, split, itemTotal, sum, toBuy, wishPlan, STEP } from './calc.js';
import { form, ask, sheet, toast, fail, today, esc, money, fDate, plural, $ } from './ui.js';

export const CATS = ['Mercado', 'Casa', 'Contas', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Roupas', 'Presentes', 'Assinaturas', 'Impostos', 'Outros'];
export const CATS_IN = ['Salário', 'Trabalho extra', 'Reembolso', 'Rendimento', 'Presente', 'Outros'];
export const PAY = ['Pix', 'Débito', 'Crédito', 'Dinheiro', 'Boleto', 'Transferência'];
export const SECTORS = ['Hortifruti', 'Carnes', 'Frios e laticínios', 'Padaria', 'Mercearia', 'Bebidas', 'Limpeza', 'Higiene', 'Farmácia', 'Pets', 'Outros'];
export const KIND = { conta: 'Conta', documento: 'Documento', seguro: 'Seguro', garantia: 'Garantia', outro: 'Outro' };
export const REPEAT = [['diario', 'Todo dia'], ['semanal', 'Toda semana'], ['quinzenal', 'A cada 2 semanas'], ['mensal', 'Todo mês'], ['bimestral', 'A cada 2 meses'], ['trimestral', 'A cada 3 meses'], ['semestral', 'A cada 6 meses'], ['anual', 'Todo ano']];
export const repeatText = r => REPEAT.find(x => x[0] === r)?.[1] || '';
const PRIO = [['1', 'Preciso'], ['2', 'Quero'], ['3', 'Um dia']];
export const prioText = p => PRIO.find(x => x[0] === String(p))?.[1] || '';

const GUESS = [['Hortifruti', 'alface tomate cebola alho batata banana maça maca laranja limao mamao cenoura fruta verdura abacate uva morango pepino couve brocolis'], ['Carnes', 'carne frango peixe linguica bife moida peito costela'], ['Frios e laticínios', 'leite queijo iogurte manteiga presunto requeijao ovo ovos margarina'], ['Padaria', 'pao bolo torrada'], ['Mercearia', 'arroz feijao macarrao oleo azeite acucar sal cafe farinha molho biscoito bolacha aveia atum milho chocolate'], ['Bebidas', 'agua suco refrigerante cerveja vinho cha'], ['Limpeza', 'detergente sabao amaciante desinfetante esponja alvejante lixo sanitaria multiuso'], ['Higiene', 'shampoo condicionador sabonete papel pasta creme desodorante fio absorvente cotonete escova'], ['Farmácia', 'remedio dipirona curativo vitamina protetor'], ['Pets', 'racao petisco areia']];
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function guessSector(name) {
  const words = plain(name).split(/\s+/), old = [...D.market, ...D.stock].find(i => plain(i.name) === plain(name));
  return old?.sector || GUESS.find(([, w]) => words.some(x => w.split(' ').some(k => plain(k) === x || plain(k) + 's' === x)))?.[0] || 'Outros';
}
const undoToast = (msg, undo) => toast(msg, 'Desfazer', () => undo().then(() => toast('Desfeito')).catch(fail));
const del = (type, id, what, msg) => async () => {
  if (!await ask(`Excluir ${what}?`, msg || 'Dá para desfazer logo em seguida.', 'Excluir', true)) return false;
  undoToast('Excluído', await remove(type, id)); return true;
};
const after = (v, all) => (v && all.date && v < all.date ? 'A data final vem antes da primeira.' : '');

/* ---------- Compromissos ---------- */
export function eventForm(rec, preset = {}) {
  form({ title: rec ? 'Editar compromisso' : 'Novo compromisso', values: rec || preset, onDelete: rec && del('events', rec.id, 'compromisso', rec.repeat ? 'Todas as repetições serão excluídas.' : ''), fields: [
    { k: 'title', label: 'O que é', type: 'text', required: true, ph: 'Ex.: Dentista' },
    { k: 'date', label: rec?.repeat ? 'Primeira data' : 'Data', type: 'date', required: true, def: today },
    { k: 'time', label: 'Hora', type: 'time' }, { k: 'place', label: 'Local', type: 'text' },
    { k: 'repeat', label: 'Repete', type: 'select', options: REPEAT, none: 'Não repete' },
    { k: 'until', label: 'Repete até', type: 'date', show: v => !!v.repeat, check: after },
    { k: 'prep', label: 'O que levar ou preparar', type: 'textarea', rows: 2, ph: 'Ex.: exames, documento, jejum de 8 horas' },
    { k: 'remind', label: 'Aviso no Calendário do iPhone', type: 'select', required: true, def: '60', options: [['0', 'Na hora'], ['30', '30 minutos antes'], ['60', '1 hora antes'], ['120', '2 horas antes'], ['1440', '1 dia antes']], hint: 'Vale quando você envia o compromisso para o Calendário.', show: v => !!v.time },
    { k: 'note', label: 'Observação', type: 'textarea', rows: 2 }],
  onSave: async v => { await save('events', { ...rec, ...v, remind: v.remind === null ? null : +v.remind }); toast('Compromisso salvo'); } });
}
export async function toggleEvent(id, d) {
  const e = get('events', id), was = (e.done || []).includes(d);
  const undo = await commit([['events', { ...e, done: was ? e.done.filter(x => x !== d) : [...(e.done || []), d] }]]);
  undoToast(was ? 'Voltou para pendente' : 'Concluído', undo);
}
export async function skipEvent(id, d) { const e = get('events', id); undoToast('Dia pulado', await commit([['events', { ...e, skip: [...(e.skip || []), d] }]])); }

/* ---------- Vencimentos ---------- */
export function dueForm(rec, preset = {}) {
  const paysMoney = v => ['conta', 'seguro', 'outro'].includes(v.kind);
  form({ title: rec ? 'Editar vencimento' : 'Novo vencimento', values: { ...(rec || preset), warn: rec?.warn ?? null }, onDelete: rec && del('dues', rec.id, 'vencimento', 'O histórico de pagamentos dele também sai. Os gastos já lançados continuam em Dinheiro.'), fields: [
    { k: 'kind', label: 'Tipo', type: 'chips', required: true, def: 'conta', options: Object.entries(KIND) },
    { k: 'name', label: 'Nome', type: 'text', required: true, ph: 'Ex.: Aluguel, IPVA, CNH, geladeira' },
    { k: 'date', label: rec?.repeat ? 'Próximo vencimento' : 'Vence em', type: 'date', required: true },
    { k: 'amount', label: 'Valor', type: 'money', show: paysMoney }, { k: 'vary', type: 'toggle', label: 'Valor', text: 'O valor muda a cada vez (luz, água)', show: v => paysMoney(v) && !!v.repeat },
    { k: 'repeat', label: 'Repete', type: 'select', options: REPEAT.slice(1), none: 'Não repete', show: paysMoney },
    { k: 'until', label: 'Última data', type: 'date', show: v => paysMoney(v) && !!v.repeat, check: after, hint: 'Útil para financiamento e parcelas.' },
    { k: 'cat', label: 'Categoria do gasto', type: 'select', options: CATS, none: 'Contas', show: paysMoney },
    { k: 'card', type: 'toggle', label: 'Fatura', text: 'É fatura de cartão e já lanço as compras uma a uma', show: v => v.kind === 'conta', hint: 'Evita somar o mesmo gasto duas vezes.' },
    { k: 'warn', label: 'Destacar com quantos dias de antecedência', type: 'number', int: true, max: 365, unit: 'dias', ph: 'automático', hint: 'Em branco: conta 5, seguro e garantia 30, documento 60.' },
    { k: 'where', label: 'Onde está guardado', type: 'text', ph: 'Ex.: pasta azul, gaveta', show: v => ['documento', 'seguro', 'garantia'].includes(v.kind), hint: 'Não anote números de documentos nem senhas.' },
    { k: 'photos', label: 'Foto da nota ou comprovante', type: 'photos', show: v => v.kind !== 'documento' }, { k: 'note', label: 'Observação', type: 'textarea', rows: 2 }],
  onSave: async v => {
    const moved = !rec || rec.date !== v.date || !rec.day;
    await save('dues', { ...rec, ...v, photos: v.photos || [], day: moved ? +v.date.slice(8) : rec.day, closed: rec && !moved ? rec.closed : false }); toast('Vencimento salvo');
  } });
}
const following = due => { const n = nextDate(due.date, due.repeat, due.day); return n && !(due.until && n > due.until) ? n : null; };
export function settle(id) {
  const due = get('dues', id);
  if (due.kind === 'documento') {
    return form({ title: 'Renovei: ' + due.name, saveLabel: 'Atualizar validade', fields: [{ k: 'date', label: 'Nova validade', type: 'date', required: true, check: v => (v <= due.date ? 'A nova validade precisa ser depois da anterior.' : '') }],
      onSave: async v => undoToast('Validade atualizada', await commit([['payments', { dueId: id, due: due.date, paidOn: today(), amount: null }], ['dues', { ...due, date: v.date, day: +v.date.slice(8) }]])) });
  }
  if (due.kind === 'garantia') return commit([['dues', { ...due, closed: true }]]).then(u => undoToast('Garantia encerrada', u)).catch(fail);
  const next = following(due);
  form({ title: 'Pagar: ' + due.name, saveLabel: 'Marcar como pago', intro: `<p class="hint">Vencimento ${fDate(due.date)}. ${next ? 'O próximo será em ' + fDate(next) + '.' : 'É o último.'}</p>`, values: { amount: due.amount }, fields: [
    { k: 'amount', label: 'Valor pago', type: 'money' }, { k: 'paidOn', label: 'Pago em', type: 'date', required: true, def: today },
    { k: 'reg', type: 'toggle', label: 'Gasto', text: 'Lançar em Dinheiro', def: !due.card }, { k: 'method', label: 'Forma de pagamento', type: 'select', options: PAY, show: v => v.reg }],
  onSave: async v => {
    const txId = v.reg && v.amount ? uid() : null, ops = [['payments', { dueId: id, due: due.date, paidOn: v.paidOn, amount: v.amount, prev: due.amount ?? null, txId }]];
    if (txId) ops.push(['tx', { id: txId, kind: 'saida', amount: v.amount, date: v.paidOn, desc: due.name, cat: due.cat || 'Contas', method: v.method }]);
    ops.push(['dues', { ...due, date: next || due.date, closed: !next, amount: due.vary && v.amount ? v.amount : due.amount }]);
    undoToast(next ? 'Pago. Próximo: ' + fDate(next) : 'Pago', await commit(ops));
  } });
}
export async function undoPayment(id) {
  const due = get('dues', id), p = D.payments.filter(x => x.dueId === id).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!p || !await ask('Desfazer o último pagamento?', `O vencimento volta para ${fDate(p.due)}${p.txId && get('tx', p.txId) ? ' e o gasto lançado sai de Dinheiro' : ''}.`, 'Desfazer pagamento')) return;
  const ops = [['dues', { ...due, date: p.due, day: STEP[due.repeat] ? due.day : +p.due.slice(8), closed: false, amount: p.amount !== null && due.vary ? p.prev ?? null : due.amount }], ['payments', null, p.id]];
  if (p.txId && get('tx', p.txId)) ops.push(['tx', null, p.txId]);
  await commit(ops); toast('Pagamento desfeito');
}

/* ---------- Dinheiro ---------- */
export function txForm(rec, preset = {}) {
  const v0 = rec || preset, isIn = v => v.kind === 'entrada';
  form({ title: rec ? 'Editar lançamento' : 'Novo lançamento', values: { ...v0, catIn: v0.kind === 'entrada' ? v0.cat : null, cat: v0.kind === 'entrada' ? null : v0.cat }, onDelete: rec && (() => delTx(rec)), fields: [
    { k: 'kind', label: 'Tipo', type: 'chips', required: true, def: 'saida', options: [['saida', 'Gasto'], ['entrada', 'Entrada']] },
    { k: 'amount', label: 'Valor', type: 'money', required: true, hint: rec ? '' : 'Em compra parcelada, digite o valor total.' },
    { k: 'desc', label: 'Descrição', type: 'text', ph: 'Ex.: padaria' },
    { k: 'cat', label: 'Categoria', type: 'select', options: CATS, def: 'Outros', required: true, show: v => !isIn(v) }, { k: 'catIn', label: 'Categoria', type: 'select', options: CATS_IN, def: 'Outros', required: true, show: isIn },
    { k: 'date', label: 'Data', type: 'date', required: true, def: today }, { k: 'method', label: 'Forma', type: 'select', options: PAY }, { k: 'bank', label: 'Banco ou cartão', type: 'text', ph: 'Ex.: Nubank' },
    ...(rec ? [] : [{ k: 'parts', label: 'Parcelas', type: 'number', int: true, min: 1, max: 72, ph: '1', show: v => !isIn(v), hint: 'Cada parcela entra no seu mês, começando na data acima.' }])],
  onSave: async v => {
    const n = v.parts || 1, base = { kind: v.kind, desc: v.desc, cat: isIn(v) ? v.catIn : v.cat, method: v.method, bank: bankName(v.bank) };
    if (n > v.amount) { toast('O valor é pequeno demais para tantas parcelas.'); return false; }
    if (rec) { await save('tx', { ...rec, ...base, amount: v.amount, date: v.date });
      const rest = rec.group ? D.tx.filter(x => x.group === rec.group && x.id !== rec.id) : [];
      if (rest.length) await commit(rest.map(x => ['tx', { ...x, bank: base.bank }]));
      return toast('Lançamento salvo'); }
    const group = n > 1 ? uid() : null;
    undoToast(n > 1 ? `${n} parcelas lançadas` : 'Lançado', await commit(split(v.amount, n).map((amount, i) => ['tx', { ...base, amount, date: i ? stepMonths(v.date, i, +v.date.slice(8)) : v.date, group, part: n > 1 ? i + 1 : null, parts: n > 1 ? n : null }])));
  } });
}
// Junta "nubank" e "Nubank" no mesmo banco.
export const bankNames = () => [...new Set([...Object.keys(D.settings.banks || {}), ...D.tx.map(t => t.bank).filter(Boolean)])].sort();
const bankName = s => { const t = (s || '').trim(); return bankNames().find(b => b.toLowerCase() === t.toLowerCase()) || t || null; };
// Compra que já está sendo paga: lança só as parcelas que faltam.
export function partsForm() {
  form({ title: 'Compra parcelada no cartão', values: {}, fields: [
    { k: 'desc', label: 'O que comprou', type: 'text', required: true, ph: 'Ex.: notebook' }, { k: 'bank', label: 'Banco ou cartão', type: 'text', required: true, ph: 'Ex.: Nubank' },
    { k: 'amount', label: 'Valor de cada parcela', type: 'money', required: true },
    { k: 'parts', label: 'Total de parcelas', type: 'number', int: true, required: true, min: 1, max: 72 },
    { k: 'part', label: 'Próxima parcela a pagar (número)', type: 'number', int: true, required: true, min: 1, max: 72, def: 1 },
    { k: 'date', label: 'Vencimento dessa parcela', type: 'date', required: true, def: today }],
  onSave: async v => {
    if (v.part > v.parts) { toast('A próxima parcela não pode passar do total.'); return false; }
    const group = uid(), bank = bankName(v.bank);
    undoToast('Parcelas lançadas', await commit(Array.from({ length: v.parts - v.part + 1 }, (_, i) => ['tx', { kind: 'saida', amount: v.amount, desc: v.desc, cat: 'Outros', method: 'Crédito', bank, date: i ? stepMonths(v.date, i, +v.date.slice(8)) : v.date, group, part: v.part + i, parts: v.parts }])));
  } });
}
export function bankForm(name) {
  form({ title: name ? 'Saldo: ' + name : 'Adicionar banco', values: { name, balance: D.settings.banks?.[name] }, fields: [
    ...(name ? [] : [{ k: 'name', label: 'Banco', type: 'text', required: true, ph: 'Ex.: Itaú' }]),
    { k: 'balance', label: 'Saldo que você tem hoje', type: 'money' }],
  onSave: async v => { await saveSettings({ banks: { ...D.settings.banks, [name || bankName(v.name)]: v.balance } }); toast('Banco salvo'); } });
}

function delTx(rec) {
  const all = rec.group ? D.tx.filter(t => t.group === rec.group) : [rec];
  return new Promise(ok => {
    let picked = null;
    const paid = D.payments.some(p => p.txId === rec.id) ? ' A conta ligada a ele continua marcada como paga.' : '';
    const d = sheet('Excluir lançamento?', `<p class="ask">${esc(rec.desc || rec.cat)}, ${money(rec.amount)}.${paid}</p><button class="btn danger" data-one>${all.length > 1 ? `Só a parcela ${rec.part}` : 'Excluir'}</button>${all.length > 1 ? `<button class="btn danger ghost" data-all>Todas as ${all.length} parcelas</button>` : ''}<button class="btn ghost" data-close>Cancelar</button>`, { onClose: async () => { if (!picked) return ok(false); try { undoToast('Excluído', await commit(picked.map(t => ['tx', null, t.id]))); ok(true); } catch (e) { fail(e); ok(false); } } });
    $('[data-one]', d).onclick = () => { picked = [rec]; d.close(); }; const a = $('[data-all]', d); if (a) a.onclick = () => { picked = all; d.close(); };
  });
}

/* ---------- Mercado e reposição ---------- */
export function marketForm(rec) {
  form({ title: 'Editar item', values: rec, onDelete: () => dropItem(rec.id).then(() => true), fields: [{ k: 'name', label: 'Item', type: 'text', required: true }, { k: 'qty', label: 'Quantidade', type: 'number', min: 0.01, max: 999 }, { k: 'price', label: 'Preço de cada um', type: 'money' }, { k: 'sector', label: 'Setor', type: 'select', options: SECTORS, required: true }],
    onSave: async v => { await save('market', { ...rec, ...v }); } });
}
// "2 leite" vira quantidade 2 e item leite.
export async function quickItem(textIn, price = null) {
  const m = textIn.trim().match(/^(\d{1,3}(?:[.,]\d{1,2})?)\s+(.+)$/), name = (m ? m[2] : textIn).trim();
  if (!name) return;
  const same = D.market.find(i => !i.ok && plain(i.name) === plain(name)), qty = m ? +m[1].replace(',', '.') || 1 : 1;
  if (same) { await save('market', { ...same, qty: Math.round(((same.qty || 1) + qty) * 100) / 100, price: price || same.price }); return toast('Quantidade somada ao item da lista'); }
  await save('market', { name, qty, price, sector: guessSector(name), ok: false });
}
export async function dropItem(id) {
  const i = get('market', id), p = i.stockId && get('stock', i.stockId), ops = [['market', null, id]];
  if (p) ops.push(['stock', { ...p, snooze: addDays(today(), 7) }]); // não volta para a lista no mesmo instante
  undoToast(p ? 'Tirado da lista por 7 dias' : 'Tirado da lista', await commit(ops));
}
const refill = (p, extra = {}) => ({ ...p, last: today(), snooze: null, ...extra });
export function finishMarket() {
  const got = D.market.filter(i => i.ok), total = sum(got.map(itemTotal));
  form({ title: 'Fechar compra', saveLabel: 'Fechar compra', intro: `<p class="hint">${plural(got.length, 'item marcado', 'itens marcados')}. O que não foi marcado continua na lista.</p>`, fields: [
    { k: 'amount', label: 'Total pago', type: 'money', def: total || null }, { k: 'reg', type: 'toggle', label: 'Gasto', text: 'Lançar em Dinheiro', def: true }, { k: 'desc', label: 'Onde comprou', type: 'text', show: v => v.reg }, { k: 'method', label: 'Forma de pagamento', type: 'select', options: PAY, show: v => v.reg }],
  onSave: async v => {
    const ops = got.map(i => ['market', null, i.id]), seen = new Set();
    for (const i of got) { const p = i.stockId && get('stock', i.stockId); if (p && !seen.has(p.id)) { seen.add(p.id); ops.push(['stock', refill(p, { price: i.price || p.price })]); } }
    if (v.reg && v.amount) ops.push(['tx', { kind: 'saida', amount: v.amount, date: today(), desc: v.desc || 'Compra de mercado', cat: 'Mercado', method: v.method }]);
    undoToast('Compra fechada', await commit(ops));
  } });
}
export function stockForm(rec) {
  form({ title: rec ? 'Editar produto' : 'Produto de reposição', values: rec || {}, onDelete: rec && del('stock', rec.id, 'produto'), fields: [
    { k: 'name', label: 'Produto', type: 'text', required: true, ph: 'Ex.: café, shampoo' }, { k: 'lasts', label: 'Quanto tempo costuma durar', type: 'number', int: true, min: 1, max: 1500, unit: 'dias', required: true, hint: 'Um palpite basta. Ao tocar em Acabou, o app corrige a duração.' },
    { k: 'last', label: 'Última compra', type: 'date', required: true, def: today, check: v => (v > today() ? 'Use uma data que já passou.' : '') },
    { k: 'ahead', label: 'Pôr na lista quantos dias antes de acabar', type: 'number', int: true, min: 0, max: 60, unit: 'dias', ph: 'automático', check: (v, all) => (v !== null && all.lasts && v >= all.lasts ? 'Precisa ser menor que a duração.' : '') },
    { k: 'qty', label: 'Quantidade por compra', type: 'number', min: 0.01, max: 999, ph: '1' }, { k: 'price', label: 'Preço de cada um', type: 'money' }, { k: 'sector', label: 'Setor', type: 'select', options: SECTORS, none: 'Descobrir pelo nome' }, { k: 'paused', type: 'toggle', label: 'Pausa', text: 'Pausar: não pôr na lista' }],
  onSave: async v => { await save('stock', { ...rec, ...v, ahead: v.ahead ?? Math.min(5, Math.floor(v.lasts / 3)), sector: v.sector || guessSector(v.name), snooze: null }); toast('Produto salvo'); } });
}
const toItem = p => ({ name: p.name, qty: p.qty || 1, price: p.price || null, sector: p.sector || 'Outros', ok: false, stockId: p.id });
let syncing = false;
// Põe na lista de mercado o que está acabando.
export async function syncStock() {
  if (syncing) return;
  const list = toBuy(D.stock, D.market, today());
  if (!list.length) return;
  syncing = true;
  try { await commit(list.map(p => ['market', toItem(p)])); } finally { syncing = false; }
}
export async function bought(id) {
  const p = get('stock', id);
  undoToast('Compra registrada', await commit([['stock', refill(p)], ...D.market.filter(i => i.stockId === id).map(i => ['market', null, i.id])]));
}
export async function ranOut(id) {
  const p = get('stock', id), real = diffDays(p.last, today()), inList = D.market.some(i => i.stockId === id);
  let lasts = p.lasts;
  if (real >= 1 && real !== p.lasts && await ask('Corrigir a duração?', `${p.name} durou ${plural(real, 'dia', 'dias')}. O cadastro diz ${p.lasts}. Quer usar a duração real daqui para a frente?`, `Usar ${plural(real, 'dia', 'dias')}`)) lasts = real;
  const np = { ...p, lasts, ahead: Math.min(p.ahead ?? 5, Math.max(0, lasts - 1)), snooze: inList ? p.snooze : addDays(today(), 1) };
  undoToast(inList ? 'Já está na lista' : 'Entrou na lista', await commit([['stock', np], ...(inList ? [] : [['market', toItem(np)]])]));
}

/* ---------- Compras planejadas ---------- */
export function wishForm(rec) {
  form({ title: rec ? 'Editar compra planejada' : 'Planejar compra', values: rec || {}, onDelete: rec && del('wishes', rec.id, 'compra planejada'), fields: [
    { k: 'name', label: 'O que quer comprar', type: 'text', required: true, ph: 'Ex.: notebook' }, { k: 'prio', label: 'Prioridade', type: 'chips', required: true, def: '2', options: PRIO }, { k: 'price', label: 'Preço esperado', type: 'money' }, { k: 'saved', label: 'Já guardado', type: 'money', min: 0 },
    { k: 'by', label: 'Quero comprar até', type: 'date' }, { k: 'think', label: 'Pensar antes, até', type: 'date', def: rec ? undefined : () => addDays(today(), 7), hint: 'Um prazo para o impulso passar. Apague se não precisar.' }, { k: 'note', label: 'Por que eu quero isso', type: 'textarea', rows: 2 }],
  onSave: async v => { await save('wishes', { prices: [], ...rec, ...v }); toast('Plano salvo'); } });
}
export function priceForm(id) {
  form({ title: 'Anotar preço', fields: [{ k: 'store', label: 'Loja', type: 'text', required: true }, { k: 'price', label: 'Preço', type: 'money', required: true }], onSave: async v => { const w = get('wishes', id); await save('wishes', { ...w, prices: [...(w.prices || []).filter(p => p.store !== v.store), { ...v, date: today() }] }); } });
}
export async function dropPrice(id, i) { const w = get('wishes', id); undoToast('Preço excluído', await commit([['wishes', { ...w, prices: w.prices.filter((_, n) => n !== +i) }]])); }
export function saveMoney(id) {
  const w = get('wishes', id), p = wishPlan(w, today());
  form({ title: 'Guardei para: ' + w.name, fields: [{ k: 'amount', label: 'Quanto guardou agora', type: 'money', required: true, def: p.perMonth || null, hint: 'Só acompanha a meta. Não desconta do saldo do mês.' }], onSave: async v => undoToast('Anotado', await commit([['wishes', { ...w, saved: (w.saved || 0) + v.amount }]])) });
}
export function buyWish(id) {
  const w = get('wishes', id), p = wishPlan(w, today());
  form({ title: 'Comprei: ' + w.name, saveLabel: 'Registrar compra', fields: [{ k: 'amount', label: 'Valor pago', type: 'money', def: p.target || null }, { k: 'store', label: 'Loja', type: 'text', def: p.best?.store }, { k: 'reg', type: 'toggle', label: 'Gasto', text: 'Lançar em Dinheiro', def: true }, { k: 'cat', label: 'Categoria', type: 'select', options: CATS, required: true, def: 'Outros', show: v => v.reg }, { k: 'method', label: 'Forma', type: 'select', options: PAY, show: v => v.reg },
    { k: 'warranty', label: 'Garantia', type: 'number', int: true, min: 1, max: 240, unit: 'meses', hint: 'Se preencher, a garantia entra em Vencimentos.' }],
  onSave: async v => {
    const ops = [['wishes', { ...w, bought: true, boughtOn: today(), paid: v.amount }]], name = w.name + (v.store ? `, ${v.store}` : '');
    if (v.reg && v.amount) ops.push(['tx', { kind: 'saida', amount: v.amount, date: today(), desc: name, cat: v.cat, method: v.method }]);
    if (v.warranty) { const date = stepMonths(today(), v.warranty); ops.push(['dues', { kind: 'garantia', name, date, day: +date.slice(8), photos: [] }]); }
    undoToast('Compra registrada', await commit(ops));
  } });
}
export const giveUp = async id => { const p = get('wishes', id); undoToast('Desistiu. Dinheiro poupado!', await commit([['wishes', { ...p, dropped: true }]])); };
export const reopenWish = async id => { const w = get('wishes', id); await commit([['wishes', { ...w, bought: false, dropped: false, boughtOn: null }]]); toast('Voltou para os planos'); };
