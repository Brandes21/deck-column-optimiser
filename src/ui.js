{
const $ = id => document.getElementById(id);
const nf = v => (v < -0.5 ? '−' : '') + Math.abs(Math.round(v)).toLocaleString('en-US').replace(/,/g, ' ');
const f2 = v => v.toFixed(2);
const num = id => parseFloat($(id).value);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const tick = () => new Promise(r => setTimeout(r, 0));
const IDS = ['L', 'nl', 'udl', 'gon', 'tson', 'fG', 'fQ', 'a1', 'a2', 'a1min', 'a1max', 'a2min', 'a2max', 'sym', 'db', 'dh', 'cb', 'ct', 'cH', 'gc', 'tx'];
try { const s = JSON.parse(localStorage.getItem('deckopt3') || 'null'); if (s) for (const k of IDS) if (k in s) { const el = $(k); if (el.type === 'checkbox') el.checked = s[k]; else el.value = s[k]; } } catch (e) {}
const save = () => { try { const o = {}; for (const k of IDS) { const el = $(k); o[k] = el.type === 'checkbox' ? el.checked : el.value; } localStorage.setItem('deckopt3', JSON.stringify(o)); } catch (e) {} };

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
  return { L, xB, a1, a2, x: [a1, xB, L - a2], E: 34e6, deck: { b, h },
    col: { b: num('cb'), t: num('ct'), H: num('cH'), top: 'mono', base: 'fixed' },
    g: $('gon').checked ? b * h * num('gc') : 0, gam: { Gsup: fac('fG'), Ginf: fac('fG'), Q: fac('fQ') }, lm1: lm1(b) };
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
  $('combo').textContent = `${f2(P.gam.Gsup)}·G + ${f2(P.gam.Q)}·LM1`;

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
const keyOf = () => JSON.stringify([mode(), P.L, P.deck, P.col, P.g, P.lm1, P.gam, $('a1').min, $('a1').max, $('a2').min, $('a2').max, $('sym').checked]);

let lastW = 0;
function drawDeck() {
  const s = $('deck'), fig = $('deckfig'), W = s.clientWidth; if (!R || !S || !W) return;
  lastW = W;
  const narrow = W < 520, pl = 26, pr = 26, sx = (W - pl - pr) / P.L, X = x => pl + x * sx;
  let maxH = 1, maxS = 1;
  R.deck.forEach(d => { maxH = Math.max(maxH, -d.dmin); maxS = Math.max(maxS, d.dmax); });
  for (const v of S.M) { maxH = Math.max(maxH, -v); maxS = Math.max(maxS, v); }
  const k = clamp(W * 0.12, 60, 120) / Math.max(maxH, maxS);
  const yTan = 64, yQ = 92, yG = 120, yD = yG + 36 + maxH * k, Hc = P.col.H * sx, yb = yD + Hc;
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
    o += `<text x="${tx}" y="${yb - 6}" text-anchor="${mb >= 0 ? 'start' : 'end'}" font-size="11" style="fill:var(--des)">${nf(mb)}</text>`;
  });
  // structure in black
  o += `<line x1="${X(0)}" x2="${X(P.L)}" y1="${yD}" y2="${yD}" stroke="var(--ink)" stroke-width="3" stroke-linecap="square"/>`;
  P.x.forEach((x, c) => {
    const cx = X(x);
    o += `<line x1="${cx}" x2="${cx}" y1="${yD}" y2="${yb}" stroke="var(--ink)" stroke-width="3"/><line x1="${cx - 14}" x2="${cx + 14}" y1="${yb}" y2="${yb}" stroke="var(--ink)" stroke-width="2"/>`;
    for (let q = -12; q <= 15; q += 6) o += `<line x1="${cx + q}" y1="${yb}" x2="${cx + q - 5}" y2="${yb + 6}" stroke="var(--ink)" stroke-width="1.2"/>`;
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
  // labels at every jump: deck moment just left / right of each column, and column top / base
  S.ci.forEach((n, c) => {
    const cx = X(P.x[c]), side = [];
    if (n > 0) side.push({ m: S.M[2 * (n - 1) + 1], dx: -5, a: 'end' });
    if (n < S.xs.length - 1) side.push({ m: S.M[2 * n], dx: 5, a: 'start' });
    side.forEach(sd => { if (Math.abs(sd.m) > 0.5) o += `<text x="${cx + sd.dx}" y="${Y(sd.m) + (sd.m < 0 ? -7 : 15)}" text-anchor="${sd.a}" font-size="12" font-weight="600">${nf(sd.m)}</text>`; });
    const mt = S.C[2 * c + 1];
    if (Math.abs(mt) > 0.5) o += `<text x="${cx + mt * k + (mt >= 0 ? 6 : -6)}" y="${yD + 16}" text-anchor="${mt >= 0 ? 'start' : 'end'}" font-size="11" fill="var(--des)" style="fill:var(--des)">${nf(mt)}</text>`;
  });
  [[S.ci[0], S.ci[1]], [S.ci[1], S.ci[2]]].forEach(([a, b]) => {
    let bi = -1; for (let i = 2 * a; i < 2 * b; i++) if (S.M[i] > 0.5 && (bi < 0 || S.M[i] > S.M[bi])) bi = i;
    if (bi >= 0) o += `<text x="${X(S.sx[bi])}" y="${Y(S.M[bi]) + 17}" text-anchor="middle" font-size="12" font-weight="600">${nf(S.M[bi])}</text>`;
  });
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
    tip.innerHTML = `<b>x = ${f2(S.sx[i])} m</b><div class="k"><span>M at this position</span><span class="num">${nf(S.M[i])}</span></div><div class="k"><span>Envelope max</span><span class="num">${nf(e.dmax)}</span></div><div class="k"><span>Envelope min</span><span class="num">${nf(e.dmin)}</span></div><div class="note" style="margin:2px 0 0">kNm</div>`;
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
document.querySelectorAll('input[name=obj]').forEach(r => r.addEventListener('change', () => { showFx(); try { localStorage.setItem('deckobj', mode()); } catch (e) {} update(false); }));
try { const m0 = localStorage.getItem('deckobj'); const el = m0 && document.querySelector(`input[name=obj][value=${m0}]`); if (el) el.checked = true; } catch (e) {}
showFx();
$('run').addEventListener('click', optimise);
const ro = new ResizeObserver(() => { if (R && $('deck').clientWidth !== lastW) drawDeck(); });
ro.observe($('deckfig'));
limits(); P = params(); R = FE.analyze(P, meshE(P.L)); snap(); render();
optimise();
}
