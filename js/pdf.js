/* PDF vectoriel. Traduit les dessins SVG des exports (rect, path, circle, text, g) en pages PDF.
   Le texte reste du texte : net à toute échelle, sélectionnable, avec sa police dans le fichier.
   Chargé au premier export, après police-pdf.js. */
const PDF = (() => {
  const n = (v, d = 2) => String(+v.toFixed(d)), hex = v => v.toString(16).padStart(4, '0').toUpperCase(), F = POLICES.pdf;
  const rgb = c => /^#(..)(..)(..)$/.exec(c.length === 4 ? c.replace(/\w/g, '$&$&') : c).slice(1).map(h => n(parseInt(h, 16) / 255, 3)).join(' ');

  /* ---------- Texte : glyphes, largeurs et crénage ---------- */
  const GID = new Map(POLICES.map.flatMap(([c, g, k]) => Array.from({ length: k }, (_, i) => [c + i, g + i])));
  const face = w => w < 450 ? 400 : w < 550 ? 500 : 600, has = c => GID.has(c.codePointAt(0));
  /* Signe absent de la police : son équivalent, ou sa forme décomposée ; les pictogrammes et les marques invisibles sont omis */
  const LIKE = { '⌀': 'Ø', '∅': 'Ø', '⇒': '→', '●': '•', '■': '•', '✗': '×', '✘': '×', '✔': '✓' };
  const known = c => has(c) ? c : LIKE[c] || [...c.normalize('NFKD')].filter(has).join('') || (/[\p{M}\p{Cf}\p{Extended_Pictographic}]/u.test(c) ? '' : '?');
  const ctx = document.createElement('canvas').getContext('2d'), pairs = {};
  const kern = (w, a, b) => pairs[w + a + b] ??= (ctx.font = `${w} 100px ${UI.FONT}`, Math.round((ctx.measureText(a + b).width - ctx.measureText(a).width - ctx.measureText(b).width) * 10));
  /* Suite de glyphes et largeur totale, en millièmes de corps */
  function set(t, w) {
    let run = '', all = 0; const o = [], l = [...[...t.normalize('NFC')].map(known).join('')];
    l.forEach((c, i) => { const g = GID.get(c.codePointAt(0)), k = i + 1 < l.length ? kern(w, c, l[i + 1]) : 0; run += hex(g); all += F[w].w[g] + k; if (k) { o.push(`<${run}>${-k}`); run = ''; } });
    if (run) o.push(`<${run}>`); return { run: `[${o.join('')}]TJ`, w: all };
  }
  const width = (t, size, w = 400) => set(t, face(w)).w * size / 1000;

  /* ---------- Formes ---------- */
  function path(d) {
    const o = [], t = d.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|[a-z]/gi); let i = 0, c, x = 0, y = 0, sx = 0, sy = 0;
    while (i < t.length) {
      if (/^[a-z]$/i.test(t[i])) c = t[i++];
      const r = c >= 'a', X = () => +t[i++] + (r ? x : 0), Y = () => +t[i++] + (r ? y : 0), to = (a, b) => { x = a; y = b; return n(x) + ' ' + n(y); };
      switch (c.toUpperCase()) {
        case 'M': o.push(to(X(), Y()) + ' m'); sx = x; sy = y; c = r ? 'l' : 'L'; break;
        case 'L': o.push(to(X(), Y()) + ' l'); break;
        case 'H': o.push(to(X(), y) + ' l'); break;
        case 'V': o.push(to(x, Y()) + ' l'); break;
        case 'C': { const p = [X(), Y(), X(), Y()]; o.push(p.map(v => n(v)).join(' ') + ' ' + to(X(), Y()) + ' c'); break; }
        case 'Q': { const a = X(), b = Y(), x0 = x, y0 = y, e = X(), f = Y(); o.push([x0 + (a - x0) * 2 / 3, y0 + (b - y0) * 2 / 3, e + (a - e) * 2 / 3, f + (b - f) * 2 / 3].map(v => n(v)).join(' ') + ' ' + to(e, f) + ' c'); break; }
        case 'Z': o.push('h'); x = sx; y = sy; break;
        default: throw Error('Tracé non prévu : ' + c);
      }
    }
    return o.join('\n');
  }
  const K = .5523;
  function box(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); if (!r) return [x, y, w, h].map(v => n(v)).join(' ') + ' re'; const k = r * (1 - K), X = x + w, Y = y + h;
    return path(`M${x + r} ${y}H${X - r}C${X - k} ${y} ${X} ${y + k} ${X} ${y + r}V${Y - r}C${X} ${Y - k} ${X - k} ${Y} ${X - r} ${Y}H${x + r}C${x + k} ${Y} ${x} ${Y - k} ${x} ${Y - r}V${y + r}C${x} ${y + k} ${x + k} ${y} ${x + r} ${y}Z`);
  }
  const disc = (x, y, r) => path(`M${x + r} ${y}C${x + r} ${y + K * r} ${x + K * r} ${y + r} ${x} ${y + r}C${x - K * r} ${y + r} ${x - r} ${y + K * r} ${x - r} ${y}C${x - r} ${y - K * r} ${x - K * r} ${y - r} ${x} ${y - r}C${x + K * r} ${y - r} ${x + r} ${y - K * r} ${x + r} ${y}Z`);

  /* ---------- Du SVG aux instructions PDF ----------
     v : couleurs du thème. z : zone { x, y, w, h } à garder, pour un dessin réparti sur plusieurs bandes ou pages. */
  const read = svg => { const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`, 'image/svg+xml').documentElement; if (d.querySelector('parsererror')) throw Error('Dessin illisible'); return d; };
  function draw(root, v, used, z) {
    const o = [], num = (e, a, d = 0) => +(e.getAttribute(a) ?? d);
    const walk = (e, s) => {
      const g = { ...s }; for (const a of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin']) if (e.hasAttribute(a)) g[a] = e.getAttribute(a);
      const op = num(e, 'opacity', 1), tr = e.getAttribute('transform'), wrap = tr || op !== 1; if (wrap) o.push('q');
      if (op !== 1) { g.op = s.op * op; const k = Math.round(g.op * 100); used.op.add(k); o.push(`/O${k} gs`); }
      for (const [, f, l] of (tr || '').matchAll(/(\w+)\(([^)]*)\)/g)) {
        const [a, b = 0, c = 0] = l.split(/[\s,]+/).map(Number);
        if (f === 'translate') { o.push(`1 0 0 1 ${n(a)} ${n(b)} cm`); g.x += a * g.k; g.y += b * g.k; }
        else if (f === 'scale') { o.push(`${n(a, 4)} 0 0 ${n(a, 4)} 0 0 cm`); g.k *= a; }
        else if (f === 'rotate') { const r = a * Math.PI / 180, C = Math.cos(r), S = Math.sin(r); o.push([C, S, -S, C, b - b * C + c * S, c - b * S - c * C].map(x => n(x, 4)).join(' ') + ' cm'); }
        else throw Error('Transformation non prévue : ' + f);
      }
      const shape = { rect: () => { const w = num(e, 'width'), h = num(e, 'height'); return w > 0 && h > 0 ? box(num(e, 'x'), num(e, 'y'), w, h, num(e, 'rx')) : ''; }, circle: () => disc(num(e, 'cx'), num(e, 'cy'), num(e, 'r')), path: () => path(e.getAttribute('d')) }[e.localName];
      if (shape) {
        const d = shape(), fill = g.fill !== 'none', line = g.stroke && g.stroke !== 'none';
        if (d && (fill || line)) o.push(...(fill ? [rgb(g.fill || v.ink) + ' rg'] : []), ...(line ? [`${rgb(g.stroke)} RG ${n(+(g['stroke-width'] || 1))} w ${g['stroke-linecap'] === 'round' ? 1 : 0} J ${g['stroke-linejoin'] === 'round' ? 1 : 0} j [${g['stroke-dasharray'] || ''}] 0 d`] : []), d, fill ? line ? 'B' : 'f' : 'S');
      } else if (e.localName === 'text') text(e, g);
      else for (const c of e.children) walk(c, g);
      if (wrap) o.push('Q');
    };
    function text(e, g) {
      const st = Object.fromEntries((e.getAttribute('style') || '').split(';').filter(Boolean).map(x => { const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; })), sh = /(\d+) ([\d.]+)px/.exec(st.font || ''), cl = e.getAttribute('class') || '';
      const w = face(+(st['font-weight'] || sh?.[1] || (cl.includes('s') ? 600 : 400))), size0 = parseFloat(st['font-size'] || sh?.[2] || 14), t = e.textContent, y = num(e, 'y'), X = g.x + num(e, 'x') * g.k, Y = g.y + y * g.k; if (!t || z && (X < z.x || X > z.x + z.w || Y < z.y || Y > z.y + z.h)) return;
      const { run, w: em } = set(t, w), wd = em * size0 / 1000, a = e.getAttribute('text-anchor'), x = num(e, 'x') - (a === 'middle' ? wd / 2 : a === 'end' ? wd : 0), c = rgb(st.fill || g.fill || v.ink); used.w.add(w);
      const put = (mode, col) => o.push(`BT /F${w} ${n(size0)} Tf ${mode}Tr ${col} 1 0 0 -1 ${n(x)} ${n(y)} Tm ${run} ET`);
      if (cl.includes('halo')) put('1 ', `${rgb(v.card)} RG 4 w 1 J 1 j [] 0 d`); // liseré qui détache le texte des traits
      put('0 ', c + ' rg'); if (e.getAttribute('text-decoration') === 'line-through') o.push(`${c} RG ${n(size0 / 14)} w [] 0 d ${n(x)} ${n(y - size0 * .3)} m ${n(x + wd)} ${n(y - size0 * .3)} l S`);
    }
    walk(root, { op: 1, k: 1, x: 0, y: 0 }); return o.join('\n');
  }

  /* ---------- Fichier ---------- */
  const enc = new TextEncoder(), utf = t => '<FEFF' + [...Array(t.length).keys()].map(i => hex(t.charCodeAt(i))).join('') + '>';
  async function pack(s) { const u = enc.encode(s); return window.CompressionStream ? [new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), '/Filter/FlateDecode'] : [u, '']; }
  /* pages : instructions de chaque page ; size : [largeur, hauteur] en points ; used : graisses et transparences employées */
  async function file({ title, pages, size, used }) {
    const out = [], at = []; let len = 0; const put = b => { const u = typeof b === 'string' ? enc.encode(b) : b; out.push(u); len += u.length; };
    const obj = (i, dict, data) => { at[i] = len; put(`${i} 0 obj\n<<${dict}${data ? `/Length ${data.length}` : ''}>>\n`); if (data) { put('stream\n'); put(data); put('\nendstream\n'); } put('endobj\n'); };
    put('%PDF-1.5\n%'); put(new Uint8Array([226, 227, 207, 211, 10]));
    const ws = [...used.w].sort(), P0 = 4 + ws.length * 5, ids = pages.map((_, i) => P0 + i * 2), d = new Date(), two = x => String(x).padStart(2, '0');
    obj(1, '/Type/Catalog/Pages 2 0 R/Lang(fr-FR)/ViewerPreferences<</DisplayDocTitle true>>');
    obj(2, `/Type/Pages/Count ${pages.length}/Kids[${ids.map(i => i + ' 0 R').join(' ')}]`);
    obj(3, `/Title${utf(title)}/Creator${utf('Pilotage projets')}/CreationDate(D:${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())})`);
    const uni = new Map(); [...GID].sort((a, b) => a[0] - b[0]).forEach(([c, g]) => { if (!uni.has(g)) uni.set(g, c); }); const chars = [...uni].map(([g, c]) => `<${hex(g)}><${hex(c)}>`), blocks = []; while (chars.length) { const b = chars.splice(0, 100); blocks.push(`${b.length} beginbfchar\n${b.join('\n')}\nendbfchar`); }
    const map = await pack(`/CIDInit/ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def\n/CMapName/Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000><FFFF>\nendcodespacerange\n${blocks.join('\n')}\nendcmap\nCMapName currentdict/CMap defineresource pop\nend\nend`);
    ws.forEach((w, i) => {
      const f = F[w], b = 4 + i * 5, name = '/PLEXSA+IBMPlexSans-' + { 400: 'Regular', 500: 'Medium', 600: 'SemiBold' }[w], ttf = Uint8Array.from(atob(f.z), c => c.charCodeAt(0));
      obj(b, `/Type/Font/Subtype/Type0/BaseFont${name}/Encoding/Identity-H/DescendantFonts[${b + 1} 0 R]/ToUnicode ${b + 4} 0 R`);
      obj(b + 1, `/Type/Font/Subtype/CIDFontType2/BaseFont${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/CIDToGIDMap/Identity/FontDescriptor ${b + 2} 0 R/W[0[${f.w.join(' ')}]]`);
      obj(b + 2, `/Type/FontDescriptor/FontName${name}/Flags 4/FontBBox[${f.box.join(' ')}]/ItalicAngle 0/Ascent ${f.up}/Descent ${f.down}/CapHeight ${f.cap}/StemV ${w / 5}/FontFile2 ${b + 3} 0 R`);
      obj(b + 3, `/Length1 ${f.n}/Filter/FlateDecode`, ttf); obj(b + 4, map[1], map[0]);
    });
    const res = `/Resources<</Font<<${ws.map((w, i) => `/F${w} ${4 + i * 5} 0 R`).join('')}>>/ExtGState<<${[...used.op].map(k => `/O${k}<</ca ${k / 100}/CA ${k / 100}>>`).join('')}>>>>`;
    for (let i = 0; i < pages.length; i++) { const [z, f] = await pack(pages[i]); obj(ids[i], `/Type/Page/Parent 2 0 R/MediaBox[0 0 ${n(size[0])} ${n(size[1])}]${res}/Contents ${ids[i] + 1} 0 R`); obj(ids[i] + 1, f, z); }
    const x = len, N = at.length; put(`xref\n0 ${N}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(out, { type: 'application/pdf' });
  }
  return { read, draw, file, width };
})();
