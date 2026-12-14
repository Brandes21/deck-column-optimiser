// Invalid / extreme inputs, NaN propagation, objective modes, timing
const FE = require('../../src/solver.js');
const base = (o = {}) => Object.assign({ L: 60, x: [6, 30, 54], E: 34e6, deck: { b: 8, h: 0.6 }, col: { b: 4, t: 0.6, H: 8, top: 'mono', base: 'fixed' }, g: 120, gam: { Gsup: 1, Ginf: 1, Q: 1 }, lm1: { axle: 500, q: 39.5 } }, o);
const fin = r => [...r.H, r.S, ...r.deck.flatMap(d => [d.dmax, d.dmin])].every(Number.isFinite);
const run = (tag, p, e = 0.25) => {
  let out;
  try { const t = Date.now(); const r = FE.analyze(p, e); out = `H=[${r.H.map(v => v.toFixed(1))}] S=${r.S.toFixed(1)} finite=${fin(r)} ci=[${r.m.ci}] nn=${r.m.nn} ${Date.now() - t}ms`; }
  catch (err) { out = 'THROWS: ' + err.message; }
  console.log(tag.padEnd(42), out);
};
console.log('--- invalid geometry ---');
run('x1 > xB  [35,30,54]', base({ x: [35, 30, 54] }));
run('xB > x2  [6,56,54]', base({ x: [6, 56, 54] }));
run('column outside deck [-2,30,54]', base({ x: [-2, 30, 54] }));
run('column outside deck [6,30,65]', base({ x: [6, 30, 65] }));
run('all columns same x [30,30,30]', base({ x: [30, 30, 30] }));
run('two columns same x [30,30,54]', base({ x: [30, 30, 54] }));
run('L negative -60', base({ L: -60, x: [-6, -30, -54] }));
run('L = 0', base({ L: 0, x: [0, 0, 0] }));
run('L NaN', base({ L: NaN }));
run('x NaN', base({ x: [NaN, 30, 54] }));
run('H = 0', base({ col: { b: 4, t: 0.6, H: 0, top: 'mono', base: 'fixed' } }));
run('H negative', base({ col: { b: 4, t: 0.6, H: -8, top: 'mono', base: 'fixed' } }));
run('deck h = 0', base({ deck: { b: 8, h: 0 } }));
run('deck h negative', base({ deck: { b: 8, h: -0.6 } }));
run('column t = 0', base({ col: { b: 4, t: 0, H: 8, top: 'mono', base: 'fixed' } }));
run('E = 0', base({ E: 0 }));
run('g NaN', base({ g: NaN }));
run('top typo "Mono"', base({ col: { b: 4, t: 0.6, H: 8, top: 'Mono', base: 'fixed' } }));
run('base typo "fix"', base({ col: { b: 4, t: 0.6, H: 8, top: 'mono', base: 'fix' } }));
run('e = 0', base(), 0);
run('e negative', base(), -1);
run('e NaN', base(), NaN);
run('e = 1000 (>> spans)', base(), 1000);
console.log('--- extreme stiffness ---');
run('column 1e6x stiffer (t=60)', base({ col: { b: 4, t: 60, H: 8, top: 'mono', base: 'fixed' } }));
run('column very soft (t=0.001)', base({ col: { b: 4, t: 0.001, H: 8, top: 'mono', base: 'fixed' } }));
run('bearing/pinned (mechanism handling)', base({ col: { b: 4, t: 0.6, H: 8, top: 'bearing', base: 'pinned' } }));
run('bearing/pinned a=0', base({ x: [0, 30, 60], col: { b: 4, t: 0.6, H: 8, top: 'bearing', base: 'pinned' } }));
run('mono/pinned very soft col (t=1e-4)', base({ col: { b: 4, t: 1e-4, H: 30, top: 'mono', base: 'pinned' } }));
run('deck h=10 (very stiff deck), H=1', base({ deck: { b: 8, h: 10 }, col: { b: 4, t: 0.3, H: 1, top: 'mono', base: 'fixed' } }));
run('L=4', base({ L: 4, x: [0.5, 2, 3.5] }));
run('L=300 page mesh', base({ L: 300, x: [30, 150, 270] }), 0.75);
console.log('--- loads ---');
run('all loads zero', base({ g: 0, lm1: { axle: 0, q: 0 } }));
run('gamma negative', base({ gam: { Gsup: -1, Ginf: -1, Q: -1 } }));
run('lm1 missing', base({ lm1: undefined }));
console.log('--- objective ---');
const r = FE.analyze(base(), 0.25), H = r.H, S = r.S;
const man = {
  maxgap: Math.max(...H.map(h => Math.abs(h - S))), abs: Math.sqrt(H.reduce((s, h) => s + (h - S) ** 2, 0) / 3),
  mean: H.reduce((s, h) => s + Math.abs(h - S), 0) / 3, minmax: Math.max(...H, S), relative: Math.sqrt(H.reduce((s, h) => s + ((h - S) / S) ** 2, 0) / 3) };
for (const k in man) console.log('objective', k.padEnd(9), FE.objective(r, k), 'manual', man[k], Math.abs(FE.objective(r, k) - man[k]) < 1e-9 * Math.max(1, man[k]) ? 'PASS' : 'FAIL');
console.log('objective unknown mode "foo" ->', FE.objective(r, 'foo'), '(falls back to RMS silently)');
const r0 = FE.analyze(base({ g: 0, lm1: { axle: 0, q: 0 } }), 0.25);
for (const k of ['maxgap', 'abs', 'mean', 'minmax', 'relative']) console.log('all loads off:', k, FE.objective(r0, k));
const rS0 = { H: [100, 200, 100], S: 0 };
console.log('S=0, H>0: relative ->', FE.objective(rS0, 'relative'));
// Snapshot load edge cases
console.log('--- snapshot loads ---');
const sn = (pts, w = 0) => { try { const s = FE.snapshot(base(), 0.25, w, pts); return `max|M|=${Math.max(...s.M.map(Math.abs)).toFixed(2)} sumV? finite=${[...s.M, ...s.d].every(Number.isFinite)} n=${s.xs.length}`; } catch (e) { return 'THROWS ' + e.message; } };
for (const [t, pts] of [['axle at x=-1e-10', [{ x: -1e-10, P: 500 }]], ['axle at x=-1e-8 (ignored?)', [{ x: -1e-8, P: 500 }]], ['axle at L+1e-10', [{ x: 60 + 1e-10, P: 500 }]],
  ['P NaN', [{ x: 10, P: NaN }]], ['x NaN', [{ x: NaN, P: 500 }]], ['x Infinity', [{ x: Infinity, P: 500 }]], ['two axles 1e-8 apart', [{ x: 10, P: 500 }, { x: 10 + 1e-8, P: 500 }]],
  ['axle 1e-7 from column', [{ x: 6 + 1e-7, P: 500 }]], ['axle 1e-5 from x=0', [{ x: 1e-5, P: 500 }]]]) console.log(t.padEnd(32), sn(pts));
console.log('--- timing (page mesh e=max(0.25,L/400)) ---');
for (const L of [60, 150, 300, 600]) {
  const p = base({ L, x: [L / 10, L / 2, L - L / 10] }), e = Math.max(0.25, L / 400);
  let t = Date.now(); for (let i = 0; i < 5; i++) FE.analyze(p, e); const ta = (Date.now() - t) / 5;
  t = Date.now(); for (let i = 0; i < 5; i++) FE.analyze(p, Math.max(L / 90, 0.4)); const tc = (Date.now() - t) / 5;
  console.log(`L=${L}: analyze page mesh ${ta.toFixed(1)} ms (nn=${FE.analyze(p, e).m.nn}); coarse scan mesh ${tc.toFixed(1)} ms; optimiser ~625 coarse + <=300*8 fine => worst ${(625 * tc + 2400 * ta) / 1000 | 0} s`);
}
for (const e of [0.05, 0.02]) { const t = Date.now(); try { const r = FE.analyze(base({ L: 300, x: [30, 150, 270] }), e); console.log(`L=300 e=${e}: ${Date.now() - t} ms nn=${r.m.nn}`); } catch (err) { console.log(`L=300 e=${e}: THROWS ${err.message} after ${Date.now() - t} ms`); } }
