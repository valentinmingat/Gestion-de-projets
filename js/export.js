/* Exports. App.draws donne le dessin de chaque écran ; il est refait sur fond blanc, puis enregistré
   en image PNG ou en PDF vectoriel, mis en page sur une ou plusieurs feuilles A4 ou A3. */
{
  const { $, esc, ico, toast, slug, openPop, closePop, FONT } = UI, { A, P, U } = App;
  /* Un dessin : { name, title, sub, w, h, body(K) }, et selon les cas
     at(W)   le même, redessiné pour une autre largeur afin de remplir la feuille ; max : échelle maximale
     cuts    hauteurs où une page peut s'arrêter ; head : hauteur de l'en-tête à répéter
     cols    abscisses où un dessin très large peut passer à la ligne (PERT)
     scale   échelle imposée, en points par pixel (compte rendu) ; note : légende sous le dessin */
  const colors = () => { const t = Couleurs.paper(P.theme); return { v: t.v, hue: h => t.hues[h] || t.hues.bleu }; };
  const stamp = o => `${o.sub ? o.sub + '. ' : ''}État au ${UI.D.day(App.now())}`;

  /* Convertisseur PDF et ses polices : chargés au premier export seulement */
  const script = src => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })));
  let ready = null;
  const tools = () => ready ??= (async () => { await script('js/police-pdf.js?v=b8bf6e61'); await script('js/pdf.js?v=7c61867e'); })().catch(e => { ready = null; throw e; });

  /* ---------- Image ---------- */
  async function png(o) {
    const K = colors(), v = K.v, pad = 40, top = 100, W = Math.ceil(o.w + 2 * pad), H = Math.ceil(o.h + top + pad + (o.note ? 24 : 0));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>@font-face{font-family:'IBM Plex Sans';font-weight:400 700;src:url(data:font/woff2;base64,${POLICE})}text{font-family:${FONT};font-size:14px}text:not([fill]){fill:${v.ink}}.halo{paint-order:stroke;stroke:${v.card};stroke-width:4px;stroke-linejoin:round}.s{font-weight:600}</style><rect width="${W}" height="${H}" fill="${v.card}"/>
      <text class="s" x="${pad}" y="52" style="font-size:26px">${esc(o.title)}</text><text x="${pad}" y="76" style="fill:${v.muted}">${esc(stamp(o))}</text><g transform="translate(${pad} ${top})">${o.body(K)}</g>${o.note ? `<text x="${pad}" y="${H - pad + 4}" style="font-size:12.5px;fill:${v.muted}">${esc(o.note)}</text>` : ''}</svg>`;
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const k = Math.min(2, 12000 / Math.max(W, H), Math.sqrt(9e7 / (W * H))), c = Object.assign(document.createElement('canvas'), { width: Math.round(W * k), height: Math.round(H * k) }), x = c.getContext('2d'); x.scale(k, k); x.drawImage(img, 0, 0);
    const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) throw Error('Image trop grande'); return b;
  }

  /* ---------- PDF ---------- */
  const SIZE = { a4: [595.28, 841.89], a3: [841.89, 1190.55] }, M = 30, TOP = 72, GAP = 24;
  /* Mise en page : { o, s : échelle, land : paysage, pages : [[morceaux du dessin et leur place]] }.
     Une seule page tant que le texte y reste lisible, sinon le dessin est coupé là où il l'autorise. */
  function plan(o, room) {
    const one = (o, s, land) => ({ o, s, land, pages: [[{ x: 0, y: 0, w: o.w, h: o.h, left: Math.max(0, (room(land)[0] - o.w * s) / 2), top: 0 }]] });
    const flow = (o, s, land) => { // de haut en bas, en-tête répété
      const head = o.head || 0, full = room(land)[1] / s, pages = []; let y = head; if (o.h <= full + 1) return one(o, s, land);
      while (y < o.h - 1) { const max = y + full - head, c = o.h <= max ? o.h : o.cuts.filter(c => c > y + 1 && c <= max).at(-1) ?? max, r = { x: -20, w: o.w + 60, left: -20 * s }; pages.push([...(head ? [{ ...r, y: 0, h: head, top: 0 }] : []), { ...r, y, h: c - y, top: head * s }]); y = c; }
      return { o, s, land, pages };
    };
    const fold = s => { // de gauche à droite, en bandes empilées (PERT)
      const [w, h] = room(true), b = [], per = Math.floor((h + GAP) / (o.h * s + GAP)); if (per < 1) return null;
      for (let x = 0; x < o.w - 1;) { const max = x + w / s, c = o.w <= max ? o.w : o.cols.filter(c => c > x + 1 && c <= max).at(-1); if (!c) return null; b.push({ x, y: 0, w: c - x, h: o.h, left: 0, top: (b.length % per) * (o.h * s + GAP), last: c === o.w }); x = c; }
      return { o, s, land: true, pages: Array.from({ length: Math.ceil(b.length / per) }, (_, i) => b.slice(i * per, i * per + per)) };
    };
    if (o.scale) return flow(o, o.scale, false);
    if (o.at) { const [w, h] = room(true); for (let s = o.max || .64; s >= .5; s -= .02) { const d = o.at(w / s); if (d.h * s <= h) return one(d, s, true); } if (o.cuts) return flow(o.at(w / .6), .6, true); }
    const [s, land] = [true, false].map(l => { const [w, h] = room(l); return [Math.min(.8, w / o.w, h / o.h), l]; }).sort((a, b) => b[0] - a[0])[0];
    if (s >= .5) return one(o, s, land); if (o.cuts) return flow(o, Math.max(.5, Math.min(.8, room(false)[0] / o.w)), false);
    let best = one(o, s, land), cost = 1 + (.5 - s) * 20; // une page de plus vaut mieux qu'un texte minuscule
    if (o.cols) for (let k = .64; k > s; k -= .02) { const f = fold(k), c = f && f.pages.length + Math.max(0, .5 - k) * 20; if (f && c < cost - 1e-6) { best = f; cost = c; } }
    return best;
  }
  async function pdf(first, format) {
    const [a, b] = SIZE[format], foot = first.note ? M + 16 : M, { o, s, land, pages } = plan(first, l => l ? [b - 2 * M, a - TOP - foot] : [a - 2 * M, b - TOP - foot]), W = land ? b : a, H = land ? a : b;
    const K = colors(), v = K.v, used = { w: new Set(), op: new Set() }, root = PDF.read(o.body(K)), f = x => x.toFixed(2), many = pages.length > 1 || pages[0].length > 1;
    let t = o.title; while (PDF.width(t, 17, 600) > W - 2 * M) t = t.slice(0, -2).trimEnd() + '…';
    const piece = z => `q\n${s.toFixed(4)} 0 0 ${(-s).toFixed(4)} ${f(M + z.left - z.x * s)} ${f(H - TOP - z.top + z.y * s)} cm\n${many ? `${f(z.x)} ${f(z.y)} ${f(z.w)} ${f(z.h)} re W n\n` : ''}${PDF.draw(root, v, used, many ? z : null)}${z.last === false ? '\n' + PDF.draw(PDF.read(`<path d="M${f(z.x + z.w - 1)} 0V${z.h}" stroke="${v['line-strong']}" stroke-dasharray="4 5"/>`), v, used) : ''}\nQ`;
    const text = (x, y, st, s, c, end) => `<text x="${x}" y="${y}" style="font:${st} x" fill="${c}" ${end ? 'text-anchor="end"' : ''}>${esc(s)}</text>`;
    return PDF.file({
      title: `${o.title}, ${o.sub || 'planning'}`, size: [W, H], used,
      pages: pages.map((l, i) => `q\n1 0 0 -1 0 ${H} cm\n${PDF.draw(PDF.read(text(M, 42, '600 17px', t, v.ink) + text(M, 57, '400 9.5px', stamp(o), v.muted) + (pages.length > 1 ? text(W - M, 57, '400 9.5px', `Page ${i + 1} sur ${pages.length}`, v.muted, true) : '') + (o.note ? text(M, H - M, '400 8.5px', o.note, v.muted) : '')), v, used)}\nQ\n${l.map(piece).join('\n')}`)
    });
  }

  /* ---------- Choix du format ---------- */
  const KINDS = [['png', 'image', 'Image PNG', 'À coller dans un diaporama ou un mail'], ['a4', 'file-text', 'PDF au format A4', 'Net à l’impression, texte sélectionnable'], ['a3', 'file-text', 'PDF au format A3', 'Plus de place pour un grand planning']];
  A.exporter = () => openPop(() => $('#b-out'), () => `<div class="mn">${KINDS.map(([k, i, n, h]) => `<button id="x-${k}" data-a="exportTo" data-k="${k}">${ico(i)}<span><b>${n}</b><small>${h}</small></span></button>`).join('')}</div>`, { cls: 'menu', right: true, again: () => ['exporter'] });
  A.exportTo = b => { const k = b.dataset.k, draw = App.draws[U.view]; closePop(); return App.exportAs(k, draw); };
  App.exportAs = async (kind, draw) => {
    toast(kind === 'png' ? 'Préparation de l’image…' : 'Préparation du PDF…');
    try { if (kind !== 'png') await tools(); const o = draw(), f = kind === 'png' ? await png(o) : await pdf(o, kind); await App.save(slug(o.name) + (kind === 'png' ? '.png' : '.pdf'), f); }
    catch (e) { console.error(e); toast('Le fichier n’a pas pu être créé. Réessayez, ou affichez moins de projets.'); }
  };
}
