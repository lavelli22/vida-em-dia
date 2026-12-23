// Armazenamento local (IndexedDB, o banco de dados do próprio navegador). Nada sai do aparelho.
export const TYPES = ['events', 'dues', 'payments', 'tx', 'market', 'stock', 'wishes'];
// Registros que deixam de fazer sentido quando o item principal é excluído. Gastos já lançados nunca somem junto.
export const CHILDREN = { dues: [['payments', 'dueId']], stock: [['market', 'stockId']] };

export const D = { settings: {} };
let db;
const listeners = [];
export const onChange = f => listeners.push(f);
const changed = () => listeners.forEach(f => f());
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function tx(stores, work) {
  return new Promise((ok, fail) => {
    const t = db.transaction(stores, 'readwrite');
    t.oncomplete = () => ok(); t.onerror = () => fail(t.error); t.onabort = () => fail(t.error || new Error('Gravação cancelada'));
    work(t);
  });
}
export async function open() {
  db = await new Promise((ok, fail) => {
    const r = indexedDB.open('vida-em-dia', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('photos', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
    r.onblocked = () => fail(new Error('Feche outras janelas do app e tente de novo.'));
  });
  db.onversionchange = () => db.close();
  await load();
}
const getAll = store => new Promise((ok, fail) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
async function load() {
  for (const t of TYPES) D[t] = [];
  D.settings = { id: 'settings', type: 'settings' };
  for (const r of await getAll('records')) { if (r.type === 'settings') D.settings = r; else if (D[r.type]) D[r.type].push(r); }
}
export const get = (type, id) => D[type].find(r => r.id === id);

// Grava vários registros numa única transação: ou entram todos, ou nenhum.
export async function saveMany(type, list) {
  const now = Date.now();
  const rows = list.map(r => ({ ...r, id: r.id || uid(), type, createdAt: r.createdAt || now, updatedAt: now }));
  await tx(['records'], t => rows.forEach(r => t.objectStore('records').put(r)));
  for (const r of rows) { const i = D[type].findIndex(x => x.id === r.id); if (i < 0) D[type].push(r); else D[type][i] = r; }
  changed();
  if (!D.settings.persistAsked) { D.settings.persistAsked = true; navigator.storage?.persist?.().catch(() => {}); }
  return rows;
}
// Várias mudanças de tipos diferentes numa única transação; devolve a função que desfaz tudo.
// ops: [tipo, registro] grava; [tipo, null, id] exclui.
export async function commit(ops) {
  const now = Date.now();
  const list = ops.map(([type, rec, id]) => (rec ? { type, id: rec.id || uid(), rec } : { type, id, rec: null })).map(o => ({ ...o, old: get(o.type, o.id) || null, rec: o.rec && { ...o.rec, id: o.id, type: o.type, createdAt: o.rec.createdAt || now, updatedAt: now } }));
  const run = async pick => {
    await tx(['records'], t => list.forEach(o => { const r = pick(o); if (r) t.objectStore('records').put(r); else t.objectStore('records').delete(o.id); }));
    for (const o of list) { D[o.type] = D[o.type].filter(r => r.id !== o.id); const r = pick(o); if (r) D[o.type].push(r); }
    changed();
  };
  await run(o => o.rec);
  if (!D.settings.persistAsked) { D.settings.persistAsked = true; navigator.storage?.persist?.().catch(() => {}); }
  return () => run(o => o.old);
}
export const save = async (type, rec) => (await saveMany(type, [rec]))[0];
export async function saveSettings(patch) {
  const next = { ...D.settings, ...patch, id: 'settings', type: 'settings' };
  await tx(['records'], t => t.objectStore('records').put(next));
  D.settings = next; changed();
}
export function related(type, id) {
  const out = [];
  for (const [t, key] of CHILDREN[type] || []) for (const r of D[t]) if (r[key] === id) out.push([t, r], ...related(t, r.id));
  return out;
}
const photosOf = r => r.photos || [];
// Exclui e devolve uma função que desfaz a exclusão.
export async function remove(type, id) {
  const rec = get(type, id);
  if (!rec) return async () => {};
  const all = [[type, rec], ...related(type, id)];
  const photos = [];
  for (const [, r] of all) for (const p of photosOf(r)) { const x = await getPhoto(p); if (x) photos.push(x); }
  await tx(['records', 'photos'], t => { all.forEach(([, r]) => t.objectStore('records').delete(r.id)); photos.forEach(p => t.objectStore('photos').delete(p.id)); });
  const ids = new Set(all.map(([, r]) => r.id));
  for (const t of new Set(all.map(a => a[0]))) D[t] = D[t].filter(r => !ids.has(r.id));
  changed();
  return async () => {
    await tx(['records', 'photos'], t => { all.forEach(([, r]) => t.objectStore('records').put(r)); photos.forEach(p => t.objectStore('photos').put(p)); });
    all.forEach(([t, r]) => D[t].push(r)); changed();
  };
}
export const getPhoto = id => new Promise((ok, fail) => { const r = db.transaction('photos').objectStore('photos').get(id); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
export async function addPhoto(data) { const p = { id: uid(), data }; await tx(['photos'], t => t.objectStore('photos').put(p)); return p.id; }
export const dropPhotos = ids => (ids.length ? tx(['photos'], t => ids.forEach(i => t.objectStore('photos').delete(i))) : Promise.resolve());

/* ---------- Backup ---------- */
export async function exportAll() {
  return { app: 'vida-em-dia', version: 1, exportedAt: new Date().toISOString(), records: await getAll('records'), photos: await getAll('photos') };
}
// Confere o arquivo inteiro antes de tocar nos dados atuais.
export function checkBackup(o) {
  if (!o || o.app !== 'vida-em-dia' || !Array.isArray(o.records) || !Array.isArray(o.photos)) throw new Error('Este arquivo não é um backup do Vida em Dia.');
  if (o.version !== 1) throw new Error('Backup de uma versão mais nova do app. Atualize o app e tente de novo.');
  const okId = x => x && typeof x.id === 'string' && /^[\w-]{1,60}$/.test(x.id);
  if (!o.records.every(r => okId(r) && (r.type === 'settings' ? r.id === 'settings' : TYPES.includes(r.type)))) throw new Error('Backup com registros inválidos. Nada foi alterado.');
  if (!o.photos.every(p => okId(p) && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.data))) throw new Error('Backup com fotos inválidas. Nada foi alterado.');
  const day = x => x === null || x === undefined || (typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x)), int = x => x === null || x === undefined || Number.isInteger(x), arr = (x, f) => x === null || x === undefined || (Array.isArray(x) && x.every(f));
  const must = { events: ['title', 'date'], dues: ['name', 'date', 'kind'], payments: ['dueId', 'due', 'paidOn'], tx: ['kind', 'date', 'amount'], market: ['name'], stock: ['name', 'last', 'lasts'], wishes: ['name'] };
  const good = r => (must[r.type] || []).every(k => r[k] !== undefined && r[k] !== null) && ['date', 'until', 'due', 'paidOn', 'last', 'snooze', 'by', 'think', 'boughtOn'].every(k => day(r[k])) && ['amount', 'price', 'saved', 'lasts', 'day', 'warn', 'ahead', 'limit'].every(k => int(r[k]))
    && arr(r.done, day) && arr(r.skip, day) && arr(r.photos, p => typeof p === 'string') && arr(r.prices, p => p && Number.isInteger(p.price)) && (r.lasts === undefined || r.lasts > 0);
  if (!o.records.every(good)) throw new Error('Backup com valores inválidos. Nada foi alterado.');
  return { records: o.records.filter(r => r.type !== 'settings').length, photos: o.photos.length, date: o.exportedAt };
}
export async function restore(o, replace) {
  checkBackup(o);
  await tx(['records', 'photos'], t => {
    const r = t.objectStore('records'), p = t.objectStore('photos');
    if (replace) { r.clear(); p.clear(); }
    o.records.forEach(x => { if (replace || x.type !== 'settings') r.put(x); });
    o.photos.forEach(x => p.put(x));
  });
  await load(); changed();
}
export async function wipe() { await tx(['records', 'photos'], t => { t.objectStore('records').clear(); t.objectStore('photos').clear(); }); await load(); changed(); }
