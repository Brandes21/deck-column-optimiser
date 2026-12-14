# Mesh-independent OpenSees reference: own coarse mesh (ends, columns, loads, ~L/60 grid), exact Euler-Bernoulli
# field recovery M(x), v(x) inside elements. Compares at every solver section / node. Robust to the solver's tiny elements.
import json, sys, math, bisect
import openseespy.opensees as ops
cases = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'cases.json'))
TOL = 1e-4
def ref(c):
    p = c['p']; E = p['E']; L = p['L']; w = c['w']
    A = p['deck']['b'] * p['deck']['h']; I = p['deck']['b'] * p['deck']['h'] ** 3 / 12
    cb, ct, H = p['col']['b'], p['col']['t'], p['col']['H']; Ac, Ic = cb * ct, cb * ct ** 3 / 12
    top, base = p['col']['top'], p['col']['base']
    loads = [(min(max(q['x'], 0), L), q['P']) for q in c['pts'] if -1e-9 <= q['x'] <= L + 1e-9]
    pts = list(p['x'])
    def addpt(x):
        for y in pts:
            if abs(x - y) < TOL: return y
        pts.append(x); return x
    loads = [(addpt(x), P) for x, P in loads]
    for x in [0.0, L]: addpt(x)
    n = max(6, round(L / max(L / 60, 0.5)))
    for i in range(1, n):
        g = L * i / n
        if all(abs(g - y) > 0.3 * L / n for y in pts): pts.append(g)
    xs = sorted(pts); nn = len(xs)
    ops.wipe(); ops.model('basic', '-ndm', 2, '-ndf', 3)
    for i, x in enumerate(xs): ops.node(i + 1, x, 0.0)
    ops.geomTransf('Linear', 1)
    for i in range(nn - 1): ops.element('elasticBeamColumn', i + 1, i + 1, i + 2, A, E, I, 1)
    ops.uniaxialMaterial('Elastic', 1, E)
    ci = [xs.index(x) for x in p['x']]
    for k, nd in enumerate(ci):
        b = 100000 + k; ops.node(b, xs[nd], -H)
        if top == 'bearing' and base == 'pinned': ops.fix(b, 1, 1, 1); ops.element('Truss', 500000 + k, b, nd + 1, Ac, 1)
        elif top == 'bearing':
            ops.fix(b, 1, 1, 1); t = 200000 + k; ops.node(t, xs[nd], 0.0); ops.equalDOF(nd + 1, t, 1, 2)
            ops.element('elasticBeamColumn', 500000 + k, b, t, Ac, E, Ic, 1)
        else: ops.fix(b, 1, 1, 1 if base == 'fixed' else 0); ops.element('elasticBeamColumn', 500000 + k, b, nd + 1, Ac, E, Ic, 1)
    if top == 'bearing' and base == 'pinned': ops.fix(ci[1] + 1, 1, 0, 0)
    ops.timeSeries('Linear', 1); ops.pattern('Plain', 1, 1)
    if w:
        for i in range(nn - 1): ops.eleLoad('-ele', i + 1, '-type', '-beamUniform', -w)
    tot = w * L
    for x, P in loads: ops.load(xs.index(x) + 1, 0.0, -P, 0.0); tot += P
    ops.system('FullGeneral'); ops.numberer('Plain'); ops.constraints('Transformation'); ops.integrator('LoadControl', 1.0); ops.algorithm('Linear'); ops.analysis('Static')
    assert ops.analyze(1) == 0
    F = [ops.eleForce(i + 1) for i in range(nn - 1)]
    D = [ops.nodeDisp(i + 1) for i in range(nn)]
    C = []
    for k in range(3):
        if top == 'bearing' and base == 'pinned': C += [0.0, 0.0]
        else: f = ops.eleForce(500000 + k); C += [-f[2], f[5]]
    ops.reactions(); R = sum(ops.nodeReaction(100000 + k)[1] for k in range(3))
    def elem(x, side):  # side 0 = section is start of solver element (look right), 1 = end (look left)
        j = bisect.bisect_right(xs, x) - 1 if side == 0 else bisect.bisect_left(xs, x) - 1
        return min(max(j, 0), nn - 2)
    def M(x, side):
        if x < xs[0] - 1e-9 or x > xs[-1] + 1e-9 or (side == 1 and x <= xs[0] + 1e-9) or (side == 0 and x >= xs[-1] - 1e-9): return 0.0
        j = elem(x, side); s = x - xs[j]; f = F[j]; return -f[2] + f[1] * s - w * s * s / 2
    def v(x):
        j = elem(x, 0); l = xs[j + 1] - xs[j]; s = (x - xs[j]) / l
        h1, h2, h3, h4 = 1 - 3 * s * s + 2 * s ** 3, l * (s - 2 * s * s + s ** 3), 3 * s * s - 2 * s ** 3, l * (-s * s + s ** 3)
        return h1 * D[j][1] + h2 * D[j][2] + h3 * D[j + 1][1] + h4 * D[j + 1][2] - w * (s * l) ** 2 * (l - s * l) ** 2 / (24 * E * I)
    return M, v, C, R, tot
out = []
for c in cases:
    if c['err']: out.append((c['tag'], 'solver error: ' + c['err'])); continue
    M, v, C, R, tot = ref(c)
    sx = []; [sx.extend([c['xs'][k], c['xs'][k + 1]]) for k in range(len(c['xs']) - 1)]
    Mr = [M(x, i % 2) for i, x in enumerate(sx)]
    sc = max(1.0, max(abs(a) for a in Mr + C))
    eM = max(abs(a - b) for a, b in zip(Mr, c['M'])) / sc
    iM = max(range(len(Mr)), key=lambda i: abs(Mr[i] - c['M'][i]))
    eC = max(abs(a - b) for a, b in zip(C, c['C'])) / sc
    vr = [v(x) for x in c['xs']]; vs = [c['d'][3 * i + 1] for i in range(len(c['xs']))]
    ev = max(abs(a - b) for a, b in zip(vr, vs)) / max(1e-12, max(abs(a) for a in vr))
    nan = not all(math.isfinite(t) for t in c['M'] + c['C'] + c['d'])
    out.append((c['tag'], eM, eC, ev, abs(R - tot) / max(1, abs(tot)), nan, sx[iM], Mr[iM], c['M'][iM], len(c['xs'])))
lim = float(sys.argv[2]) if len(sys.argv) > 2 else 1e-5
print('%-46s %9s %9s %9s %9s' % ('case', 'deckM', 'colM', 'v', 'eqRef'))
bad = 0
for r in out:
    if len(r) == 2: print(r); bad += 1; continue
    if max(r[1:4]) > lim or r[5]:
        bad += 1; print('%-46s %9.2e %9.2e %9.2e %9.1e %s worst at x=%.6g ref %.2f solver %.2f n=%d' % (r[0][:46], *r[1:5], 'NaN' if r[5] else '', *r[6:]))
good = [r for r in out if len(r) > 2]
print('cases %d flagged(>%g) %d; max deckM %.2e colM %.2e v %.2e' % (len(out), lim, bad, *(max(r[i] for r in good) for i in (1, 2, 3))))
rnd = [r for r in good if r[0] == 'rand']
if rnd: print('random cases %d: max deckM %.2e colM %.2e v %.2e eqRef %.1e' % (len(rnd), *(max(r[i] for r in rnd) for i in (1, 2, 3, 4))))
