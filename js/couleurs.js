/* Couleurs : les thèmes (six teintes chacun, repris du tableau de bord personnel) et les couleurs de projet.
   Tout le reste est calculé ici avec un contraste garanti : 4,5 pour le texte, 3 pour les contours.
   Aucune dépendance au navigateur dans les calculs : testé par test/couleurs.test.js. */
const Couleurs = (() => {
  /* ---------- Outils : mélange, luminance, contraste ---------- */
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const hex = v => '#' + v.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const mix = (a, b, w) => { const B = rgb(b); return hex(rgb(a).map((v, i) => v * w + B[i] * (1 - w))); };
  const lum = h => { const [r, g, b] = rgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  /* Rapproche c de toward, par petits pas, jusqu'au contraste voulu sur chaque fond */
  const ensure = (c, bgs, ratio, toward) => {
    for (let k = 0; k <= 50; k++) { const t = k ? mix(toward, c, k / 50) : c; if (bgs.every(b => contrast(t, b) >= ratio)) return t; }
    return toward;
  };
  /* Couleur OKLCH vers hexadécimal ; la saturation baisse si l'écran ne peut pas l'afficher */
  function oklch(L, C, H) {
    for (let c = C; ; c -= .004) {
      const a = Math.max(0, c) * Math.cos(H * Math.PI / 180), b = Math.max(0, c) * Math.sin(H * Math.PI / 180),
        l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3,
        v = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
      if (c <= 0 || v.every(x => x > -.0005 && x < 1.0005)) return hex(v.map(x => { x = Math.max(0, Math.min(1, x)); return 255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055); }));
    }
  }

  /* ---------- Thèmes ----------
     fond de page, surfaces, encre, accent, accent secondaire, panneau mis en avant */
  const PALETTES = [
    ['lin', 'Lin et vert nacré', 0, '#E8E1D3', '#F4EFE6', '#1E2A22', '#1C542D', '#B08443', '#1C542D'],
    ['sauge', 'Sauge', 0, '#E4E7DC', '#F2F4EC', '#1D2620', '#46664A', '#C29A5B', '#2D4231'],
    ['ble', 'Blé et encre', 0, '#F1E9DA', '#FAF5EC', '#1B2232', '#22375A', '#C58A2E', '#22375A'],
    ['olive', 'Olive et miel', 0, '#ECE7D6', '#F7F3E6', '#23231A', '#5B5E1F', '#D7A63E', '#3A3B17'],
    ['terre', 'Terre cuite', 0, '#EFE2D4', '#F9F1E8', '#2A1E17', '#A4482A', '#5F7F69', '#3B2219'],
    ['abricot', 'Abricot et menthe', 0, '#F8ECE3', '#FEF7F1', '#2A201B', '#B5652A', '#6BA89A', '#2E4A44'],
    ['cerisier', 'Fleur de cerisier', 0, '#F5E7E9', '#FDF5F6', '#2A1C20', '#A8385A', '#8DAF73', '#3D1E2A'],
    ['lavande', 'Lavande', 0, '#ECE8F2', '#F8F6FB', '#221D2C', '#644A99', '#D98FA8', '#2C2340'],
    ['porcelaine', 'Porcelaine', 0, '#E9EDF1', '#F8FAFC', '#18212D', '#2B5A8A', '#D49A3A', '#1D2B40'],
    ['ciel', 'Ciel d’hiver', 0, '#E6EEF2', '#F6FAFB', '#14232B', '#1F6E86', '#E2A03F', '#123441'],
    ['papier', 'Papier', 0, '#ECECE8', '#F9F9F7', '#1A1A1A', '#1A1A1A', '#8C8C88', '#1A1A1A'],
    ['foret', 'Forêt nacrée', 1, '#101C16', '#182820', '#ECE5D6', '#3C8C5A', '#C9A766', '#E8E1D3'],
    ['sapin', 'Sapin et houx', 1, '#0F1F19', '#173026', '#F5EDE2', '#D44A48', '#E8C468', '#F5EDE2'],
    ['bordeaux', 'Bordeaux', 1, '#1C0D10', '#281418', '#F2E5E0', '#C24A45', '#E6C79C', '#F2E5E0'],
    ['cacao', 'Cacao', 1, '#1E1510', '#2A1E17', '#F2E7DA', '#D59C61', '#9BBFD6', '#F2E7DA'],
    ['automne', 'Automne profond', 1, '#1C140F', '#291D15', '#F3E6D5', '#D8812C', '#E2B23E', '#F3E6D5'],
    ['prune', 'Prune', 1, '#1B0F1F', '#27172C', '#F3E7F2', '#C67BB8', '#F0C3D5', '#F3E7F2'],
    ['minuit', 'Soleil de minuit', 1, '#0E1530', '#161F41', '#ECEFF8', '#F0BF4C', '#E2578C', '#ECEFF8'],
    ['encre', 'Encre marine', 1, '#0A1922', '#112533', '#E6F0F4', '#4AB0C4', '#EFC56E', '#E6F0F4'],
    ['matcha', 'Fraise matcha', 1, '#131A11', '#1C2619', '#EDF3E6', '#9AC277', '#F09AAE', '#EDF3E6'],
    ['ardoise', 'Ardoise', 1, '#15171B', '#1E2127', '#ECEDEF', '#88B0F2', '#EE8A80', '#ECEDEF'],
    ['citron', 'Citron vert', 1, '#121411', '#1B1F1A', '#EFF2E8', '#C4F034', '#F25AA0', '#EFF2E8'],
    ['ebene', 'Ébène', 1, '#0C0C0C', '#171717', '#F1F1F1', '#F1F1F1', '#8E8E8E', '#F1F1F1']
  ].map(([id, name, dark, canvas, card, ink, accent, accent2, panel]) => ({ id, name, dark: !!dark, canvas, card, ink, accent, accent2, panel }));
  const palette = id => PALETTES.find(p => p.id === id) || PALETTES[0];

  /* ---------- Couleurs de projet : une teinte, trois nuances selon la criticité ----------
     Le rouge n'est pas proposé : il est réservé au chemin critique et aux retards. */
  const HUES = {
    bleu: { n: 'Bleu', h: 254, c: .13 }, turquoise: { n: 'Turquoise', h: 200, c: .09 }, vert: { n: 'Vert', h: 153, c: .115 }, ocre: { n: 'Ocre', h: 80, c: .12 },
    orange: { n: 'Brique', h: 47, c: .135 }, prune: { n: 'Rose', h: 350, c: .14 }, violet: { n: 'Violet', h: 295, c: .14 }, ardoise: { n: 'Ardoise', h: 256, c: .03 }
  };

  const cache = {};
  const theme = id => cache[id] ??= make(palette(id));
  /* Le même, sur fond blanc, pour les images et les PDF. Un thème sombre passe au lin. */
  const paper = id => cache['papier ' + id] ??= make({ ...palette(palette(id).dark ? 'lin' : id), canvas: '#FFFFFF', card: '#FFFFFF' });
  function make(p) {
    const dark = p.dark, W = '#FFFFFF', B = '#000000', light = dark ? p.ink : p.card, deep = dark ? p.canvas : p.ink;
    const card2 = mix(p.ink, p.card, dark ? .07 : .045), surf = [p.canvas, p.card, card2], read = [...surf, ...surf.map(s => mix(p.ink, s, .06))];
    /* Remplissage portant du texte : on choisit le texte le plus lisible, puis on ajuste le fond s'il le faut */
    const fill = c => { const t = contrast(c, light) >= contrast(c, deep) ? light : deep; return [ensure(c, [t], 4.5, t === light ? B : W), t]; };
    const [accent, onAccent] = fill(p.accent), [accent2, onAccent2] = fill(p.accent2);
    const soft = mix(p.accent, p.card, dark ? .2 : .12), track = mix(p.ink, p.canvas, dark ? .08 : .06);
    const best = contrast(light, p.panel) >= contrast(deep, p.panel) ? light : deep, pInk = ensure(best, [p.panel], 4.5, lum(best) > lum(p.panel) ? W : B);
    const pDark = lum(p.panel) < .3;
    const v = {
      canvas: p.canvas, card: p.card, 'card-2': card2, track, seg: dark ? mix(p.ink, p.card, .18) : p.card, ink: p.ink,
      line: mix(p.ink, p.card, dark ? .16 : .13), 'line-strong': ensure(mix(p.ink, p.card, .4), surf, 3, p.ink),
      muted: ensure(mix(p.ink, p.card, .7), [...read, track, soft], 4.5, p.ink),
      accent, 'on-accent': onAccent, 'accent-soft': soft, 'accent-ink': ensure(p.accent, [...read, soft], 4.5, p.ink),
      'accent-2': accent2, 'on-accent-2': onAccent2, 'accent-2-ink': ensure(p.accent2, read, 4.5, p.ink),
      panel: p.panel, 'panel-ink': pInk, 'panel-muted': ensure(mix(pInk, p.panel, .72), [p.panel], 4.5, pInk), 'panel-accent': ensure(p.accent, [p.panel], 4.5, pInk),
      'panel-line': mix(pInk, p.panel, .22), 'panel-hover': mix(pInk, p.panel, .08), 'panel-alert': ensure(pDark ? '#F2B5A7' : '#B3261E', [p.panel, mix(pInk, p.panel, .08)], 4.5, pInk),
      danger: ensure(dark ? '#F0A39A' : '#B3261E', read, 4.5, p.ink), 'danger-soft': mix(dark ? '#F0A39A' : '#B3261E', p.card, dark ? .16 : .1)
    };
    /* Nuances 1, 2, 3 = criticité faible, moyenne, forte : toujours de la plus claire à la plus foncée, thèmes sombres compris */
    const L = dark ? [.88, .69, .52] : [.83, .56, .37], K = dark ? [.65, 1, .85] : [.55, 1, .9], hues = {};
    for (const [k, { h, c }] of Object.entries(HUES)) {
      const o = {};
      L.forEach((l, i) => {
        const f0 = oklch(l, c * K[i], h), t = contrast(f0, light) >= contrast(f0, deep) ? light : deep;
        o[i + 1] = ensure(f0, [t], 4.5, t === light ? B : W); o['on' + (i + 1)] = t;
      });
      const base = oklch(dark ? .66 : .56, c, h);
      o.line = ensure(base, surf, 3, dark ? W : B); o.soft = mix(o.line, p.card, dark ? .22 : .14);
      o.ink = ensure(base, [...read, o.soft], 4.5, p.ink);
      /* strong : la nuance qui ressort le plus sur le fond, pour les dessins qui ne disent rien de la criticité */
      o.strong = o[dark ? 1 : 3]; o.onStrong = o[dark ? 'on1' : 'on3'];
      hues[k] = o;
    }
    return { id: p.id, name: p.name, dark, v, hues };
  }

  /* Feuille de style d'un thème : variables générales, puis une classe h-… par couleur de projet */
  function css(id) {
    const t = theme(id);
    return `:root{color-scheme:${t.dark ? 'dark' : 'light'};${Object.entries(t.v).map(([k, x]) => `--${k}:${x}`).join(';')}}` +
      Object.entries(t.hues).map(([k, o]) => `.h-${k}{${[1, 2, 3].map(i => `--h${i}:${o[i]};--o${i}:${o['on' + i]}`).join(';')};--hl:${o.line};--hs:${o.soft};--hi:${o.ink};--hb:${o.strong};--ob:${o.onStrong}}`).join('');
  }

  /* ---------- Habillage de la page (navigateur) ----------
     Thème de jour, ou de nuit si l'appareil, ou claude.ai, est en sombre. Appelé dès l'en-tête de index.html. */
  const night = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const pick = p => night() && p?.night !== null ? palette(p?.night || 'foret').id : palette(p?.theme).id;
  function dress(prefs) {
    const id = pick(prefs), txt = css(id); let s = document.getElementById('theme');
    if (!s) document.head.append(s = Object.assign(document.createElement('style'), { id: 'theme' }));
    if (s.textContent !== txt) s.textContent = txt;
    document.documentElement.dataset.mode = palette(id).dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', palette(id).canvas);
  }
  return { PALETTES, HUES, palette, theme, paper, css, mix, contrast, lum, ensure, oklch, night, pick, dress };
})();
if (typeof module !== 'undefined') module.exports = Couleurs;
