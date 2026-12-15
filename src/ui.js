{
const $ = id => document.getElementById(id);
const nf = v => (v < -0.5 ? '−' : '') + Math.abs(Math.round(v)).toLocaleString('en-US').replace(/,/g, ' ');
const f2 = v => v.toFixed(2);
const num = id => parseFloat($(id).value);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const tick = () => new Promise(r => setTimeout(r, 0));
const IDS = ['pton', 'psig', 'peAL', 'peAR', 'peHA', 'peHB', 'peHC', 'peL1', 'peL2', 'plow', 'pinf', 'L', 'nl', 'udl', 'gon', 'tson', 'fG', 'fQ', 'a1', 'a2', 'a1min', 'a1max', 'a2min', 'a2max', 'sym', 'db', 'dh', 'cb', 'ct', 'cH', 'gc', 'tx'];
try { const s = JSON.parse(localStorage.getItem('deckopt4') || 'null'); if (s) for (const k of IDS) if (k in s) { const el = $(k); if (el.type === 'checkbox') el.checked = s[k]; else el.value = s[k]; } } catch (e) {}
const save = () => { try { const o = {}; for (const k of IDS) { const el = $(k); o[k] = el.type === 'checkbox' ? el.checked : el.value; } localStorage.setItem('deckopt4', JSON.stringify(o)); } catch (e) {} };

let R = null, S = null, P = null, OPT = null, running = false;

function limits() {
  const L = num('L'), xB = L / 2;
  if ($('sym').checked) { $('a2min').value = $('a1min').value; $('a2max').value = $('a1max').value; }
  ['a2min', 'a2max'].forEach(k => ($(k).disabled = $('sym').checked));
  const r1 = [Math.max(0, num('a1min')), Math.min(num('a1max'), xB - 1)], r2 = [Math.max(0, num('a2min')), Math.min(num('a2max'), L - xB - 1)];
  if ($('sym').checked) r1[1] = r2[1] = Math.min(r1[1], r2[1]);
  [['a1', r1], ['a2', r2]].forEach(([k, r]) => { const s = $(k); s.min = r[0]; s.max = Math.max(r[0], r[1]); s.value = clamp(+s.value, r[0], Math.max(r[0], r[1])); });
  if ($('sym').checked) $('a2').value = $('a1').value;
  $('tx').max = L; $('tx').value = clamp(+$('tx').value, -1.2, L);
}
function params() {
  const L = num('L'), xB = L / 2, a1 = +$('a1').value, a2 = +$('a2').value, b = num('db'), h = num('dh');
  return { L, xB, a1, a2, x: [a1, xB, L - a2], E: 33e6, deck: { b, h },
    col: { b: num('cb'), t: num('ct'), H: num('cH'), ...LAYOUTS[layout()] },
    g: $('gon').checked ? b * h * num('gc') : 0, gam: { Gsup: fac('fG'), Ginf: fac('fG'), Q: fac('fQ'), P: 1 }, lm1: lm1(b),
    pt: $('pton').checked ? { sigma: num('psig') || 0, eA: [num('peAL') || 0, num('peAR') || 0], eH: [num('peHA') || 0, num('peHB') || 0, num('peHC') || 0],
      eL: [num('peL1') || 0, num('peL2') || 0], low: clamp(num('plow') || 0.5, 0.05, 0.95), infl: clamp(num('pinf') || 0.2, 0.01, 0.99) } : null };
}
function lm1(b) {
  const n = clamp(Math.round(num('nl')) || 1, 1, 20), on = $('udl').checked, lanes = [];
  for (let i = 0; i < n; i++) lanes.push({ Q: [300, 200, 100][i] || 0, q: i ? 2.5 : 9, w: 3 });
  const rem = Math.max(0, b - 3 * n);
  const ts = $('tson').checked;
  return { n, rem, ts, axle: ts ? lanes.reduce((s, l) => s + l.Q, 0) : 0, q: on ? lanes.reduce((s, l) => s + l.q * l.w, 0) + 2.5 * rem : 0, on };
}
const MODES = { maxgap: ['max ||M<sub>hog,i</sub>| − M<sub>sag</sub>|', 'max gap'], abs: ['RMS (|M<sub>hog,i</sub>| − M<sub>sag</sub>)', 'RMS gap'], mean: ['mean ||M<sub>hog,i</sub>| − M<sub>sag</sub>|', 'mean gap'], minmax: ['max(|M<sub>hog,i</sub>|, M<sub>sag</sub>)', 'largest |M|'] };
const FX = {
  maxgap: 'min&nbsp; max<sub>i</sub> | |M<sub>hog,i</sub>| − M<sub>sag</sub> |',
  abs: 'min&nbsp; √( ⅓ Σ<sub>i</sub> ( |M<sub>hog,i</sub>| − M<sub>sag</sub> )² )',
  mean: 'min&nbsp; ⅓ Σ<sub>i</sub> | |M<sub>hog,i</sub>| − M<sub>sag</sub> |',
  minmax: 'min&nbsp; max( |M<sub>hog,A</sub>|, |M<sub>hog,B</sub>|, |M<sub>hog,C</sub>|, M<sub>sag</sub> )' };
const showFx = () => { $('fx').innerHTML = FX[mode()] + (mode() === 'minmax' ? '' : '<div style="font-size:12px;color:var(--mute)">i = A, B, C</div>'); };
const LAYOUTS = {
  rigid: { top: ['mono', 'mono', 'mono'], base: ['fixed', 'fixed', 'fixed'] },
  hinged: { top: ['bearing', 'mono', 'bearing'], base: ['pinned', 'fixed', 'pinned'] },
  pinbase: { top: ['mono', 'mono', 'mono'], base: ['pinned', 'pinned', 'pinned'] } };
const layout = () => (document.querySelector('input[name=lay]:checked') || {}).value || 'rigid';
const mode = () => (document.querySelector('input[name=obj]:checked') || {}).value || 'maxgap';
const fac = id => { const v = num(id); return Number.isFinite(v) && v >= 0 ? v : 1; };
const meshE = L => Math.max(0.25, L / 400);
const snap = () => { const t = +$('tx').value; const gG = P.gam.Gsup, gQ = P.gam.Q; S = FE.snapshot(P, meshE(P.L), gG * P.g + gQ * P.lm1.q, [{ x: t, P: gQ * P.lm1.axle }, { x: t + 1.2, P: gQ * P.lm1.axle }]); };

let pendFull = false, sched = false;
function update(full = true) {
  pendFull = pendFull || full; if (sched) return; sched = true;
  requestAnimationFrame(() => {
    sched = false; const f = pendFull; pendFull = false;
    try { limits(); P = params(); if (f || !R) R = FE.analyze(P, meshE(P.L)); snap(); render(); save(); }
    catch (err) { $('status').textContent = 'Model error: ' + err.message; }
  });
}

function render() {
  $('a1v').textContent = f2(P.a1) + ' m · x₁ = ' + f2(P.x[0]) + ' m';
  $('a2v').textContent = f2(P.a2) + ' m · x₃ = ' + f2(P.x[2]) + ' m';
  const t = +$('tx').value;
  $('txv').textContent = f2(t) + ' m and ' + f2(t + 1.2) + ' m';
  const L1 = P.lm1;
  $('combo').textContent = `${f2(P.gam.Gsup)}·G + ${f2(P.gam.Q)}·LM1` + (P.pt ? ' + PT' : '');
  $('keypt').style.display = P.pt ? '' : 'none';
  if (S.pt) { const t = S.pt.t, A = P.deck.b * P.deck.h, out = t.pts.some(q => Math.abs(q.e) > P.deck.h / 2);
    $('ptinfo').textContent = `P = ${f2(P.pt.sigma)} MPa × ${f2(A)} m² = ${nf(S.pt.P)} kN · ΣV = ${t.sum.toFixed(1)} kN` + (out ? ' · e outside deck!' : ''); }
  else $('ptinfo').textContent = '';

  const dev = R.H.map(h => (R.S > 0.5 ? (h - R.S) / R.S : NaN)), md = Math.max(...dev.map(Math.abs));
  if (OPT && !running && OPT.key !== keyOf()) $('status').textContent = 'Inputs changed';
  const isOpt = OPT && Math.abs(OPT.a1 - P.a1) < 0.006 && Math.abs(OPT.a2 - P.a2) < 0.006 && OPT.key === keyOf();
  $('headline').textContent = (isOpt ? 'Best layout: ' : 'Layout: ') + 'a₁ = ' + f2(P.a1) + ' m, a₂ = ' + f2(P.a2) + ' m · max |M_hog| − M_sag: ' + nf(Math.max(...R.H.map(h => Math.abs(h - R.S)))) + ' kNm';
  const rows = R.H.map((h, i) => ({ n: '|M<sub>hog</sub>| at ' + 'ABC'[i], v: h, d: dev[i] }));
  const sp = R.spanSag[0].v >= R.spanSag[1].v ? 0 : 1;
  rows.push({ n: 'M<sub>sag</sub>, span ' + (sp + 1), v: R.S, d: null });
  const mx = Math.max(...rows.map(r => r.v)) || 1;
  $('bars').innerHTML = rows.map(r => `<div class="bar"><div>${r.n}</div><div class="t"><i style="width:${(r.v / mx * 100).toFixed(2)}%;${r.d === null ? 'background:var(--acc)' : ''}"></i><s style="left:${(R.S / mx * 100).toFixed(2)}%"></s></div><div class="v num">${nf(r.v)} kNm</div><div class="d num">${r.d === null ? 'target' : (Number.isFinite(r.d) ? (r.d > 0 ? '+' : '') + (r.d * 100).toFixed(1) + ' %' : '–')}</div></div>`).join('');

  drawDeck();
}
const keyOf = () => JSON.stringify([mode(), P.pt, P.L, P.deck, P.col, P.g, P.lm1, P.gam, $('a1').min, $('a1').max, $('a2').min, $('a2').max, $('sym').checked]);

let lastW = 0;
function drawDeck() {
  const s = $('deck'), fig = $('deckfig'), W = s.clientWidth; if (!R || !S || !W) return;
  lastW = W;
  const narrow = W < 520, pl = 26, pr = 26, sx = (W - pl - pr) / P.L, X = x => pl + x * sx;
  let maxH = 1, maxS = 1;
  R.deck.forEach(d => { maxH = Math.max(maxH, -d.dmin); maxS = Math.max(maxS, d.dmax); });
  for (const v of S.M) { maxH = Math.max(maxH, -v); maxS = Math.max(maxS, v); }
  if (S.MP) for (const v of S.MP) { maxH = Math.max(maxH, -v); maxS = Math.max(maxS, v); }
  const k = clamp(W * 0.12, 60, 120) / Math.max(maxH, maxS);
  const T = S.pt ? 150 : 0;
  const yTan = 64 + T, yQ = 92 + T, yG = 120 + T, yD = yG + 36 + maxH * k, Hc = P.col.H * sx, yb = yD + Hc;
  const yDim = Math.max(yD + maxS * k, yb + 10) + 26, Ht = yDim + 30;
  if (Math.abs(fig.clientHeight - Ht) > 1) fig.style.height = Ht + 'px';
  const Y = m => yD + m * k;
  let o = '';
  // envelope (dashed)
  const pth = key => R.deck.map((d, i) => (i ? 'L' : 'M') + X(d.x).toFixed(1) + ',' + Y(d[key]).toFixed(1)).join('');
  o += `<path d="${pth('dmax')}" fill="none" stroke="var(--mute)" stroke-width="1.3" stroke-dasharray="4 3"/><path d="${pth('dmin')}" fill="none" stroke="var(--mute)" stroke-width="1.3" stroke-dasharray="4 3"/>`;
  // current deck moment
  let d = `M${X(0)},${yD}`; for (let i = 0; i < S.M.length; i++) d += `L${X(S.sx[i]).toFixed(1)},${Y(S.M[i]).toFixed(1)}`; d += `L${X(P.L)},${yD}Z`;
  o += `<path d="${d}" fill="var(--des)" fill-opacity=".28" stroke="var(--des)" stroke-width="2" stroke-linejoin="round"/>`;
  // columns' moments (same scale, drawn sideways; + to the right)
  P.x.forEach((x, c) => {
    const cx = X(x), mb = S.C[2 * c], mt = S.C[2 * c + 1];
    o += `<path d="M${cx},${yD}L${cx + mt * k},${yD}L${cx + mb * k},${yb}L${cx},${yb}Z" fill="var(--des)" fill-opacity=".28" stroke="var(--des)" stroke-width="2" stroke-linejoin="round"/>`;
    const tx = cx + mb * k + (mb >= 0 ? 6 : -6);
    if (Math.abs(mb) > 0.5) o += `<text x="${tx}" y="${yb - 6}" text-anchor="${mb >= 0 ? 'start' : 'end'}" font-size="11" style="fill:var(--des)">${nf(mb)}</text>`;
  });
  // post-tensioning: PT-only moment line, tendon band and equivalent loads
  if (S.pt && S.MP) {
    const PC = '#d6336c', t = S.pt.t;
    let mp = ''; for (let i = 0; i < S.MP.length; i++) mp += (i ? 'L' : 'M') + X(S.sx[i]).toFixed(1) + ',' + Y(S.MP[i]).toFixed(1);
    o += `<path d="${mp}" fill="none" stroke="${PC}" stroke-width="2"/>`;
    const yc = 30, hh = 13, ey = ev => yc - ev / (P.deck.h / 2) * hh;
    o += `<rect x="${X(0)}" y="${yc - hh}" width="${X(P.L) - X(0)}" height="${2 * hh}" fill="var(--zone)" stroke="var(--ink)" stroke-width="1"/>`;
    let tp = ''; for (let j = 0; j <= 400; j++) { const x = P.L * j / 400; tp += (j ? 'L' : 'M') + X(x).toFixed(1) + ',' + ey(t.ecc(x)).toFixed(1); }
    o += `<path d="${tp}" fill="none" stroke="${PC}" stroke-width="2"/>`;
    t.pts.forEach(q => (o += `<path d="M${X(q.x) - 4},${ey(q.e) - 4}l8,8M${X(q.x) - 4},${ey(q.e) + 4}l8,-8" stroke="${PC}" stroke-width="2.2"/>`));
    const yb0 = 100, wmax = Math.max(...t.segs.map(sg => Math.abs(sg.w)), 1e-9), bh = 30;
    t.segs.forEach(sg => {
      if (Math.abs(sg.w) < 1e-9) return;
      const x0 = X(sg.u0), x1 = X(sg.u1), hgt = sg.w / wmax * bh, up = sg.w > 0, col = up ? PC : '#257de0';
      o += `<rect x="${x0}" y="${Math.min(yb0, yb0 - hgt)}" width="${x1 - x0}" height="${Math.abs(hgt)}" fill="${col}" fill-opacity=".12" stroke="${col}" stroke-width="1"/>`;
      const m = Math.max(1, Math.round((x1 - x0) / 16));
      for (let j = 0; j < m; j++) { const ax = x0 + (j + 0.5) * (x1 - x0) / m, tip = up ? yb0 - hgt : yb0 - hgt; o += `<line x1="${ax}" x2="${ax}" y1="${yb0}" y2="${tip}" stroke="${col}" stroke-width="1"/><path d="M${ax - 2.5},${tip + (up ? 4 : -4)}l2.5,${up ? -4 : 4}l2.5,${up ? 4 : -4}" fill="none" stroke="${col}" stroke-width="1"/>`; }
      if (x1 - x0 > 40) o += `<text x="${(x0 + x1) / 2}" y="${up ? yb0 - hgt - 4 : yb0 - hgt + 13}" text-anchor="middle" font-size="11" style="fill:${col}">${sg.w > 0 ? '+' : ''}${sg.w.toFixed(1)}</text>`;
    });
    o += `<line x1="${X(0)}" x2="${X(P.L)}" y1="${yb0}" y2="${yb0}" stroke="var(--ink)" stroke-width="1"/>`;
    [[t.xL, t.V0, 'start'], [t.xR, t.V1, 'end']].forEach(([x, V, an]) => { if (Math.abs(V) < 1e-6) return; const tip = yb0 - Math.sign(V) * (bh + 8);
      o += `<line x1="${X(x)}" x2="${X(x)}" y1="${yb0}" y2="${tip}" stroke="var(--ink)" stroke-width="2"/><path d="M${X(x) - 4},${tip + Math.sign(V) * 6}l4,${-Math.sign(V) * 6}l4,${Math.sign(V) * 6}" fill="none" stroke="var(--ink)" stroke-width="2"/><text x="${X(x) + (an === 'start' ? 6 : -6)}" y="${tip + (V > 0 ? 4 : 2)}" text-anchor="${an}" font-size="11" font-weight="600">V = ${V > 0 ? '+' : ''}${nf(V)} kN</text>`; });
    o += `<text x="${X(0)}" y="${yc - hh - 4}" font-size="12" font-weight="600" style="fill:${PC}">Tendon, P = ${nf(S.pt.P)} kN (e exaggerated) · equivalent loads [kN/m]</text>`;
  }
  // structure in black
  o += `<line x1="${X(0)}" x2="${X(P.L)}" y1="${yD}" y2="${yD}" stroke="var(--ink)" stroke-width="3" stroke-linecap="square"/>`;
  P.x.forEach((x, c) => {
    const cx = X(x);
    const tp = P.col.top[c], bs = P.col.base[c];
    o += `<line x1="${cx}" x2="${cx}" y1="${yD}" y2="${yb}" stroke="var(--ink)" stroke-width="3"/>`;
    if (bs === 'fixed') { o += `<line x1="${cx - 14}" x2="${cx + 14}" y1="${yb}" y2="${yb}" stroke="var(--ink)" stroke-width="2"/>`; for (let q = -12; q <= 15; q += 6) o += `<line x1="${cx + q}" y1="${yb}" x2="${cx + q - 5}" y2="${yb + 6}" stroke="var(--ink)" stroke-width="1.2"/>`; }
    else { o += `<circle cx="${cx}" cy="${yb}" r="4" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><path d="M${cx},${yb + 4}l-8,10h16z" fill="none" stroke="var(--ink)" stroke-width="1.6"/><line x1="${cx - 13}" x2="${cx + 13}" y1="${yb + 14}" y2="${yb + 14}" stroke="var(--ink)" stroke-width="1.6"/>`; }
    if (tp !== 'mono') o += `<circle cx="${cx}" cy="${yD + 6}" r="4" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>`;
  });
  // loads
  const arrows = (y0, y1, col, step) => { let a = ''; const n = Math.max(6, Math.round(P.L / step)); for (let i = 0; i <= n; i++) { const x = X(P.L * i / n); a += `<line x1="${x}" x2="${x}" y1="${y0}" y2="${y1 - 4}" stroke="${col}" stroke-width="1.3"/><path d="M${x - 3},${y1 - 5}l3,5l3,-5z" fill="${col}"/>`; } return a + `<line x1="${X(0)}" x2="${X(P.L)}" y1="${y0}" y2="${y0}" stroke="${col}" stroke-width="1.3"/>`; };
  const stp = P.L / (narrow ? 14 : 30);
  if (P.g) o += arrows(yG, yG + 14, 'var(--g)', stp) + `<text x="${X(0)}" y="${yG - 5}" font-size="12">${P.gam.Gsup !== 1 ? f2(P.gam.Gsup) + ' × ' : ''}G = ${P.g.toFixed(1)} kN/m</text>`;
  if (P.lm1.on) o += arrows(yQ, yQ + 14, 'var(--lm)', stp) + `<text x="${X(0)}" y="${yQ - 5}" font-size="12">${P.gam.Q !== 1 ? f2(P.gam.Q) + ' × ' : ''}LM1 UDL q = ${P.lm1.q.toFixed(1)} kN/m</text>`;
  const t = +$('tx').value, ax = P.lm1.ts ? [t, t + 1.2].filter(x => x >= 0 && x <= P.L) : [];
  ax.forEach(x => (o += `<line x1="${X(x)}" x2="${X(x)}" y1="${yTan - 36}" y2="${yTan - 5}" stroke="var(--lm)" stroke-width="3"/><path d="M${X(x) - 6},${yTan - 9}l6,9l6,-9z" fill="var(--lm)"/>`));
  if (ax.length) { const mx = clamp(X((ax[0] + ax[ax.length - 1]) / 2), pl + 60, W - pr - 60); o += `<text x="${mx}" y="${yTan - 42}" text-anchor="middle" font-size="12" font-weight="600">${P.gam.Q !== 1 ? f2(P.gam.Q) + ' × ' : ''}${ax.length} × ${nf(P.lm1.axle)} kN</text>`; }
  else o += `<text x="${W / 2}" y="${yTan - 20}" text-anchor="middle" class="ax">${P.lm1.ts ? 'Tandem is off the deck' : 'Tandem switched off'}</text>`;
  // value labels: current curve in blue, envelope extremes in grey; simple collision avoidance
  const placed = [], BLU = 'fill:var(--des)', GRY = 'fill:var(--mute)';
  const put = (x, y, v, an, style, fs = 12, fw = 600) => {
    const txt = nf(v), w = txt.length * fs * 0.6, x0 = an === 'end' ? x - w : an === 'start' ? x : x - w / 2, dir = v < 0 ? -1 : 1;
    let yy = y;
    for (let it = 0; it < 10; it++) { const hit = placed.find(b => x0 < b.x1 && x0 + w > b.x0 && Math.abs(yy - b.y) < fs + 1); if (!hit) break; yy = hit.y + dir * (fs + 2); }
    placed.push({ x0, x1: x0 + w, y: yy });
    o += `<text x="${x}" y="${yy}" text-anchor="${an}" font-size="${fs}" font-weight="${fw}" style="${style}">${txt}</text>`;
  };
  const yOf = v => Y(v) + (v < 0 ? -7 : 15);
  // current curve (blue): deck moment just left / right of each column, column top, span peaks
  S.ci.forEach((n, c) => {
    const cx = X(P.x[c]);
    if (n > 0) { const m = S.M[2 * (n - 1) + 1]; if (Math.abs(m) > 0.5) put(cx - 5, yOf(m), m, 'end', BLU); }
    if (n < S.xs.length - 1) { const m = S.M[2 * n]; if (Math.abs(m) > 0.5) put(cx + 5, yOf(m), m, 'start', BLU); }
    const mt = S.C[2 * c + 1];
    if (Math.abs(mt) > 0.5) put(cx + mt * k + (mt >= 0 ? 6 : -6), yD + 16, mt, mt >= 0 ? 'start' : 'end', BLU, 11, 400);
  });
  [[S.ci[0], S.ci[1]], [S.ci[1], S.ci[2]]].forEach(([a, b]) => {
    let bi = -1; for (let i = 2 * a; i < 2 * b; i++) if (S.M[i] > 0.5 && (bi < 0 || S.M[i] > S.M[bi])) bi = i;
    if (bi >= 0) put(X(S.sx[bi]), Y(S.M[bi]) + 17, S.M[bi], 'middle', BLU);
  });
  // envelope extremes (grey): max and min at each column, and the peak max / min inside each span
  const RD = R.deck, eDot = (x, v) => (o += `<circle cx="${X(x)}" cy="${Y(v)}" r="2.5" style="${GRY}"/>`);
  const eLab = (x, v) => { if (Math.abs(v) < 0.5) return; eDot(x, v); put(clamp(X(x), pl + 22, W - pr - 22), yOf(v), v, 'middle', GRY, 11, 600); };
  P.x.forEach(xc => {
    let mn = Infinity, mx = -Infinity;
    RD.forEach(d => { if (Math.abs(d.x - xc) < 1e-6) { mn = Math.min(mn, d.dmin); mx = Math.max(mx, d.dmax); } });
    if (mn < 0) eLab(xc, mn); if (mx > 0) eLab(xc, mx);
  });
  [[P.x[0], P.x[1]], [P.x[1], P.x[2]]].forEach(([a, b]) => {
    let imx = -1, imn = -1;
    RD.forEach((d, i) => { if (d.x > a + 1 && d.x < b - 1) { if (imx < 0 || d.dmax > RD[imx].dmax) imx = i; if (imn < 0 || d.dmin < RD[imn].dmin) imn = i; } });
    const interior = i => i > 0 && i < RD.length - 1 && RD[i].x > a + 1.25 && RD[i].x < b - 1.25;
    if (imx >= 0 && RD[imx].dmax > 0 && interior(imx)) eLab(RD[imx].x, RD[imx].dmax);
    if (imn >= 0 && RD[imn].dmin < 0 && interior(imn)) eLab(RD[imn].x, RD[imn].dmin);
  });
  // deflected shape (exaggerated), same load state as the moment diagram
  $('deflsc').textContent = '';
  if ($('defl').checked && S.d) {
    const dd = S.d, nn = S.xs.length; let mv = 0, at = 0, mh = 0;
    for (let i = 0; i < nn; i++) { const v = Math.abs(dd[3 * i + 1]); if (v > mv) { mv = v; at = i; } }
    S.ci.forEach(n => (mh = Math.max(mh, Math.abs(dd[3 * n]))));
    const ds = 38 / Math.max(mv, mh, 1e-9), DC = '#0f9d74';
    let dp = ''; for (let i = 0; i < nn; i++) dp += (i ? 'L' : 'M') + (X(S.xs[i]) + dd[3 * i] * ds).toFixed(1) + ',' + (yD - dd[3 * i + 1] * ds).toFixed(1);
    o += `<path d="${dp}" fill="none" stroke="${DC}" stroke-width="2.5" stroke-dasharray="7 3"/>`;
    S.ci.forEach((n, c) => {
      const cx = X(P.x[c]), ut = dd[3 * n], vt = dd[3 * n + 1], th = dd[3 * n + 2], Hm = P.col.H; let cp = '';
      for (let j = 0; j <= 16; j++) { const xi = j / 16, uu = (3 * xi * xi - 2 * xi ** 3) * ut + Hm * (xi ** 3 - xi * xi) * -th; cp += (j ? 'L' : 'M') + (cx + uu * ds).toFixed(1) + ',' + (yb - xi * (yb - yD) - xi * vt * ds).toFixed(1); }
      o += `<path d="${cp}" fill="none" stroke="${DC}" stroke-width="2.5" stroke-dasharray="7 3"/>`;
    });
    const px = X(S.xs[at]), py = yD - dd[3 * at + 1] * ds;
    o += `<circle cx="${px}" cy="${py}" r="4" fill="${DC}" stroke="var(--bg)" stroke-width="2"/><text x="${clamp(px, pl + 40, W - pr - 40)}" y="${py + (dd[3 * at + 1] < 0 ? 18 : -9)}" text-anchor="middle" font-size="12" font-weight="600" style="fill:${DC}">δ = ${(dd[3 * at + 1] * 1000).toFixed(1)} mm</text>`;
    $('deflsc').textContent = ` (×${Math.round(ds / sx).toLocaleString('en-US')})`;
  }
  // dimensions
  const pts = [0, ...P.x, P.L], lab = ['a₁', 'l₁', 'l₂', 'a₂'];
  o += `<line x1="${X(0)}" x2="${X(P.L)}" y1="${yDim}" y2="${yDim}" stroke="var(--mute)"/>`;
  pts.forEach(x => (o += `<line x1="${X(x)}" x2="${X(x)}" y1="${yDim - 5}" y2="${yDim + 5}" stroke="var(--mute)"/>`));
  for (let i = 0; i < 4; i++) {
    const w = X(pts[i + 1]) - X(pts[i]), len = pts[i + 1] - pts[i];
    const tt = w > (narrow ? 96 : 110) ? `${lab[i]} = ${f2(len)} m` : w > 48 ? f2(len) : w > 16 ? lab[i] : '';
    if (tt) o += `<text x="${(X(pts[i]) + X(pts[i + 1])) / 2}" y="${yDim + 18}" text-anchor="middle" font-size="12">${tt}</text>`;
  }
  P.x.forEach((x, c) => (o += `<text x="${X(x)}" y="${yDim - 9}" text-anchor="middle" font-size="12" font-weight="600">${'ABC'[c]}</text>`));
  o += `<line id="hl" y1="${yG + 20}" y2="${yb}" stroke="var(--ink)" stroke-opacity=".4" style="display:none"/><rect id="hit" x="${pl}" y="${yG + 20}" width="${W - pl - pr}" height="${Math.max(10, yb - yG - 20)}" fill="transparent"/>`;
  s.innerHTML = o;
  const hit = $('hit'), tip = $('tip'), hl = $('hl');
  const near = (arr, x) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] <= x) lo = m; else hi = m; } return Math.abs(arr[lo] - x) < Math.abs(arr[hi] - x) ? lo : hi; };
  hit.onpointermove = ev => {
    const r = s.getBoundingClientRect(), px = ev.clientX - r.left, x = clamp((px - pl) / sx, 0, P.L);
    const i = near(S.sx, x), e = R.deck[near(R.m.sx, S.sx[i])];
    hl.style.display = ''; hl.setAttribute('x1', X(S.sx[i])); hl.setAttribute('x2', X(S.sx[i]));
    const kv = (n, v, b) => `<div class="k"><span>${n}</span><span class="num"${b ? ' style="font-weight:600"' : ''}>${nf(v)}</span></div>`, hd = t => `<div style="margin-top:4px;color:var(--mute);font-size:12px">${t}</div>`;
    tip.innerHTML = `<b>x = ${f2(S.sx[i])} m</b>` + (S.MP
      ? kv('PT alone', S.MP[i]) + kv('Loads without PT', S.M[i] - S.MP[i]) + kv('Combined', S.M[i], 1)
        + hd('Envelope over all traffic positions') + `<div style="display:grid;grid-template-columns:auto auto auto;gap:0 12px"><span></span><span class="num" style="text-align:right;color:var(--mute)">max</span><span class="num" style="text-align:right;color:var(--mute)">min</span>`
        + [['PT alone', e.PT, e.PT, 0], ['Loads without PT', e.dmax - e.PT, e.dmin - e.PT, 0], ['Combined', e.dmax, e.dmin, 1]].map(([n, a, b2, bo]) => `<span>${n}</span><span class="num" style="text-align:right${bo ? ';font-weight:600' : ''}">${nf(a)}</span><span class="num" style="text-align:right${bo ? ';font-weight:600' : ''}">${nf(b2)}</span>`).join('') + '</div>'
      : kv('M at this position', S.M[i], 1) + kv('Envelope max', e.dmax) + kv('Envelope min', e.dmin)) + '<div class="note" style="margin:2px 0 0">kNm</div>';
    tip.style.display = 'block'; const tw = tip.offsetWidth; tip.style.left = (px + 14 + tw > W ? px - tw - 14 : px + 14) + 'px'; tip.style.top = (yG + 10) + 'px';
  };
  hit.onpointerleave = () => { tip.style.display = 'none'; hl.style.display = 'none'; };
}

async function optimise() {
  if (running) return; running = true; $('run').disabled = true;
  limits(); const md = mode(), base = params(), sym = $('sym').checked, bar = $('bar');
  const l1 = +$('a1').min, h1 = +$('a1').max, l2 = +$('a2').min, h2 = +$('a2').max, n = 25;
  const lin = (a, b) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  const a1s = lin(l1, h1), a2s = lin(l2, h2), ec = Math.max(base.L / 90, 0.4);
  const at = (a1, a2, e) => { if (a1 < -1e-9 || a2 < -1e-9) return NaN; try { return FE.objective(FE.analyze({ ...base, a1, a2, x: [a1, base.xB, base.L - a2] }, e), md); } catch (err) { return NaN; } };
  let best = null;
  $('status').textContent = 'Scanning layouts…';
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) { if (sym && i !== j) continue; const v = at(a1s[i], a2s[j], ec); if (Number.isFinite(v) && (!best || v < best.v)) best = { v, a1: a1s[i], a2: a2s[j] }; }
    bar.style.width = (j + 1) / n * 70 + '%'; await tick();
  }
  if (!best) { $('status').textContent = 'No valid layout in the ranges.'; running = false; $('run').disabled = false; return; }
  const ef = meshE(base.L), dirs = sym ? [[1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  let a1 = best.a1, a2 = best.a2, v = at(a1, a2, ef), step = Math.max((h1 - l1) / (n - 1), (h2 - l2) / (n - 1), 0.02), s0 = step, it = 0;
  $('status').textContent = 'Refining…';
  while (step > 0.004 && it < 300) {
    let moved = false;
    for (const [d1, d2] of dirs) {
      const b1 = clamp(a1 + d1 * step, l1, h1), b2 = sym ? b1 : clamp(a2 + d2 * step, l2, h2);
      if (b1 === a1 && b2 === a2) continue;
      const w = at(b1, b2, ef); if (w < v - 1e-12) { a1 = b1; a2 = b2; v = w; moved = true; break; }
    }
    if (!moved) step /= 2; it++;
    bar.style.width = (70 + 30 * Math.min(1, Math.log(s0 / step) / Math.log(s0 / 0.004))) + '%';
    if (it % 2 === 0) await tick();
  }
  a1 = Math.round(a1 * 100) / 100; a2 = Math.round(a2 * 100) / 100;
  $('a1').value = a1; $('a2').value = a2; P = params();
  OPT = { a1, a2, key: keyOf() };
  $('status').textContent = `Done: ${MODES[md][1]} ${nf(v)} kNm`;
  running = false; $('run').disabled = false; update(true);
}

document.querySelectorAll('#ctl input').forEach(el => el.addEventListener('input', ev => {
  const id = ev.target.id;
  if ($('sym').checked && id === 'a2') $('a1').value = $('a2').value;
  if ($('sym').checked && id === 'a1') $('a2').value = $('a1').value;
  update(true);
}));
$('tx').addEventListener('input', () => update(false));
$('defl').addEventListener('change', () => drawDeck());
document.querySelectorAll('input[name=lay]').forEach(r => r.addEventListener('change', () => { try { localStorage.setItem('decklay', layout()); } catch (e) {} update(true); }));
try { const l0 = localStorage.getItem('decklay'); const el = l0 && document.querySelector(`input[name=lay][value=${l0}]`); if (el) el.checked = true; } catch (e) {}
document.querySelectorAll('input[name=obj]').forEach(r => r.addEventListener('change', () => { showFx(); try { localStorage.setItem('deckobj', mode()); } catch (e) {} update(false); }));
try { const m0 = localStorage.getItem('deckobj'); const el = m0 && document.querySelector(`input[name=obj][value=${m0}]`); if (el) el.checked = true; } catch (e) {}
showFx();
$('run').addEventListener('click', optimise);
// ---- project files: save all settings to JSON, open them again ----
let DL = null;
try { if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then(d => (DL = d)).catch(() => {}); } catch (e) {}
const radio = (name, v) => { const el = document.querySelector(`input[name=${name}][value=${v}]`); if (el) el.checked = true; };
function projectData() {
  const inputs = {};
  for (const k of IDS) { const el = $(k); inputs[k] = el.type === 'checkbox' ? el.checked : el.value; }
  return { app: 'deck-column-optimiser', version: 1, saved: new Date().toString(), inputs, objective: mode(), layout: layout(),
    result: R ? { a1: P.a1, a2: P.a2, H: R.H.map(v => Math.round(v)), S: Math.round(R.S) } : null };
}
async function saveProject() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const fn = `deck-project-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`, data = JSON.stringify(projectData(), null, 2);
  if (DL) {
    try { await DL.save({ filename: fn, data }); $('pmsg').textContent = 'Saved ' + fn; } catch (e) { $('pmsg').textContent = 'Save cancelled'; }
    return;
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })), a = document.createElement('a');
  a.href = url; a.download = fn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  $('pmsg').textContent = 'Downloaded ' + fn;
}
function openProject(o, name) {
  if (!o || o.app !== 'deck-column-optimiser' || !o.inputs) throw new Error('not a project file');
  for (const k of IDS) if (k in o.inputs) { const el = $(k); if (el.type === 'checkbox') el.checked = !!o.inputs[k]; else el.value = o.inputs[k]; }
  if (o.objective) radio('obj', o.objective);
  if (o.layout) radio('lay', o.layout);
  try { localStorage.setItem('deckobj', mode()); localStorage.setItem('decklay', layout()); } catch (e) {}
  showFx(); OPT = null; $('status').textContent = ''; $('pmsg').textContent = 'Opened ' + name;
  limits(); if (o.inputs.a1 !== undefined) { $('a1').value = o.inputs.a1; $('a2').value = o.inputs.a2; }
  update(true);
}
$('psave').addEventListener('click', saveProject);
$('pfile').addEventListener('change', async ev => {
  const f = ev.target.files && ev.target.files[0]; if (!f) return;
  try { openProject(JSON.parse(await f.text()), f.name); } catch (e) { $('pmsg').textContent = 'Could not open ' + f.name + ' (' + e.message + ')'; }
  ev.target.value = '';
});

const ro = new ResizeObserver(() => { if (R && $('deck').clientWidth !== lastW) drawDeck(); });
ro.observe($('deckfig'));
limits(); P = params(); R = FE.analyze(P, meshE(P.L)); snap(); render();
optimise();
}
