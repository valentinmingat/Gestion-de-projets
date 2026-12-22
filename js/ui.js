/* Boîte à outils de l'interface : dates, icônes, petits composants, mise à jour du DOM
   sans tout recréer (le focus, le défilement et les animations sont conservés),
   bulles, fenêtres et messages. */
const UI = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').trim();
  const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^(.{0,60})(-.*)?$/, '$1').slice(0, 60) || 'projets'; // coupé entre deux mots
  /* Nombres à la française : val pour un champ (« -0,5 »), dec pour un texte (« −0,5 ») ; num relit ce qui est tapé, ou rend null */
  const val = v => String(Core.r2(v)).replace('.', ','), dec = v => val(v).replace('-', '−');
  const num = v => { const m = String(v ?? '').replace(/\s/g, '').replace(/[−–]/g, '-').replace(',', '.').match(/^([+-]?(?:\d+\.?\d*|\.\d+))(?:j|jours?)?$/i); return m ? Core.r2(+m[1]) : null; };
  const plural = (n, a, b = a + 's') => dec(n) + ' ' + (Math.abs(n) >= 2 ? b : a);
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  /* ---------- Dates (un jour = un entier, voir core.js) ---------- */
  const fmt = o => { const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }); return n => f.format(new Date(n * 864e5)).replace(/(^|\D)1 (?=\p{L})/u, '$11er '); };
  const D = {
    short: fmt({ day: 'numeric', month: 'short' }), full: fmt({ day: 'numeric', month: 'short', year: 'numeric' }), num: fmt({ day: '2-digit', month: '2-digit' }),
    week: fmt({ weekday: 'short', day: 'numeric', month: 'short' }), long: fmt({ weekday: 'long', day: 'numeric', month: 'long' }), day: fmt({ day: 'numeric', month: 'long', year: 'numeric' }),
    month: fmt({ month: 'long', year: 'numeric' }), mon: fmt({ month: 'short' }),
    rel(n, now = Core.today()) { const d = n - now; return d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : d === -1 ? 'hier' : d > 0 ? `dans ${d} j` : `il y a ${-d} j`; },
    span(a, b) { const [x, y] = [a, b].map(n => new Date(n * 864e5)); return a === b ? D.short(a) : x.getUTCMonth() === y.getUTCMonth() && b - a < 31 ? `${x.getUTCDate() === 1 ? '1er' : x.getUTCDate()} au ${D.short(b)}` : `${D.short(a)} au ${D.short(b)}`; }
  };

  /* ---------- Petits composants ---------- */
  const ico = (n, s = 18) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n] || ''}</svg>`;
  const ib = (icon, label, attrs = '', s = 18) => `<button type="button" class="ib" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${ico(icon, s)}</button>`;
  /* Anneau d'avancement */
  const ring = (v, s = 20, w = 3) => {
    const r = (s - w) / 2, c = 2 * Math.PI * r, m = s / 2;
    return `<svg class="ring" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true"><circle cx="${m}" cy="${m}" r="${r}" stroke-width="${w}"/><circle class="v" cx="${m}" cy="${m}" r="${r}" stroke-width="${w}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(2)}" transform="rotate(-90 ${m} ${m})"/></svg>`;
  };
  const initials = n => n ? n.split(/[\s-]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() : '?';
  const avatar = n => `<span class="av${n ? '' : ' no'}" aria-hidden="true">${n ? esc(initials(n)) : ico('user', 13)}</span>`;
  /* Sélecteur segmenté : options = [[valeur, libellé], …] */
  const seg = (id, opts, val, act, label, cls = '', attrs = '') => `<div class="seg ${cls}" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button type="button" id="${id}-${v}" data-a="${act}" data-v="${v}" ${attrs} aria-pressed="${String(v) === String(val)}">${t}</button>`).join('')}</div>`;
  const tog = (id, on, act, label, hint = '', attrs = '') => `<button type="button" class="tog" role="switch" id="${id}" aria-checked="${!!on}" data-a="${act}" ${attrs}><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span><i></i></button>`;
  const field = (label, ctl, hint = '', cls = '') => `<label class="fd ${cls}"><span>${label}</span>${ctl}${hint ? `<small>${hint}</small>` : ''}</label>`;
  const blank = (title, txt = '', act = '') => `<div class="blank"><p>${title}</p>${txt ? `<span>${txt}</span>` : ''}${act ? `<div>${act}</div>` : ''}</div>`;
  const kbd = k => `<kbd>${k}</kbd>`;

  /* ---------- Mise à jour du DOM : on compare et on ne change que ce qui diffère ---------- */
  let typing = null; // champ dont la saisie n'est pas encore validée : on n'y touche pas
  const key = n => n.nodeType === 1 ? n.id || n.getAttribute('data-key') || '' : '';
  function sync(a, b) {
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    for (let i = a.attributes.length; i--;) { const n = a.attributes[i].name; if (!b.hasAttribute(n) && !(n === 'open' && a.localName === 'details')) a.removeAttribute(n); }
    if (b.hasAttribute('data-raw')) return; // contenu géré ailleurs
    const tag = a.localName;
    if (tag === 'input') {
      if (/checkbox|radio/.test(a.type)) { if (!a.hasAttribute('data-free')) a.checked = b.checked; }
      else if (a !== typing && a.type !== 'file' && !a.hasAttribute('data-free')) { const v = b.getAttribute('value') ?? ''; if (a.value !== v) a.value = v; }
      return;
    }
    if (tag === 'textarea') { const v = b.defaultValue; if (a.defaultValue !== v) a.defaultValue = v; if (a !== typing && !a.hasAttribute('data-free') && a.value !== v) a.value = v; return; }
    kids(a, b);
    if (tag === 'select' && !a.hasAttribute('data-free') && a.value !== b.value) a.value = b.value;
  }
  function kids(a, b) {
    let cur = a.firstChild; const known = new Map();
    for (let c = cur; c; c = c.nextSibling) { const k = key(c); if (k) known.set(k, c); }
    for (let n = b.firstChild, next; n; n = next) {
      next = n.nextSibling;
      const k = key(n); let m = null;
      if (k) { m = known.get(k); if (m && m.nodeName !== n.nodeName) m = null; }
      else { let c = cur; while (c && key(c)) c = c.nextSibling; if (c && c.nodeName === n.nodeName) m = c; }
      if (!m) { a.insertBefore(n, cur); continue; }
      if (m === cur) cur = cur.nextSibling;
      else if (a.moveBefore) a.moveBefore(m, cur); else a.insertBefore(m, cur);
      if (n.nodeType === 1) sync(m, n); else if (m.data !== n.data) m.data = n.data;
    }
    while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
  }
  const tpl = document.createElement('template');
  function morph(el, html, svg) {
    if (!el) return;
    const act = document.activeElement, id = el.contains(act) && act.id;
    tpl.innerHTML = svg ? `<svg>${html}</svg>` : html;
    kids(el, svg ? tpl.content.firstChild : tpl.content);
    if (id && document.activeElement !== act) document.getElementById(id)?.focus({ preventScroll: true });
  }
  const sizing = CSS.supports('field-sizing', 'content');
  const grow = () => { if (!sizing) $$('textarea.auto').forEach(t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }); };
  /* Zones qui défilent dans la page : le bas s'estompe tant qu'il reste du contenu dessous */
  const more = el => el.toggleAttribute('data-more', el.scrollHeight - el.scrollTop - el.clientHeight > 2);
  const areas = () => $$('.sa').forEach(more);

  /* ---------- Bulle ancrée à un élément ---------- */
  let pop = null;
  const popEl = () => $('#pop'), dlgEl = () => $('#dlg');
  /* Au-dessus de tout ; placé dans la fenêtre ouverte, seule zone cliquable tant qu'elle est là */
  const raise = el => { const h = dlgEl().open ? dlgEl() : document.body; lower(el); if (el.parentNode !== h) h.append(el); el.hidden = false; el.showPopover?.(); };
  const lower = el => { if (el.matches(':popover-open')) el.hidePopover(); el.hidden = true; };
  function openPop(at, html, o = {}) {
    if (pop) closePop(false);
    pop = { at, html, from: document.activeElement, ...o };
    const el = popEl(); el.innerHTML = ''; el.className = 'pop ' + (o.cls || ''); raise(el);
    paintPop(); if (!pop) return;
    if (o.focus !== false) ($('[autofocus]', el) || $('input:not([type=hidden]),select,textarea,button', el))?.focus({ preventScroll: true });
  }
  function paintPop() {
    if (!pop) return;
    const h = pop.html(); if (h == null) return closePop();
    morph(popEl(), h); grow(); placePop();
  }
  function placePop() {
    if (!pop) return;
    const el = popEl();
    let r = typeof pop.at === 'function' ? pop.at() : pop.at; if (r?.getBoundingClientRect) r = r.isConnected ? r.getBoundingClientRect() : null;
    r = pop.last = r || pop.last; if (!r) return closePop(); // l'élément a disparu de l'écran : la bulle reste où elle était
    const w = el.offsetWidth, h = el.offsetHeight, m = 10, below = r.bottom + 8 + h <= innerHeight - m, above = r.top - 8 - h >= m;
    let x = pop.right ? r.right - w : r.left, y = below ? r.bottom + 8 : above ? r.top - 8 - h : Math.max(m, innerHeight - h - m);
    if (!below && !above) x = r.right + 10 + w < innerWidth ? r.right + 10 : r.left - 10 - w > 0 ? r.left - 10 - w : x;
    el.style.left = Math.round(Math.max(m, Math.min(innerWidth - w - m, x))) + 'px'; el.style.top = Math.round(y) + 'px';
  }
  function closePop(back = true) {
    if (!pop) return; const p = pop; pop = null;
    const el = popEl(), inside = el.contains(document.activeElement); p.leave?.(); lower(el); el.innerHTML = ''; p.close?.();
    if (back && inside && p.from?.isConnected) p.from.focus({ preventScroll: true });
  }

  /* ---------- Fenêtres : une pile, pour revenir à la précédente en fermant ---------- */
  const stack = [], body = () => $('#dlg-in');
  const leave = () => stack.at(-1)?.leave?.(); // un texte en attente (une note) est gardé avant que la fenêtre change ou se ferme
  function openDlg(o) { // { title, html, foot, wide, cls, leave, key }
    closePop(false); leave();
    if (stack.length && o.key && stack.at(-1).key === o.key) stack.pop();
    else if (stack.length) { stack.at(-1).top = $('.db', body())?.scrollTop; if (!o.over) stack.length = 0; }
    stack.push(o); show(o);
  }
  function show(o, back) {
    const d = dlgEl(); body().innerHTML = ''; d.className = `${o.wide ? 'wide ' : ''}${o.cls || ''}`; paintDlg();
    if (!d.open) d.showModal();
    const b = $('.db', d); if (b) b.scrollTop = back ? o.top || 0 : 0;
    grow(); areas();
    if (!back) ($('[autofocus]', d) || $('.db input:not([type=hidden]),.db select,.db textarea', d) || $('.db button', d))?.focus({ preventScroll: true });
  }
  function paintDlg() {
    const o = stack.at(-1); if (!o) return;
    const v = x => typeof x === 'function' ? x() : x || '', main = v(o.html); if (main == null) return closeDlg();
    const foot = v(o.foot);
    morph(body(), `<header>${v(o.pre)}<h2>${v(o.title)}</h2>${v(o.tools)}${ib('x', 'Fermer', 'data-a="closeDlg" id="dlg-x"', 20)}</header>
      <div class="db">${main}</div>${foot ? `<footer>${foot}</footer>` : ''}`);
  }
  function closeDlg(all) {
    leave(); stack.pop(); const d = dlgEl();
    if (stack.length && all !== true) return show(stack.at(-1), true);
    stack.length = 0; const t = $('#toast'), up = t.matches(':popover-open'); if (d.open) d.close(); body().innerHTML = ''; if (up) raise(t);
  }

  /* ---------- Messages, au-dessus de tout, avec « Annuler » ---------- */
  let timer = 0;
  function toast(msg, undo) {
    const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-a="undo">Annuler</button>' : ''}`; raise(el);
    clearTimeout(timer); timer = setTimeout(untoast, undo ? 7000 : 5200);
  }
  const untoast = () => lower($('#toast'));
  /* La police du site, aussi pour mesurer un texte avant de le dessiner et pour les exports */
  const FONT = "'IBM Plex Sans','Segoe UI',system-ui,sans-serif";
  /* Petite étiquette qui suit la souris pendant un glisser */
  function tip(e, html) {
    const el = $('#tip'); el.hidden = !html; if (!html) return;
    el.innerHTML = html; el.style.left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, e.clientX + 14)) + 'px'; el.style.top = Math.max(8, e.clientY - el.offsetHeight - 16) + 'px';
  }

  return {
    $, $$, esc, norm, slug, plural, val, dec, num, cap, D, ico, ib, ring, initials, avatar, seg, tog, field, blank, kbd, morph, grow, areas, more, tip, toast, untoast,
    set typing(v) { typing = v; }, get typing() { return typing; },
    FONT, openPop, paintPop, placePop, closePop, get pop() { return pop; }, openDlg, paintDlg, closeDlg, get dlg() { return stack.at(-1); }
  };
})();
