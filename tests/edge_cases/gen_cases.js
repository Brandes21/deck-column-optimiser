// Generate random + edge geometries, run FE.snapshot, dump to JSON for the OpenSees comparison (os_compare.py)
const FE = require('../../src/solver.js');
const fs = require('fs');
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const U = (a, b) => a + (b - a) * rnd();
const combos = [['mono', 'fixed'], ['mono', 'pinned'], ['bearing', 'fixed'], ['bearing', 'pinned']];
const cases = [];
function add(tag, p, e, w, pts) {
  let r, err = null;
  try { r = FE.snapshot(p, e, w, pts); } catch (ex) { err = ex.message; }
  cases.push({ tag, p, e, w, pts, err, xs: r && r.xs, ci: r && r.ci, M: r && Array.from(r.M), C: r && Array.from(r.C), d: r && Array.from(r.d) });
}
const P0 = (L, x, H = 8, t = 0.6, h = 0.6, top = 'mono', base = 'fixed') => ({ L, x, E: 34e6, deck: { b: 8, h }, col: { b: 4, t, H, top, base }, g: 0 });
// random
for (let i = 0; i < 160; i++) {
  const L = U(10, 200), half = L / 2;
  const a1 = rnd() < 0.15 ? 0 : U(0, half - 1), a2 = rnd() < 0.15 ? 0 : U(0, half - 1);
  const xB = rnd() < 0.7 ? half : U(a1 + 0.5, L - a2 - 0.5);
  const [top, base] = combos[i % 4];
  const p = P0(L, [a1, xB, L - a2], U(1, 30), U(0.2, 2.5), U(0.3, 3), top, base);
  const t = U(-1.2, L);
  add('rand', p, Math.max(0.25, L / 400), U(0, 200), [{ x: t, P: 500 }, { x: t + 1.2, P: 500 }, { x: U(0, L), P: U(-300, 300) }]);
}
// geometry edge cases (all combos)
const geo = [
  ['a=0 both', 60, [0, 30, 60]], ['a1=0 a2=6', 60, [0, 30, 54]], ['col 0.01 from end', 60, [0.01, 30, 59.99]],
  ['col 1e-6 from end', 60, [1e-6, 30, 60 - 1e-6]], ['col 1e-10 from end', 60, [1e-10, 30, 60 - 1e-10]],
  ['A near B (0.05)', 60, [29.95, 30, 54]], ['A near B (1e-4)', 60, [29.9999, 30, 54]], ['a1!=a2', 60, [3, 30, 50]],
  ['L=4', 4, [0.5, 2, 3.5]], ['L=10', 10, [1, 5, 9]], ['L=300', 300, [30, 150, 270]], ['xB off-centre', 60, [6, 40, 54]],
];
for (const [tag, L, x] of geo) for (const [top, base] of combos) {
  for (const e of [Math.max(0.25, L / 400), 0.02 * (L <= 60), 100].filter(v => v > 0))
    add(`${tag} e=${e} ${top}/${base}`, P0(L, x, 8, 0.6, 0.6, top, base), e, 39.5 + 120, [{ x: L * 0.3, P: 500 }, { x: L * 0.3 + 1.2, P: 500 }]);
}
// load edge cases on default geometry (mono/fixed and bearing/fixed)
const L = 60, xd = [6, 30, 54];
const loads = [
  ['zero', 0, []], ['UDL only', 39.5, []], ['G only', 120, []], ['tandem only', 0, [{ x: 15, P: 500 }, { x: 16.2, P: 500 }]],
  ['tandem left partly off', 0, [{ x: -0.6, P: 500 }, { x: 0.6, P: 500 }]], ['tandem right partly off', 0, [{ x: 59.4, P: 500 }, { x: 60.6, P: 500 }]],
  ['axle on column node', 0, [{ x: 6, P: 500 }, { x: 7.2, P: 500 }]], ['axle at x=0', 0, [{ x: 0, P: 500 }, { x: 1.2, P: 500 }]],
  ['axle at x=L', 0, [{ x: 58.8, P: 500 }, { x: 60, P: 500 }]], ['axles on grid nodes', 0, [{ x: 15, P: 500 }, { x: 15.25, P: 500 }]],
  ['coincident axles', 0, [{ x: 20, P: 500 }, { x: 20, P: 500 }]], ['axle 1e-7 from column', 0, [{ x: 30 + 1e-7, P: 500 }]],
  ['negative P', 0, [{ x: 12, P: -500 }]], ['negative w', -50, []],
];
for (const [tag, w, pts] of loads) for (const [top, base] of combos) add(`${tag} ${top}/${base}`, P0(L, xd, 8, 0.6, 0.6, top, base), 0.25, w, pts);
// extreme stiffness ratios
for (const [tag, t, H, h] of [['very stiff col', 5, 1, 0.3], ['very soft col', 0.05, 30, 3], ['very thin deck', 1, 8, 0.05], ['huge deck', 0.3, 8, 10]])
  for (const [top, base] of combos) add(`${tag} ${top}/${base}`, P0(L, xd, H, t, h, top, base), 0.25, 159.5, [{ x: 15, P: 500 }, { x: 16.2, P: 500 }]);
fs.writeFileSync('cases.json', JSON.stringify(cases));
console.log('cases', cases.length, 'errors', cases.filter(c => c.err).map(c => c.tag + ': ' + c.err));
