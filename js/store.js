/* État de l'application : des documents (« tasks/t1 » → objet), un historique pour annuler,
   et l'enregistrement, soit dans la base de l'artifact, soit dans le navigateur si la page est ouverte seule. */
const Store = (() => {
  const COLS = ['projects', 'groups', 'tasks', 'fish', 'whys', 'settings'], KEY = 'pilotage-projets/v1';
  let docs = {}, base = {}, undo = [], redo = [], subs = [], db = null, mode = 'load', state = 'ok', note = '', ro = false;
  const dirty = new Set(), busy = new Set();
  let onSave = null; // appelé avec les chemins enregistrés dans ce navigateur (synchronisation)
  let timer = 0, lastKey = '', lastAt = 0, wait = 0, pause = false, open = null;

  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const flat = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
  const same = (a, b) => flat(a) === flat(b);
  let clean = (p, v) => v, before = null, seal = null; // before(api, chemin, partie) : appelé avant chaque modification (partie nulle : suppression). seal(chemin, document) : complète ce qui s'écrit
  const emit = only => subs.forEach(f => f(only)); // only = seul l'état d'enregistrement a changé
  const set = (s, n = '') => { if (s !== state || n !== note) { state = s; note = n; emit(mode !== 'load' && !ro); } };

  function touch(path) {
    dirty.add(path);
    clearTimeout(timer); timer = setTimeout(flush, 350);
    if (mode !== 'load') state = 'saving';
  }
  /* Une modification = une étape d'annulation. key regroupe les rafales (glissement d'un curseur…).
     Appelée pendant une autre, elle s'y ajoute. */
  function commit(fn, key = '') {
    if (ro) { set('ro', 'Lecture seule : vos modifications ne peuvent pas être enregistrées.'); return; }
    if (open) return fn(open);
    const rec = {}, api = {
      put(path, data) { if (!(path in rec)) rec[path] = { a: docs[path] }; docs[path] = JSON.parse(JSON.stringify(data)); seal?.(path, docs[path]); },
      patch(path, part) { if (docs[path]) { before?.(api, path, part); api.put(path, { ...docs[path], ...part }); } },
      del(path) { if (docs[path]) { before?.(api, path, null); if (!(path in rec)) rec[path] = { a: docs[path] }; delete docs[path]; } }
    };
    open = api; try { fn(api); } finally { open = null; }
    const ch = Object.keys(rec).filter(p => !same(rec[p].a, docs[p]));
    if (!ch.length) { emit(); return; }
    ch.forEach(p => { rec[p].b = docs[p]; touch(p); });
    const step = Object.fromEntries(ch.map(p => [p, rec[p]])), now = Date.now(), top = undo[undo.length - 1];
    if (key && key === lastKey && now - lastAt < 1500 && top) Object.entries(step).forEach(([p, r]) => { top[p] = { a: p in top ? top[p].a : r.a, b: r.b }; });
    else { undo.push(step); if (undo.length > 100) undo.shift(); }
    lastKey = key; lastAt = now; redo = [];
    emit();
  }
  function step(from, to, side) {
    const s = from.pop(); if (!s || ro) return false;
    Object.entries(s).forEach(([p, r]) => { if (r[side] === undefined) delete docs[p]; else docs[p] = r[side]; touch(p); });
    to.push(s); lastKey = ''; emit(); return true;
  }

  async function flush() {
    if (mode === 'load' || pause) return;
    if (mode === 'local') {
      const ch = merge();
      try { localStorage.setItem(KEY, JSON.stringify(docs)); const l = [...dirty]; dirty.clear(); onSave?.(l); set('ok'); }
      catch { set('err', 'Le navigateur refuse l’enregistrement. Exportez une sauvegarde avant de fermer la page.'); }
      if (ch) emit();
      return;
    }
    const todo = [...dirty].filter(p => !busy.has(p)).slice(0, Math.max(0, 4 - busy.size));
    todo.forEach(send);
    if (!dirty.size && !busy.size) set('ok');
  }
  async function send(path) {
    dirty.delete(path); busy.add(path);
    const data = docs[path];
    try {
      const ref = db.doc(path);
      if (data === undefined) await ref.delete(); else await ref.set(data);
      base[path] = data; wait = 0;
    } catch (e) {
      if (e?.code === 'invalid_argument') {
        ro = true; dirty.clear(); docs = { ...base }; undo = []; redo = [];
        set('ro', 'Vous avez un accès en lecture seule : la modification n’a pas été enregistrée.');
      } else {
        dirty.add(path);
        if (!pause) { pause = true; wait = Math.min(15000, wait * 2 || 1000); setTimeout(() => { pause = false; flush(); }, wait); } // un seul nouvel essai à la fois, de plus en plus espacé
        set('err', e?.code === 'quota_exceeded' ? 'Espace de stockage plein : supprimez un ancien projet pour continuer à enregistrer.'
          : 'Enregistrement interrompu, nouvel essai en cours. Gardez la page ouverte.');
      }
    }
    busy.delete(path);
    if (ro) return;
    flush();
  }

  /* Page quittée : on écrit tout de suite. Ce qui n'a pas pu l'être est repris après un rechargement (app.js, hold) */
  addEventListener('pagehide', () => { clearTimeout(timer); if (dirty.size) flush(); });
  const pending = () => Object.fromEntries([...dirty, ...busy].map(p => [p, docs[p] ?? null]));

  function listen() {
    const ready = new Set();
    const late = setTimeout(() => { if (mode === 'load') set('err', 'Les données tardent à répondre. La page les affichera dès leur arrivée.'); }, 10000);
    COLS.forEach(col => db.collection(col).onSnapshot(snap => {
      let ch = false; const seen = new Set();
      snap.docs.forEach(d => {
        const p = col + '/' + d.id; seen.add(p);
        if (dirty.has(p) || busy.has(p)) return;
        const v = clean(p, { ...d.data(), id: d.id });
        base[p] = v; if (!same(docs[p], v)) { docs[p] = v; ch = true; }
      });
      if (!snap.metadata.fromCache) {
        Object.keys(docs).forEach(p => { if (p.startsWith(col + '/') && !seen.has(p) && !dirty.has(p) && !busy.has(p)) { delete docs[p]; delete base[p]; ch = true; } });
        ready.add(col);
      }
      if (mode === 'load' && ready.size === COLS.length) { clearTimeout(late); mode = 'db'; state = 'ok'; note = ''; ch = true; }
      if (ch) emit();
    }, () => {
      clearTimeout(late);
      set('err', 'La liaison avec les données est coupée. Rechargez la page pour la rétablir.');
    }));
  }
  /* Site ouvert dans plusieurs onglets : on reprend ce que les autres ont enregistré, sauf ce qui vient d'être modifié ici.
     Rien d'enregistré (stockage vidé) : on garde ce qui est à l'écran. */
  function merge() {
    let all, ch = false; try { all = JSON.parse(localStorage.getItem(KEY)); } catch { } if (!all) return false;
    new Set([...Object.keys(all), ...Object.keys(docs)]).forEach(p => {
      if (dirty.has(p) || same(all[p], docs[p])) return;
      if (all[p]) docs[p] = all[p]; else delete docs[p];
      ch = true;
    });
    return ch;
  }
  /* Synchronisation (compte.js) : ce qui arrive d'un autre PC. Faux si le navigateur refuse de l'enregistrer.
     Ce qui vient d'être modifié ici et n'est pas encore enregistré est laissé tel quel : il partira à son tour. */
  function take(items) {
    let ch = merge(); if (!items.length) { if (ch) emit(); return true; }
    items.forEach(({ p, v }) => {
      if (dirty.has(p) || !COLS.includes(p.split('/')[0])) return; const n = v ? clean(p, v) : undefined;
      if (same(docs[p], n)) return; if (n) docs[p] = n; else delete docs[p]; ch = true;
    });
    try { localStorage.setItem(KEY, JSON.stringify(docs)); } catch { return false; }
    if (ch) emit(); return true;
  }
  /* Retire tous les projets de ce navigateur, sans les supprimer du compte */
  function empty() { clearTimeout(timer); dirty.clear(); docs = {}; undo = []; redo = []; localStorage.setItem(KEY, '{}'); set('ok'); emit(); }
  addEventListener('storage', e => { if (mode === 'local' && e.key === KEY && merge()) emit(); });
  function local(why) {
    try { docs = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { docs = {}; }
    mode = 'local'; state = 'ok'; note = why; emit();
  }
  async function boot() {
    if (!window.claude?.use) return local('');
    db = await window.claude.use('db').catch(() => null);
    if (db) listen(); else local('Projets gardés dans ce navigateur uniquement.');
  }

  return {
    uid, commit, pending, boot, KEY, set clean(f) { clean = f; }, set before(f) { before = f; }, set seal(f) { seal = f; }, set onSave(f) { onSave = f; },
    take, empty, fresh: () => { if (merge()) emit(); },
    get docs() { return docs; }, get mode() { return mode; }, get state() { return state; }, get note() { return note; }, get ro() { return ro; },
    get canUndo() { return undo.length > 0; }, get canRedo() { return redo.length > 0; },
    undo: () => step(undo, redo, 'a'), redo: () => step(redo, undo, 'b'),
    on: f => subs.push(f), get: p => docs[p],
    list: col => Object.keys(docs).filter(p => p.startsWith(col + '/')).map(p => docs[p])
  };
})();
