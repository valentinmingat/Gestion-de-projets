/* Source de js/firebase.js : le strict nécessaire de Firebase, réuni en un seul fichier servi avec le site.
   Pour le reconstruire, voir README.md. EMULATEUR n'est vrai que dans les essais. */
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, collection, doc, onSnapshot, query, where, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';

export function open(config) {
  const app = initializeApp(config), auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }), db = getFirestore(app);
  if (EMULATEUR) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  /* users/{compte}/apps/pilotage/docs/{tasks~t1} : { p: chemin, j: contenu en JSON ou null si supprimé, m: heure de la modification, at: heure du serveur } */
  const col = uid => collection(db, 'users', uid, 'apps', 'pilotage', 'docs'), ref = (uid, p) => doc(col(uid), p.replace('/', '~'));
  const read = d => { let v = null; try { v = d.j ? JSON.parse(d.j) : null; } catch { } return { p: d.p, v, m: d.m || 0 }; };
  return {
    onUser: f => onAuthStateChanged(auth, u => f(u && { uid: u.uid, mail: u.email })),
    sendLink: (mail, url) => sendSignInLinkToEmail(auth, mail, { url, handleCodeInApp: true }),
    isLink: href => isSignInWithEmailLink(auth, href),
    signIn: (mail, href) => signInWithEmailLink(auth, mail, href),
    signOut: () => signOut(auth),
    /* Repère : [secondes, nanosecondes] de l'heure du serveur. Arrondie à la milliseconde, elle ferait relire tout le dernier envoi à chaque ouverture.
       Un nombre est le repère noté par une version précédente (ou 0 : tout lire). */
    listen(uid, since, change, fail) {
      let at = Array.isArray(since) ? new Timestamp(...since) : Timestamp.fromMillis(since);
      return onSnapshot(query(col(uid), where('at', '>', at)), { includeMetadataChanges: true }, s => {
        const items = [];
        s.docChanges().forEach(c => { if (c.type === 'removed' || c.doc.metadata.hasPendingWrites) return; const d = c.doc.data(); items.push(read(d)); if (d.at && d.at > at) at = d.at; });
        change({ items, at: [at.seconds, at.nanoseconds], live: !s.metadata.fromCache });
      }, fail);
    },
    /* Le serveur compare les heures avant d'écrire : une version plus récente n'est jamais recouverte */
    send: (uid, items) => runTransaction(db, async tx => {
      const got = await Promise.all(items.map(x => tx.get(ref(uid, x.p)))), lost = [];
      items.forEach((x, i) => { const d = got[i].data(); if (d && d.m > x.m) lost.push(read(d)); else tx.set(ref(uid, x.p), { p: x.p, j: x.v ? JSON.stringify(x.v) : null, m: x.m, at: serverTimestamp() }); });
      return lost;
    })
  };
}
