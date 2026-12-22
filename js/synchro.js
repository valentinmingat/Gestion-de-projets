/* Synchronisation entre plusieurs PC, sans rien savoir de Firebase ni de l'écran : testée par test/synchro.test.js.
   Chaque modification faite ici laisse une marque « à envoyer », avec son heure, dans le stockage du navigateur. Elle n'est
   retirée qu'une fois la modification reçue par le serveur : fermer la page ou perdre le réseau ne perd donc rien.
   Si deux PC ont modifié le même élément, la modification la plus récente gagne. Une suppression est envoyée comme un élément vide. */
const Synchro = (() => {
  const MARK = 'pilotage-attente/', STATE = 'pilotage-synchro', LOT = 100;
  const mark = (kv, p, m) => kv.setItem(MARK + p, m);
  const marks = kv => { const o = {}; for (let i = 0; i < kv.length; i++) { const k = kv.key(i); if (k?.startsWith(MARK)) o[k.slice(MARK.length)] = +kv.getItem(k); } return o; };
  /* État de ce PC : on (synchro demandée), uid (compte des projets gardés ici), at (repère du dernier changement reçu, noté tel que Firebase le donne) */
  const state = kv => { try { return JSON.parse(kv.getItem(STATE)) || {}; } catch { return {}; } };
  const keep = (kv, part) => kv.setItem(STATE, JSON.stringify({ ...state(kv), ...part }));
  const fits = (kv, uid) => { const s = state(kv); return !s.uid || s.uid === uid; };
  /* Projet Firebase utilisé. S'il change, le compte et le repère de l'ancien ne valent plus rien : tout ce que contient ce PC repart. */
  const settle = (kv, project) => { if (state(kv).project !== project) keep(kv, { project, uid: undefined, at: undefined }); };
  const forget = kv => { Object.keys(marks(kv)).forEach(p => kv.removeItem(MARK + p)); kv.removeItem(STATE); };

  /* api.listen(uid, depuis, reçu) et api.send(uid, éléments), qui rend ceux que le serveur a déjà en plus récent.
     store : docs, take(éléments) → faux si le navigateur refuse d'enregistrer, fresh() pour relire ce que les autres onglets ont écrit. */
  function run({ api, uid, kv, store, now = Date.now, wait = setTimeout, stopWait = clearTimeout, say }) {
    const first = state(kv).uid !== uid, seen = new Set(); let on = true, ready = false, busy = false, again = false, tries = 0, timer = null, ear = null, off = null;

    function receive(items) {
      store.fresh(); const w = marks(kv), l = items.filter(({ p, m }) => !(w[p] >= m)); // modifié ici depuis : la version d'ici partira
      if (!store.take(l)) return false;
      l.forEach(({ p }) => { if (w[p] && +kv.getItem(MARK + p) === w[p]) kv.removeItem(MARK + p); });
      return true;
    }
    function change({ items, at, live }) {
      if (!on) return;
      try {
        if (!receive(items)) return say('full');
        if (first && !ready) {
          items.forEach(({ p }) => seen.add(p)); if (!live) return say('offline');
          const w = marks(kv); Object.keys(store.docs).forEach(p => { if (!seen.has(p) && !w[p]) mark(kv, p, now()); }); // ce que le compte n'a pas encore
        }
        keep(kv, { uid, at });
      } catch { return say('full'); }
      if (!live) return say('offline');
      ready = true; tries = 0; send();
    }
    async function send() {
      if (!on || !ready) return; if (busy) { again = true; return; }
      busy = true; stopWait(timer);
      try {
        for (;;) {
          again = false; const l = Object.entries(marks(kv)).slice(0, LOT); if (!l.length) break;
          say('send'); store.fresh(); // après les marques : ce qui part est au moins aussi récent qu'elles
          const lost = await api.send(uid, l.map(([p, m]) => ({ p, v: store.docs[p] ?? null, m }))); if (!on) return;
          if (lost.length && !receive(lost)) return say('full');
          l.forEach(([p, m]) => { if (+kv.getItem(MARK + p) === m) kv.removeItem(MARK + p); }); tries = 0;
        }
        say('ok');
      } catch (e) {
        if (!on) return; const c = String(e?.code || '').replace('firestore/', '');
        say(c === 'permission-denied' || c === 'unauthenticated' ? 'denied' : c === 'resource-exhausted' ? 'quota' : 'offline');
        timer = wait(send, Math.min(60000, 2000 * 2 ** tries++));
      } finally { busy = false; if (again && on) send(); }
    }
    /* Une écoute coupée par une erreur ne reprend pas d'elle-même : on la relance */
    function hear() {
      stopWait(ear); off = api.listen(uid, first && !ready ? 0 : state(kv).at || 0, change, e => {
        off = null; if (!on) return; say(e?.code === 'permission-denied' ? 'denied' : e?.code === 'resource-exhausted' ? 'quota' : 'offline'); ear = wait(hear, 60000);
      });
    }
    say('open'); hear();
    return { kick() { tries = 0; stopWait(timer); if (!off) hear(); send(); }, stop() { on = false; stopWait(timer); stopWait(ear); off?.(); } };
  }
  return { mark, marks, state, keep, fits, settle, forget, run, STATE, MARK };
})();
if (typeof module !== 'undefined') module.exports = Synchro;
