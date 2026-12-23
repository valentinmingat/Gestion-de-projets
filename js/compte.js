/* Compte et synchronisation entre PC : l'écran des réglages, la connexion Firebase et le choix de l'onglet qui synchronise.
   Rien n'est chargé ni envoyé tant que la synchronisation n'a pas été activée sur ce PC. Le travail lui-même est dans synchro.js. */
const Compte = (() => {
  const { esc, ico, field, tog, plural, openDlg, closeDlg, toast } = UI, { A, S } = App, kv = localStorage, ETAT = 'pilotage-etat', MAIL = 'pilotage-mail';
  /* Projet Firebase « Gestion-de-projets ». Ces valeurs sont publiques par nature : ce sont les règles (firestore.rules) qui protègent les données. */
  const CONFIG = { apiKey: 'AIzaSyBDjBYblERPBY4AzHvr3seOWkuPc7nj9yo', authDomain: 'gestion-de-projets-34545.firebaseapp.com', projectId: 'gestion-de-projets-34545', storageBucket: 'gestion-de-projets-34545.firebasestorage.app', messagingSenderId: '681312847921', appId: '1:681312847921:web:1d31a3546f8a57dcab2d10' };
  const can = !window.claude?.use && /^https?:$/.test(location.protocol);
  let fire = null, user = null, job = null, free = null, queue = null, step = '', err = '', link = '', wait = false;

  const on = () => can && !!Synchro.state(kv).on, late = () => Object.keys(Synchro.marks(kv)).length, home = () => location.origin + location.pathname;
  const etat = () => { try { return JSON.parse(kv.getItem(ETAT)) || {}; } catch { return {}; } };
  const say = s => { const v = JSON.stringify({ s, mail: user?.mail || etat().mail || '' }); if (v !== kv.getItem(ETAT)) { try { kv.setItem(ETAT, v); } catch { } App.status(); } };

  /* Firebase, chargé une seule fois, au premier besoin. Prêt quand on sait si quelqu'un est connecté. */
  const lib = () => fire ??= new Promise((ok, ko) => {
    const s = Object.assign(document.createElement('script'), { src: 'js/firebase.js?v=e32d38e3', onload: () => { const f = Fire.open(CONFIG); f.onUser(u => { user = u; if (free) go(); ok(f); App.status(); }); }, onerror: () => { fire = null; s.remove(); ko(Object.assign(new Error(), { code: 'auth/network-request-failed' })); } });
    document.head.append(s);
  });

  /* Un seul onglet synchronise, les autres le suivent par le stockage du navigateur. S'il se ferme, un autre prend le relais. */
  function apply() {
    if (!on()) { queue?.abort(); queue = null; job?.stop(); job = null; free?.(); free = null; return; }
    if (queue) return; const q = queue = new AbortController();
    const lead = async () => {
      for (let n = 0; ; n++) { if (q.signal.aborted) return; try { await lib(); break; } catch { say('offline'); await new Promise(r => setTimeout(r, Math.min(60000, 3000 * 2 ** n))); } }
      if (!q.signal.aborted) await new Promise(r => { free = r; go(); });
    };
    (navigator.locks ? navigator.locks.request('pilotage-synchro', { signal: q.signal }, lead) : lead()).catch(() => { });
  }
  function go() {
    job?.stop(); job = null; if (!on()) return;
    if (!user) return say('login'); if (!Synchro.fits(kv, user.uid)) return say('other');
    fire.then(api => { if (free && on() && !job && user) job = Synchro.run({ api, uid: user.uid, kv, store: Store, say }); });
  }

  /* ---------- Connexion : un lien reçu par e-mail, sans mot de passe ---------- */
  const OFF = 'La connexion par e-mail n’est pas encore activée dans le projet Firebase.', WHY = { 'auth/configuration-not-found': OFF, 'auth/operation-not-allowed': OFF, 'auth/unauthorized-continue-uri': 'L’adresse de ce site n’est pas dans les domaines autorisés du projet Firebase.', 'auth/invalid-email': 'Cette adresse n’est pas valide.', 'auth/invalid-action-code': 'Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.', 'auth/expired-action-code': 'Ce lien a expiré. Demandez-en un nouveau.', 'auth/network-request-failed': 'Firebase est injoignable : réseau coupé, ou accès bloqué par votre entreprise.', 'auth/quota-exceeded': 'Trop de liens demandés aujourd’hui. Réessayez demain.', 'auth/too-many-requests': 'Trop de demandes. Réessayez dans quelques minutes.' };
  async function tryTo(f) { if (wait) return; wait = true; err = ''; App.paint(); try { await f(await lib()); } catch (e) { err = WHY[e?.code] || 'La connexion a échoué. Réessayez.'; } wait = false; App.render(); }
  const start = () => { step = ''; Synchro.keep(kv, { on: true, project: CONFIG.projectId }); apply(); if (free) go(); };
  const enter = (mail, href) => tryTo(async f => {
    if (!f.isLink(href)) { err = 'Ce n’est pas un lien de connexion. Copiez le lien entier depuis l’e-mail.'; return; }
    await f.signIn(mail, href); kv.removeItem(MAIL); link = ''; start(); toast('Connecté. Ce PC se synchronise.');
  });
  Object.assign(A, {
    syOn: () => tryTo(async () => { step = user ? 'pret' : 'mail'; }), syGo: start, syBack: () => { step = err = ''; App.render(); }, syMail: () => { step = 'mail'; err = ''; App.render(); },
    syRetry: () => { if (job) job.kick(); else apply(); },
    syOther: () => { const l = late(); Synchro.forget(kv); Store.empty(); start(); toast(l ? 'Projets de l’autre compte retirés de ce PC' : 'Projets du compte en cours de chargement'); },
    syStop: () => {
      const o = { wipe: false, out: false }; A.syWipe = () => { o.wipe = !o.wipe; UI.paintDlg(); }; A.syOut = () => { o.out = !o.out; UI.paintDlg(); };
      A.syEnd = async () => {
        if (o.wipe && late()) return; Synchro.keep(kv, { on: false }); apply(); kv.removeItem(ETAT);
        if (o.wipe) { Store.empty(); Synchro.forget(kv); } closeDlg(); if (o.out) await lib().then(f => f.signOut()).catch(() => { }); App.go({ pid: 'all', view: 'reglages' }); toast('Synchronisation arrêtée sur ce PC');
      };
      openDlg({ key: 'sync', title: 'Arrêter la synchronisation', html: () => `<div class="fi"><p>Ce PC n’enverra et ne recevra plus rien. Vos projets restent dans votre compte et sur vos autres PC.</p>
        ${tog('sy-wipe', o.wipe, 'syWipe', 'Retirer aussi les projets de ce PC', o.wipe && late() ? `<span class="bad">Impossible pour l’instant : ${plural(late(), 'modification')} à envoyer d’abord.</span>` : 'Utile sur un PC partagé.')}
        ${tog('sy-out', o.out, 'syOut', 'Me déconnecter du compte', 'Il faudra un nouveau lien par e-mail pour revenir.')}</div>`, foot: () => `<button class="btn" data-a="closeDlg">Annuler</button><button class="btn pri" id="sy-end" data-a="syEnd" ${o.wipe && late() ? 'disabled' : ''}>Arrêter</button>` });
    }
  });
  Object.assign(S, {
    syMail: () => { const m = document.querySelector('#sy-mail').value.trim(); if (m) tryTo(async f => { await f.sendLink(m, home()); kv.setItem(MAIL, m); step = 'envoye'; }); },
    syLink: () => { const v = document.querySelector('#sy-link').value.trim(); if (v) enter(kv.getItem(MAIL) || '', v); },
    syConfirm: () => { const m = document.querySelector('#sy-mail').value.trim(); if (m) enter(m, link); }
  });

  /* ---------- Carte des réglages ---------- */
  const TXT = { ok: ['cloud', 'Tout est à jour', 'Synchronisé', 'on'], open: ['refresh-cw', 'Synchronisation en cours…', 'Synchronisation…', 'on spin'], send: ['refresh-cw', 'Synchronisation en cours…', 'Synchronisation…', 'on spin'], offline: ['cloud-off', 'Firebase ne répond pas : réseau coupé, ou accès bloqué par votre entreprise', 'Hors ligne', ''], login: ['cloud-off', 'Reconnectez-vous pour reprendre la synchronisation', 'Non connecté', 'bad'], other: ['cloud-off', 'Ce PC contient les projets d’un autre compte', 'Non synchronisé', 'bad'], denied: ['cloud-off', 'Firebase refuse l’accès à ce compte', 'Non synchronisé', 'bad'], quota: ['cloud-off', 'Quota Firebase du jour atteint, l’envoi reprendra tout seul', 'En attente', 'bad'], full: ['cloud-off', 'Ce navigateur n’a plus de place pour enregistrer les projets', 'Non synchronisé', 'bad'] };
  const now = () => TXT[etat().s] || TXT.open, bad = () => err ? `<p class="bad" role="alert">${err}</p>` : '', dis = () => wait ? 'disabled' : '';
  const mail = (s, ok) => `<form class="syf" data-s="${s}">${field('Votre adresse e-mail', `<input type="email" id="sy-mail" data-free autocomplete="email" required>`)}<button class="btn pri" id="sy-ok" ${dis()}>${wait ? 'Un instant…' : ok}</button></form>`;
  const back = () => on() ? '' : '<button class="lk" data-a="syBack">Annuler</button>';
  const sign = () => step === 'confirme' ? `<p class="mut">Confirmez l’adresse qui a reçu le lien.</p>${mail('syConfirm', 'Me connecter')}${bad()}<p>${back()}</p>`
    : step === 'envoye' ? `<p>Lien envoyé à <b>${esc(kv.getItem(MAIL) || '')}</b>. Ouvrez-le dans ce navigateur. Pensez aux indésirables.</p>
      <form class="syf" data-s="syLink">${field('Il s’ouvre dans un autre navigateur ? Collez-le ici', `<input id="sy-link" data-free autocomplete="off" required>`)}<button class="btn" id="sy-ok" ${dis()}>${wait ? 'Un instant…' : 'Me connecter'}</button></form>${bad()}<div class="row syl"><button class="lk" data-a="syMail">Changer d’adresse</button>${back()}</div>`
      : `<p class="mut">Vous recevez un lien de connexion, sans mot de passe. Utilisez la même adresse sur tous vos PC.</p>${mail('syMail', 'Recevoir le lien')}${bad()}<p>${back()}</p>`;
  function card() {
    if (!can) return ''; const n = App.projects().length, e = etat(), l = late(), box = s => `<section class="card" id="sy"><h2>Synchronisation</h2>${s}</section>`;
    if (!on()) return box(step === 'pret' ? `<p>Vous êtes connecté avec <b>${esc(user?.mail || '')}</b>.</p><p class="mut">${n ? `${n > 1 ? `Les ${n} projets` : 'Le projet'} de ce PC ${n > 1 ? 'seront copiés' : 'sera copié'} dans votre compte, et ceux du compte arriveront ici.` : 'Les projets de votre compte arriveront ici.'}</p><div class="row"><button class="btn pri" id="sy-go" data-a="syGo">Synchroniser ce PC</button><button class="btn" data-a="syBack">Annuler</button></div>`
      : step ? sign() : `<p class="mut">Retrouvez les mêmes projets sur tous vos PC. Ils seront alors enregistrés dans votre compte Firebase, en plus de ce navigateur.</p><div class="row"><button class="btn pri" id="sy-on" data-a="syOn" ${dis()}>${ico('cloud', 16)}${wait ? 'Un instant…' : 'Activer'}</button></div>${bad()}`);
    const [i, t, , c] = now();
    return box(`<p class="sys ${c}" role="status">${ico(i, 18)}<span><b>${t}</b>${e.mail ? `<small>${esc(e.mail)}</small>` : ''}${l && !/^(ok|send|open)$/.test(e.s) ? `<small>${plural(l, 'modification')} en attente, ${l > 1 ? 'gardées' : 'gardée'} sur ce PC</small>` : ''}</span></p>
      ${e.s === 'login' ? sign() : ''}${e.s === 'other' ? `<p class="mut">Pour ne rien mélanger, la synchronisation est en pause. Remplacer retire de ce PC les projets de l’autre compte${l ? `, dont ${plural(l, 'modification')} jamais ${l > 1 ? 'envoyées' : 'envoyée'}. Faites d’abord une sauvegarde` : ''}.</p>` : ''}
      <div class="row">${e.s === 'other' ? '<button class="btn pri" id="sy-other" data-a="syOther">Remplacer par mon compte</button>' : ''}${/^(offline|denied|quota|full)$/.test(e.s) && job ? '<button class="btn" data-a="syRetry">Réessayer</button>' : ''}<button class="btn" id="sy-stop" data-a="syStop">Arrêter sur ce PC</button></div>`);
  }
  App.badge = () => { if (!on()) return null; const [i, t, s, c] = now(); return [i, s, c, t]; };

  function boot() {
    if (!can) return;
    try { if (Synchro.state(kv).on != null || Synchro.state(kv).uid) Synchro.settle(kv, CONFIG.projectId); } catch { }
    Store.onSave = l => { const t = Date.now(); try { l.forEach(p => Synchro.mark(kv, p, t)); } catch { } job?.kick(); };
    addEventListener('storage', e => { if (e.key === Synchro.STATE) { apply(); App.paint(); } else if (e.key === ETAT) App.status(); else if (job && e.newValue && e.key?.startsWith(Synchro.MARK)) job.kick(); });
    addEventListener('online', () => job?.kick());
    if (/[?&]oobCode=/.test(location.search)) { // retour depuis le lien reçu par e-mail
      link = location.href; history.replaceState(null, '', home() + '#reglages'); App.go({ pid: 'all', view: 'reglages' });
      const m = kv.getItem(MAIL); if (m) { step = 'envoye'; enter(m, link); } else { step = 'confirme'; App.render(); }
    }
    apply();
  }
  return { boot, card, on };
})();
