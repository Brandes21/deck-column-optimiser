// Brute-force envelope check: fine sweep of a unit load with FE.snapshot (exact nodes under the load) gives the
// influence line of every analyze section; tandem and UDL-pattern envelopes are rebuilt from it and compared.
const FE = require('../../src/solver.js');
const STEP = +(process.env.STEP || 0.01);
const base = (L, x, top = 'mono', bs = 'fixed', H = 8) => ({ L, x, E: 34e6, deck: { b: 8, h: 0.6 }, col: { b: 4, t: 0.6, H, top, base: bs }, g: 120, gam: { Gsup: 1, Ginf: 1, Q: 1 }, lm1: { axle: 500, q: 39.5 } });
const cases = [
  ['default 60 [6,30,54]', base(60, [6, 30, 54])],
  ['a=0 both', base(60, [0, 30, 60])],
  ['asym [2,30,45]', base(60, [2, 30, 45])],
  ['bearing/fixed', base(60, [6, 30, 54], 'bearing', 'fixed')],
  ['mono/pinned short H=2', base(60, [6, 30, 54], 'mono', 'pinned', 2)],
  ['L=10 [1,5,9]', base(10, [1, 5, 9])],
  ['L=150 [20,75,130]', base(150, [20, 75, 130])],
];
const report = [];
for (const [tag, p] of cases) {
  const e = Math.max(0.25, p.L / 400);
  const r = FE.analyze(p, e), m = r.m, ns = m.ns;
  const rq = FE.analyze({ ...p, lm1: { axle: 0, q: 1 } }, e), rt = FE.analyze({ ...p, lm1: { axle: 1, q: 0 } }, e);
  // influence values IL[s][j] for load at t_j
  const N = Math.round(p.L / STEP), ts = Array.from({ length: N + 1 }, (_, j) => p.L * j / N);
  const IL = Array.from({ length: ns }, () => new Float64Array(N + 1));
  const CIL = Array.from({ length: 6 }, () => new Float64Array(N + 1));
  const t0 = Date.now();
  ts.forEach((t, j) => {
    const sn = FE.snapshot(p, e, 0, [{ x: t, P: 1 }]);
    // moment at (x, side) by linear interpolation inside the snapshot element (no UDL => linear between nodes)
    const xs = sn.xs;
    for (let s = 0; s < ns; s++) {
      const x = m.sx[s], side = s % 2;   // 0: start of element (right of node), 1: end (left of node)
      let lo = 0, hi = xs.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] < x - 1e-12 || (side === 0 && Math.abs(xs[mid] - x) < 1e-12)) lo = mid; else hi = mid; }
      // element lo..lo+1 contains x; with side 0 and x at node lo we use start of element lo
      let k = lo; if (side === 0 && Math.abs(xs[k + 1] - x) < 1e-12 && k + 1 < xs.length - 1) k = k + 1;
      if (side === 1 && Math.abs(xs[k] - x) < 1e-12 && k > 0) k = k - 1;
      const xa = xs[k], xb = xs[k + 1], u = (x - xa) / (xb - xa);
      IL[s][j] = sn.M[2 * k] * (1 - u) + sn.M[2 * k + 1] * u;
    }
    for (let c = 0; c < 6; c++) CIL[c][j] = sn.C[c];
  });
  const off = Math.round(1.2 / STEP);
  const env = il => {
    let qp = 0, qn = 0, tmax = 0, tmin = 0;
    for (let j = 0; j < N; j++) { const a = il[j], b = il[j + 1]; // exact trapezoid incl. sign change
      if (a >= 0 && b >= 0) qp += (a + b) / 2 * STEP; else if (a <= 0 && b <= 0) qn += (a + b) / 2 * STEP;
      else { const f = a / (a - b); if (a > 0) { qp += a * f * STEP / 2; qn += b * (1 - f) * STEP / 2; } else { qn += a * f * STEP / 2; qp += b * (1 - f) * STEP / 2; } } }
    for (let j = -off; j <= N; j++) { const v = (j >= 0 ? il[j] : 0) + (j + off <= N ? il[j + off] : 0); tmax = Math.max(tmax, v); tmin = Math.min(tmin, v); }
    return { qp, qn, tmax, tmin };
  };
  let eU = 0, eT = 0, sU = 0, sT = 0, wU = null, wT = null;
  const bf = [];
  for (let s = 0; s < ns; s++) {
    const E = env(IL[s]); bf.push(E);
    sU = Math.max(sU, Math.abs(E.qp), Math.abs(E.qn)); sT = Math.max(sT, E.tmax, -E.tmin);
    const du = Math.max(Math.abs(rq.deck[s].Qmax - E.qp), Math.abs(rq.deck[s].Qmin - E.qn));
    const dt = Math.max(Math.abs(rt.deck[s].Qmax - E.tmax), Math.abs(rt.deck[s].Qmin - E.tmin));
    if (du > eU) { eU = du; wU = [m.sx[s], s % 2, rq.deck[s].Qmax, E.qp, rq.deck[s].Qmin, E.qn]; }
    if (dt > eT) { eT = dt; wT = [m.sx[s], s % 2, rt.deck[s].Qmax, E.tmax, rt.deck[s].Qmin, E.tmin]; }
  }
  // columns
  let eCU = 0, eCT = 0;
  for (let c = 0; c < 6; c++) { const E = env(CIL[c]), a = rq.cols[c >> 1][c & 1], b = rt.cols[c >> 1][c & 1];
    eCU = Math.max(eCU, Math.abs(a.Qmax - E.qp) / sU, Math.abs(a.Qmin - E.qn) / sU); eCT = Math.max(eCT, Math.abs(b.Qmax - E.tmax) / sT, Math.abs(b.Qmin - E.tmin) / sT); }
  // H and S against brute-force full design envelope over all sections
  const dmaxBF = bf.map((E, s) => { const G = r.deck[s].G; return G + p.lm1.q * E.qp + p.lm1.axle * E.tmax; });
  const dminBF = bf.map((E, s) => { const G = r.deck[s].G; return G + p.lm1.q * E.qn + p.lm1.axle * E.tmin; });
  const ci = m.ci, sx = m.sx;
  const Hbf = ci.map((n, i) => Math.max(0, ...[n > 0 ? -dminBF[2 * n - 1] : -Infinity, n < m.nn - 1 ? -dminBF[2 * n] : -Infinity]));
  const allHog = Math.max(...dminBF.map(v => -v)), xHog = sx[dminBF.indexOf(Math.min(...dminBF))];
  const Sbf = Math.max(...dmaxBF.filter((v, s) => sx[s] >= m.xs[ci[0]] && sx[s] <= m.xs[ci[2]]));
  const sagAll = Math.max(...dmaxBF), xSag = sx[dmaxBF.indexOf(sagAll)];
  report.push({ tag, ms: Date.now() - t0,
    udlErr: (eU / sU), tandemErr: (eT / sT), colUdl: eCU, colTandem: eCT, wU, wT,
    H: r.H.map(v => +v.toFixed(1)), Hbf: Hbf.map(v => +v.toFixed(1)), maxHogAnywhere: [+allHog.toFixed(1), +xHog.toFixed(2)],
    S: +r.S.toFixed(1), Sbf: +Sbf.toFixed(1), maxSagAnywhere: [+sagAll.toFixed(1), +xSag.toFixed(2)] });
}
for (const r of report) console.log(JSON.stringify(r));
