// Dense brute force of the page's optimisation problem (default inputs, page mesh e = max(0.25, L/400))
const FE = require('../../src/solver.js');
const L = +(process.env.L || 60), A1 = +(process.env.AMAX || 15);
const e = Math.max(0.25, L / 400);
const P = (a1, a2) => ({ L, x: [a1, L / 2, L - a2], E: 34e6, deck: { b: 8, h: 0.6 }, col: { b: 4, t: 0.6, H: 8, top: 'mono', base: 'fixed' }, g: +(process.env.G ?? 120), gam: { Gsup: 1, Ginf: 1, Q: 1 }, lm1: { axle: +(process.env.AX ?? 500), q: +(process.env.Q ?? 39.5) } });
const cache = new Map();
const R = (a1, a2) => { const k = a1.toFixed(4) + ',' + a2.toFixed(4); if (!cache.has(k)) { const r = FE.analyze(P(a1, a2), e); cache.set(k, { H: r.H, S: r.S }); } return cache.get(k); };
const modes = (process.env.MODES || 'maxgap,abs,mean,minmax').split(',');
const out = {};
// symmetric: 1-D dense
for (const m of modes) out['sym ' + m] = { v: Infinity };
for (let i = 0; i <= A1 * 100; i++) { const a = i / 100, r = R(a, a); for (const m of modes) { const v = FE.objective(r, m); if (v < out['sym ' + m].v) out['sym ' + m] = { v, a1: a, a2: a }; } }
// asymmetric: grid 0.25 then compass refinement from best 4 grid points
const grid = []; for (let i = 0; i <= A1 * 4; i++) for (let j = 0; j <= A1 * 4; j++) grid.push([i / 4, j / 4, R(i / 4, j / 4)]);
for (const m of modes) {
  const top = grid.map(([a, b, r]) => [a, b, FE.objective(r, m)]).sort((p, q) => p[2] - q[2]).slice(0, 4);
  let best = { v: Infinity };
  for (let [a, b, v] of top) {
    let s = 0.25;
    while (s > 0.0049) { let mv = false;
      for (const [d1, d2] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const x = Math.min(A1, Math.max(0, a + d1 * s)), y = Math.min(A1, Math.max(0, b + d2 * s)); const w = FE.objective(R(x, y), m);
        if (w < v - 1e-9) { a = x; b = y; v = w; mv = true; break; } }
      if (!mv) s /= 2; }
    if (v < best.v) best = { v, a1: a, a2: b };
  }
  out['asym ' + m] = best;
  // also: value at rounded (0.01) location as the page reports
}
for (const k in out) { const o = out[k]; o.atRounded = FE.objective(R(Math.round(o.a1 * 100) / 100, Math.round(o.a2 * 100) / 100), k.split(' ')[1]); }
console.log(JSON.stringify(out, null, 0).replace(/},/g, '},\n'));
console.log('evaluations', cache.size);
