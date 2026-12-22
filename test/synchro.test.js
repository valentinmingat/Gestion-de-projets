const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../js/synchro.js');

/* Faux navigateur, faux serveur : plusieurs PC reliés au même compte */
const storage = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
let clock = 1000;
function server() {
  const docs = new Map(), subs = new Set(); let t = 0;
  return {
    docs, reads: 0,
    api(net = { on: true }) {
      const srv = this;
      return {
        listen(uid, since, change) {
          const push = () => { if (!net.on) return; const l = [...docs.values()].filter(d => d.uid === uid && d.at > since); srv.reads += l.length; since = Math.max(since, ...l.map(d => d.at)); change({ items: l.map(({ p, v, m }) => ({ p, v, m })), at: since, live: true }); };
          subs.add(push); push(); return () => subs.delete(push);
        },
        async send(uid, items) {
          if (!net.on) throw Object.assign(new Error('hors ligne'), { code: 'unavailable' });
          if (net.fail) throw Object.assign(new Error(net.fail), { code: net.fail });
          const lost = [];
          items.forEach(({ p, v, m }) => { const k = uid + p, d = docs.get(k); if (d && d.m > m) lost.push({ p, v: d.v, m: d.m }); else docs.set(k, { uid, p, v: v && JSON.parse(JSON.stringify(v)), m, at: ++t }); });
          subs.forEach(f => f()); return lost;
        }
      };
    },
    wake: () => subs.forEach(f => f())
  };
}
function pc(srv, uid = 'u1', docs = {}) {
  const kv = storage(), net = { on: true }, says = [], timers = [];
  const x = {
    kv, net, docs, says, timers, full: false,
    store: { get docs() { return docs; }, fresh() { }, take(items) { if (x.full) return false; items.forEach(({ p, v }) => { if (v) docs[p] = v; else delete docs[p]; }); return true; } },
    set(p, v) { if (v) docs[p] = v; else delete docs[p]; S.mark(kv, p, ++clock); x.run?.kick(); },
    start() { x.run = S.run({ api: srv.api(net), uid, kv, store: x.store, now: () => ++clock, wait: f => { timers.push(f); return timers.length; }, say: s => says.push(s) }); return settle(); },
    stop() { x.run.stop(); x.run = null; },
    async online() { net.on = true; srv.wake(); x.run.kick(); await settle(); }
  };
  return x;
}
const T = (name, id = 't1') => ({ id, name });

test('première connexion : les projets du PC partent, l’autre PC les reçoit', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('Usinage') }), b = pc(s);
  await a.start(); await b.start();
  assert.deepEqual(b.docs, { 'tasks/t1': T('Usinage') }); assert.equal(a.says.at(-1), 'ok'); assert.equal(Object.keys(S.marks(a.kv)).length, 0);
});
test('première connexion avec des projets des deux côtés : tout est réuni', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/a': T('A', 'a') }), b = pc(s, 'u1', { 'tasks/b': T('B', 'b') });
  await a.start(); await b.start(); await settle();
  assert.deepEqual(Object.keys(a.docs).sort(), ['tasks/a', 'tasks/b']); assert.deepEqual(Object.keys(b.docs).sort(), ['tasks/a', 'tasks/b']);
});
test('en direct : modification et suppression suivies', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('Usinage') }), b = pc(s); await a.start(); await b.start();
  b.set('tasks/t1', T('Fraisage')); await settle(); assert.equal(a.docs['tasks/t1'].name, 'Fraisage');
  a.set('tasks/t1', null); await settle(); assert.deepEqual(b.docs, {});
});
test('hors ligne : rien n’est perdu, la modification part au retour', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('Usinage') }), b = pc(s); await a.start(); await b.start();
  a.net.on = false; a.set('tasks/t1', T('Tournage')); await settle();
  assert.equal(a.says.at(-1), 'offline'); assert.ok(a.timers.length, 'un nouvel essai est prévu'); assert.equal(b.docs['tasks/t1'].name, 'Usinage');
  await a.online(); assert.equal(b.docs['tasks/t1'].name, 'Tournage'); assert.equal(a.says.at(-1), 'ok');
});
test('conflit hors ligne : la modification la plus récente gagne, dans les deux sens', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('0') }), b = pc(s); await a.start(); await b.start();
  a.net.on = false; a.set('tasks/t1', T('ancienne')); await settle(); b.set('tasks/t1', T('récente')); await settle(); await a.online();
  assert.equal(a.docs['tasks/t1'].name, 'récente'); assert.equal(b.docs['tasks/t1'].name, 'récente'); assert.equal(Object.keys(S.marks(a.kv)).length, 0);
  b.net.on = false; b.set('tasks/t1', T('avant')); await settle(); a.set('tasks/t1', T('milieu')); await settle(); b.set('tasks/t1', T('après')); await b.online();
  assert.equal(a.docs['tasks/t1'].name, 'après'); assert.equal(b.docs['tasks/t1'].name, 'après');
});
test('page fermée avant l’envoi : la suppression part à la réouverture', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('Usinage') }), b = pc(s); await a.start(); await b.start();
  a.stop(); a.set('tasks/t1', null); await a.start(); assert.deepEqual(b.docs, {}); assert.deepEqual(a.docs, {});
});
test('réouverture : seuls les changements sont relus', async () => {
  const s = server(), docs = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['tasks/t' + i, T('n' + i, 't' + i)])), a = pc(s, 'u1', docs), b = pc(s); await a.start(); await b.start();
  b.stop(); a.set('tasks/t3', T('changée', 't3')); await settle(); s.reads = 0; await b.start();
  assert.equal(s.reads, 1); assert.equal(b.docs['tasks/t3'].name, 'changée');
});
test('modification faite pendant l’envoi : elle part aussi', async () => {
  const s = server(), a = pc(s), b = pc(s); await a.start(); await b.start();
  a.set('tasks/t1', T('un')); a.set('tasks/t1', T('deux')); a.set('tasks/t2', T('x', 't2')); await settle();
  assert.equal(b.docs['tasks/t1'].name, 'deux'); assert.ok(b.docs['tasks/t2']); assert.equal(Object.keys(S.marks(a.kv)).length, 0);
});
test('gros envoi : découpé, complet', async () => {
  const s = server(), docs = Object.fromEntries(Array.from({ length: 730 }, (_, i) => ['tasks/t' + i, T('n' + i, 't' + i)])), a = pc(s, 'u1', docs), b = pc(s); await a.start(); await settle(); await settle(); await b.start();
  assert.equal(Object.keys(b.docs).length, 730);
});
test('autre compte : rien n’est mélangé', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('Usinage') }); await a.start(); a.stop();
  assert.equal(S.fits(a.kv, 'u1'), true); assert.equal(S.fits(a.kv, 'u2'), false); assert.equal(S.fits(storage(), 'u2'), true);
});
test('mémoire du navigateur pleine : le repère n’avance pas, l’erreur est dite', async () => {
  const s = server(), a = pc(s, 'u1', { 'tasks/t1': T('Usinage') }), b = pc(s); await a.start(); b.full = true; await b.start();
  assert.equal(b.says.at(-1), 'full'); b.stop(); b.full = false; await b.start(); assert.ok(b.docs['tasks/t1']);
});
test('accès refusé : dit, et les changements restent en attente', async () => {
  const s = server(), a = pc(s); await a.start(); a.net.fail = 'permission-denied'; a.set('tasks/t1', T('x')); await settle();
  assert.equal(a.says.at(-1), 'denied'); assert.equal(Object.keys(S.marks(a.kv)).length, 1);
});
test('hasard : trois PC, coupures et fermetures, tous finissent identiques', async () => {
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let k = 0; k < 60; k++) {
    const s = server(), l = [pc(s), pc(s), pc(s)]; for (const x of l) await x.start(); const last = {};
    for (let i = 0; i < 40; i++) {
      const x = l[rnd(3)], id = 't' + rnd(5), r = rnd(10);
      if (r < 6) { const v = r ? T('v' + i, id) : null; x.set('tasks/' + id, v); last['tasks/' + id] = v; } else if (r < 8) x.net.on = !x.net.on; else if (x.run) x.stop(); else await x.start();
      if (rnd(2)) await settle();
    }
    for (const x of l) { x.net.on = true; if (!x.run) await x.start(); } for (const x of l) await x.online(); await settle();
    const want = Object.fromEntries(Object.entries(last).filter(([, v]) => v)); l.forEach(x => assert.deepEqual(x.docs, want, 'tirage ' + k));
  }
});
test('changement de projet Firebase : tout repart vers le nouveau, rien n’est perdu', async () => {
  const old = server(), neuf = server(), a = pc(old, 'u1', { 'tasks/t1': T('Usinage') }); await a.start(); a.stop(); S.keep(a.kv, { on: true });
  a.set('tasks/t2', T('jamais envoyée', 't2')); S.settle(a.kv, 'neuf'); // PC synchronisé avant que le projet soit noté
  assert.equal(S.fits(a.kv, 'u9'), true); assert.equal(S.state(a.kv).on, true);
  const b = pc(neuf, 'u9', a.docs); for (let i = 0; i < a.kv.length; i++) b.kv.setItem(a.kv.key(i), a.kv.getItem(a.kv.key(i)));
  await b.start(); const c = pc(neuf, 'u9'); await c.start(); assert.deepEqual(Object.keys(c.docs).sort(), ['tasks/t1', 'tasks/t2']);
  const at = S.state(b.kv).at; S.settle(b.kv, 'neuf'); assert.equal(S.state(b.kv).at, at, 'même projet : le repère reste'); assert.equal(S.fits(b.kv, 'u1'), false);
});
