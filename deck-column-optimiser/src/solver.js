// ---- 2D frame FE solver for a 3-column continuous deck (units kN, m) ----
const FE = (() => {
  const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const tr = A => A[0].map((_, j) => A.map(r => r[j]));
  const sub = (A, R, C) => R.map(i => C.map(j => A[i][j]));
  function inv(A) {
    const n = A.length, M = A.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      [M[i], M[p]] = [M[p], M[i]];
      const d = M[i][i]; for (let j = 0; j < 2 * n; j++) M[i][j] /= d;
      for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i]; for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[i][j]; }
    }
    return M.map(r => r.slice(n));
  }
  function kLocal(EA, EI, l) {
    const a = EA / l, b = 12 * EI / l ** 3, c = 6 * EI / l ** 2, d = 4 * EI / l, e = 2 * EI / l;
    return [[a, 0, 0, -a, 0, 0], [0, b, c, 0, -b, c], [0, c, d, 0, -c, e],
            [-a, 0, 0, a, 0, 0], [0, -b, -c, 0, b, -c], [0, c, e, 0, -c, d]];
  }
  // Column: one exact Euler-Bernoulli element, base at (x,-H), top at deck node.
  // Base fixed/pinned and top monolithic/bearing handled by static condensation.
  function column(E, b, t, H, top, base) {
    const A = b * t, I = b * t ** 3 / 12, k = kLocal(E * A, E * I, H);
    const c = 0, s = 1;
    const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
    const K = mul(tr(T), mul(k, T));
    const keep = [3, 4], cond = [];
    if (top === 'mono') keep.push(5); else cond.push(5);
    if (base === 'pinned') cond.push(2);
    let Kred = sub(K, keep, keep), Rc = [];
    if (cond.length) {
      Rc = mul(inv(sub(K, cond, cond)), sub(K, cond, keep)).map(r => r.map(v => -v));
      const KR = mul(sub(K, keep, cond), Rc);
      Kred = Kred.map((r, i) => r.map((v, j) => v + KR[i][j]));
    }
    const P = Array.from({ length: 6 }, () => Array(keep.length).fill(0));
    keep.forEach((d, i) => (P[d][i] = 1));
    cond.forEach((d, j) => { for (let i = 0; i < keep.length; i++) P[d][i] = Rc[j][i]; });
    const LP = mul(mul(k, T), P);            // local end forces per unit kept dof
    return { Kred, keep: keep.map(d => d - 3), aBase: LP[2].map(v => -v), aTop: LP[5].slice(), aN: LP[3].slice() };
  }

  // Build mesh: uniform grid with column nodes inserted exactly
  function mesh(L, e, cols, extra = []) {
    const n = Math.max(6, Math.round(L / e)), h = L / n, sp = [...cols, ...extra];
    let xs = [];
    for (let i = 0; i <= n; i++) xs.push(i * h);
    xs = xs.filter((x, i) => i === 0 || i === n || sp.every(c => Math.abs(x - c) > 0.35 * h));
    for (const c of sp) if (!xs.some(x => Math.abs(x - c) < 1e-9)) xs.push(c);
    xs.sort((a, b) => a - b);
    const ci = cols.map(c => xs.findIndex(x => Math.abs(x - c) < 1e-9));
    return { xs, ci };
  }

  function cholBand(A, n, w) {
    const W = w + 1;
    for (let i = 0; i < n; i++) for (let j = i; j <= Math.min(n - 1, i + w); j++) {
      let s = A[i * W + j - i];
      for (let m = Math.max(0, j - w); m < i; m++) s -= A[m * W + i - m] * A[m * W + j - m];
      if (j === i) { if (s <= 0) throw new Error('Structure is unstable'); A[i * W] = Math.sqrt(s); }
      else A[i * W + j - i] = s / A[i * W];
    }
  }
  function solveBand(U, n, w, b) {
    const W = w + 1, x = Float64Array.from(b);
    for (let i = 0; i < n; i++) { let s = x[i]; for (let m = Math.max(0, i - w); m < i; m++) s -= U[m * W + i - m] * x[m]; x[i] = s / U[i * W]; }
    for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let j = i + 1; j <= Math.min(n - 1, i + w); j++) s -= U[i * W + j - i] * x[j]; x[i] = s / U[i * W]; }
    return x;
  }

  // p: {L, x:[x1,xB,x2], E, deck:{b,h}, col:{b,t,H,top,base}, g}
  function model(p, e, extra) {
    const { xs, ci } = mesh(p.L, e, p.x, extra);
    const nn = xs.length, nd = 3 * nn, w = 5, W = w + 1, ne = nn - 1;
    const EA = p.E * p.deck.b * p.deck.h, EI = p.E * p.deck.b * p.deck.h ** 3 / 12;
    const K = new Float64Array(nd * W);
    const add = (i, j, v) => { if (j >= i) K[i * W + j - i] += v; };
    const el = [];
    for (let k = 0; k < ne; k++) {
      const l = xs[k + 1] - xs[k], kl = kLocal(EA, EI, l), dofs = [3 * k, 3 * k + 1, 3 * k + 2, 3 * k + 3, 3 * k + 4, 3 * k + 5];
      for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) add(dofs[a], dofs[b], kl[a][b]);
      el.push({ l, r1: kl[2], r2: kl[5] });
    }
    const cols = ci.map(n => column(p.E, p.col.b, p.col.t, p.col.H, p.col.top, p.col.base));
    cols.forEach((c, m) => {
      const n = ci[m];
      c.keep.forEach((a, i) => c.keep.forEach((b, j) => add(3 * n + a, 3 * n + b, c.Kred[i][j])));
    });
    if (p.col.top !== 'mono' && p.col.base === 'pinned') add(3 * ci[1], 3 * ci[1], 1e3 * EA); // fixed bearing at middle column
    cholBand(K, nd, w);
    const solve = F => solveBand(K, nd, w, F);
    // section moments (sagging +) at element ends, given displacement vector
    const ns = 2 * ne;
    const secMoments = (d, out, fe) => {
      for (let k = 0; k < ne; k++) {
        const o = 3 * k, r1 = el[k].r1, r2 = el[k].r2;
        let m1 = 0, m2 = 0;
        for (let a = 0; a < 6; a++) { m1 += r1[a] * d[o + a]; m2 += r2[a] * d[o + a]; }
        const f = fe ? fe * el[k].l ** 2 / 12 : 0;
        out[2 * k] = -m1 - f; out[2 * k + 1] = m2 - f;
      }
    };
    const colMoments = (d, out) => {   // [base0, top0, base1, top1, base2, top2]
      cols.forEach((c, m) => {
        const n = ci[m]; let mb = 0, mt = 0;
        c.keep.forEach((a, i) => { mb += c.aBase[i] * d[3 * n + a]; mt += c.aTop[i] * d[3 * n + a]; });
        out[2 * m] = mb; out[2 * m + 1] = mt;
      });
    };
    const sx = new Float64Array(ns);
    for (let k = 0; k < ne; k++) { sx[2 * k] = xs[k]; sx[2 * k + 1] = xs[k + 1]; }
    return { xs, ci, nn, ne, ns, nd, el, solve, secMoments, colMoments, sx };
  }

  // Envelope pieces from an influence line sampled at the nodes
  function envPrep(xs, L, s) {
    const nn = xs.length, idx = (x) => {
      if (x < 0 || x > L) return [-1, 0];
      let lo = 0, hi = nn - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
      const t = (x - xs[lo]) / (xs[hi] - xs[lo]); return [lo, t];
    };
    const fw = [], bw = [];
    for (let k = 0; k < nn; k++) { fw.push(idx(xs[k] + s)); bw.push(idx(xs[k] - s)); }
    return { fw, bw };
  }
  function envelope(il, xs, prep) {
    const nn = xs.length; let qp = 0, qn = 0, tmax = 0, tmin = 0;
    for (let k = 0; k < nn - 1; k++) {
      const a = il[k], b = il[k + 1], dx = xs[k + 1] - xs[k];
      if (a >= 0 && b >= 0) qp += (a + b) / 2 * dx;
      else if (a <= 0 && b <= 0) qn += (a + b) / 2 * dx;
      else { const t = a / (a - b); if (a > 0) { qp += a * t * dx / 2; qn += b * (1 - t) * dx / 2; } else { qn += a * t * dx / 2; qp += b * (1 - t) * dx / 2; } }
    }
    const at = ([i, t]) => (i < 0 ? 0 : i >= nn - 1 ? il[nn - 1] : il[i] * (1 - t) + il[i + 1] * t);
    for (let k = 0; k < nn; k++) {
      const v1 = il[k] + at(prep.fw[k]), v2 = il[k] + at(prep.bw[k]);
      if (v1 > tmax) tmax = v1; if (v2 > tmax) tmax = v2; if (v1 < tmin) tmin = v1; if (v2 < tmin) tmin = v2;
    }
    return { qp, qn, tmax, tmin };
  }

  // LM1 (EN 1991-2, 4.3.2) on a line beam: notional lanes per Table 4.1
  function lm1(w, aQ, aq1, aqi) {
    let n, wl;
    if (w < 5.4) { n = 1; wl = 3; } else if (w < 6) { n = 2; wl = w / 2; } else { n = Math.floor(w / 3); wl = 3; }
    const Qk = [300, 200, 100], lanes = [];
    for (let i = 0; i < n; i++) lanes.push({ name: 'Lane ' + (i + 1), w: wl, Q: i < 3 ? Qk[i] : 0, q: i === 0 ? 9 : 2.5 });
    const rem = Math.max(0, w - n * wl);
    if (rem > 1e-9) lanes.push({ name: 'Remaining area', w: rem, Q: 0, q: 2.5 });
    const axle = lanes.reduce((s, l) => s + aQ * l.Q, 0);
    const q = lanes.reduce((s, l, i) => s + (i === 0 ? aq1 : aqi) * l.q * l.w, 0);
    return { n, wl, lanes, axle, q };
  }

  function analyze(p, e, full = true) {
    const m = model(p, e), { nn, ns, nd, xs } = m;
    // permanent load
    const F = new Float64Array(nd);
    for (let k = 0; k < m.ne; k++) {
      const l = m.el[k].l, g = p.g;
      F[3 * k + 1] -= g * l / 2; F[3 * k + 2] -= g * l * l / 12; F[3 * k + 4] -= g * l / 2; F[3 * k + 5] += g * l * l / 12;
    }
    const dG = m.solve(F), MG = new Float64Array(ns), CG = new Float64Array(6);
    m.secMoments(dG, MG, p.g); m.colMoments(dG, CG);
    // influence lines: unit downward load at each node
    const IL = new Float64Array(ns * nn), CIL = new Float64Array(6 * nn);
    const tmp = new Float64Array(ns), ctmp = new Float64Array(6), u = new Float64Array(nd);
    for (let k = 0; k < nn; k++) {
      u.fill(0); u[3 * k + 1] = -1;
      const d = m.solve(u);
      m.secMoments(d, tmp, 0); m.colMoments(d, ctmp);
      for (let s = 0; s < ns; s++) IL[s * nn + k] = tmp[s];
      for (let s = 0; s < 6; s++) CIL[s * nn + k] = ctmp[s];
    }
    const prep = envPrep(xs, p.L, 1.2), L1 = p.lm1;
    const comb = (G, il) => {
      const E = envelope(il, xs, prep);
      const Qmax = L1.q * E.qp + L1.axle * E.tmax, Qmin = L1.q * E.qn + L1.axle * E.tmin;
      const gs = p.gam.Gsup, gi = p.gam.Ginf, gq = p.gam.Q;
      return { Qmax, Qmin, dmax: (G > 0 ? gs : gi) * G + gq * Qmax, dmin: (G < 0 ? gs : gi) * G + gq * Qmin };
    };
    const deck = [];
    for (let s = 0; s < ns; s++) deck.push({ x: m.sx[s], G: MG[s], ...comb(MG[s], IL.subarray(s * nn, (s + 1) * nn)) });
    const colsOut = [];
    for (let c = 0; c < 3; c++) colsOut.push([0, 1].map(j => ({ G: CG[2 * c + j], ...comb(CG[2 * c + j], CIL.subarray((2 * c + j) * nn, (2 * c + j + 1) * nn)) })));
    // key values
    const H = m.ci.map((n, i) => {
      const cand = [];
      if (n > 0) cand.push(deck[2 * (n - 1) + 1]);
      if (n < nn - 1) cand.push(deck[2 * n]);
      return Math.max(0, ...cand.map(d => -d.dmin));
    });
    const spanSag = [[m.ci[0], m.ci[1]], [m.ci[1], m.ci[2]]].map(([a, b]) => {
      let best = { v: 0, x: xs[a] };
      for (let s = 2 * a; s < 2 * b; s++) if (deck[s].dmax > best.v) best = { v: deck[s].dmax, x: deck[s].x };
      return best;
    });
    const S = Math.max(spanSag[0].v, spanSag[1].v);
    return { m, deck, cols: colsOut, H, spanSag, S, xs };
  }

  function objective(r, mode) {
    const vals = [...r.H, r.S];
    if (mode === 'minmax') return Math.max(...vals);
    if (mode === 'mean') return r.H.reduce((s, h) => s + Math.abs(h - r.S), 0) / 3;   // mean gap [kNm]
    if (mode === 'maxgap') return Math.max(...r.H.map(h => Math.abs(h - r.S)));   // largest gap [kNm]
    if (mode === 'relative') return Math.sqrt(r.H.reduce((s, h) => s + ((h - r.S) / r.S) ** 2, 0) / 3);
    return Math.sqrt(r.H.reduce((s, h) => s + (h - r.S) ** 2, 0) / 3);   // absolute RMS difference [kNm]
  }

  // One load state: uniform w on the whole deck + point loads [{x,P}] (nodes placed exactly under them)
  function snapshot(p, e, w, pts) {
    const on = pts.filter(a => a.x >= -1e-9 && a.x <= p.L + 1e-9).map(a => ({ x: Math.min(Math.max(a.x, 0), p.L), P: a.P }));
    const m = model(p, e, on.map(a => a.x)), F = new Float64Array(m.nd);
    for (let k = 0; k < m.ne; k++) {
      const l = m.el[k].l;
      F[3 * k + 1] -= w * l / 2; F[3 * k + 2] -= w * l * l / 12; F[3 * k + 4] -= w * l / 2; F[3 * k + 5] += w * l * l / 12;
    }
    on.forEach(a => { const k = m.xs.findIndex(x => Math.abs(x - a.x) < 1e-9); F[3 * k + 1] -= a.P; });
    const d = m.solve(F), M = new Float64Array(m.ns), C = new Float64Array(6);
    m.secMoments(d, M, w); m.colMoments(d, C);
    return { sx: m.sx, M, C, ci: m.ci, xs: m.xs };
  }

  return { analyze, objective, lm1, model, snapshot };
})();
if (typeof module !== 'undefined') module.exports = FE;
