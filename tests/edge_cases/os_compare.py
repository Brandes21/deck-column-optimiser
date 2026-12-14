# Independent OpenSees reference for every case in cases.json (from gen_cases.js)
import json, sys, math
import openseespy.opensees as ops
cases = json.load(open('cases.json'))
worst = {}
rows = []
def solver_reactions(c):
    xs, M, w, ci = c['xs'], c['M'], c['w'], c['ci']
    ne = len(xs) - 1
    P = [0.0] * len(xs)
    L = c['p']['L']
    for q in c['pts']:
        if -1e-9 <= q['x'] <= L + 1e-9:
            x = min(max(q['x'], 0), L); k = min(range(len(xs)), key=lambda i: abs(xs[i] - x)); P[k] += q['P']
    V1 = []; V2 = []
    for k in range(ne):
        l = xs[k + 1] - xs[k]; v1 = (M[2 * k + 1] - M[2 * k] + w * l * l / 2) / l; V1.append(v1); V2.append(v1 - w * l)
    R = []
    for n in ci:
        left = V2[n - 1] if n > 0 else 0.0; right = V1[n] if n < ne else 0.0
        R.append(right - left + P[n])
    return R
for c in cases:
    if c['err']:
        rows.append((c['tag'], 'SOLVER ERROR ' + c['err'])); continue
    p = c['p']; xs = c['xs']; nn = len(xs); E = p['E']; L = p['L']
    A = p['deck']['b'] * p['deck']['h']; I = p['deck']['b'] * p['deck']['h'] ** 3 / 12
    cb, ct, H = p['col']['b'], p['col']['t'], p['col']['H']; Ac, Ic = cb * ct, cb * ct ** 3 / 12
    top, base = p['col']['top'], p['col']['base']
    # geometric checks on the solver mesh
    geo = []
    for k, x in enumerate(p['x']):
        if abs(xs[c['ci'][k]] - x) > 1e-9: geo.append('col%d at %.6g not %.6g' % (k, xs[c['ci'][k]], x))
    ops.wipe(); ops.model('basic', '-ndm', 2, '-ndf', 3)
    for i, x in enumerate(xs): ops.node(i + 1, x, 0.0)
    ops.geomTransf('Linear', 1)
    for i in range(nn - 1): ops.element('elasticBeamColumn', i + 1, i + 1, i + 2, A, E, I, 1)
    ops.uniaxialMaterial('Elastic', 1, E)
    for k, n in enumerate(c['ci']):
        b = 1000000 + k; ops.node(b, xs[n], -H)
        if top == 'bearing' and base == 'pinned':
            ops.fix(b, 1, 1, 1); ops.element('Truss', 5000000 + k, b, n + 1, Ac, 1)
        elif top == 'bearing':
            ops.fix(b, 1, 1, 1); t = 2000000 + k; ops.node(t, xs[n], 0.0); ops.equalDOF(n + 1, t, 1, 2)
            ops.element('elasticBeamColumn', 5000000 + k, b, t, Ac, E, Ic, 1)
        else:
            ops.fix(b, 1, 1, 1 if base == 'fixed' else 0); ops.element('elasticBeamColumn', 5000000 + k, b, n + 1, Ac, E, Ic, 1)
    if top == 'bearing' and base == 'pinned': ops.fix(c['ci'][1] + 1, 1, 0, 0)
    ops.timeSeries('Linear', 1); ops.pattern('Plain', 1, 1)
    for i in range(nn - 1):
        if c['w']: ops.eleLoad('-ele', i + 1, '-type', '-beamUniform', -c['w'])
    tot = c['w'] * L
    for q in c['pts']:
        if q['x'] < -1e-9 or q['x'] > L + 1e-9: continue
        x = min(max(q['x'], 0), L); k = min(range(nn), key=lambda i: abs(xs[i] - x))
        if abs(xs[k] - x) > 1e-9: geo.append('load at %.6g not on node' % x)
        ops.load(k + 1, 0.0, -q['P'], 0.0); tot += q['P']
    ops.system("UmfPack"); ops.numberer("RCM"); ops.constraints('Transformation'); ops.integrator('LoadControl', 1.0); ops.algorithm('Linear'); ops.analysis('Static')
    if ops.analyze(1) != 0:
        rows.append((c['tag'], 'OPENSEES FAILED')); continue
    M = []; [M.extend([-ops.eleForce(i + 1)[2], ops.eleForce(i + 1)[5]]) for i in range(nn - 1)]
    C = []
    for k in range(3):
        if top == 'bearing' and base == 'pinned': C.extend([0.0, 0.0])
        else:
            f = ops.eleForce(5000000 + k); C.extend([-f[2], f[5]])
    d = []
    for i in range(nn): d.extend(ops.nodeDisp(i + 1))
    ops.reactions(); R = [ops.nodeReaction(1000000 + k)[1] for k in range(3)]
    Rx = sum(ops.nodeReaction(1000000 + k)[0] for k in range(3)) + (ops.nodeReaction(c['ci'][1] + 1)[0] if top == 'bearing' and base == 'pinned' else 0)
    Rs = solver_reactions(c)
    sM = max(1.0, max(abs(v) for v in M + C)); sD = max(1e-12, max(abs(v) for v in d))
    eM = max(abs(a - b) for a, b in zip(M, c['M'])) / sM
    eC = max(abs(a - b) for a, b in zip(C, c['C'])) / sM
    ev = max(abs(d[3 * i + 1] - c['d'][3 * i + 1]) for i in range(nn)) / max(1e-12, max(abs(d[3 * i + 1]) for i in range(nn)))
    eu = max(abs(d[3 * i] - c['d'][3 * i]) for i in range(nn)) / sD
    et = max(abs(d[3 * i + 2] - c['d'][3 * i + 2]) for i in range(nn)) / max(1e-15, max(abs(d[3 * i + 2]) for i in range(nn)))
    eR = max(abs(a - b) for a, b in zip(R, Rs)) / max(1.0, abs(tot))
    eq = abs(sum(R) - tot) / max(1.0, abs(tot))
    nan = any(not math.isfinite(v) for v in c['M'] + c['C'] + c['d'])
    rows.append((c['tag'], eM, eC, ev, eu, et, eR, eq, abs(Rx), nan, geo, len(xs)))
bad = 0
print('%-48s %8s %8s %8s %8s %8s %8s %8s' % ('case', 'deckM', 'colM', 'v', 'u', 'theta', 'R', 'eqOS'))
for r in rows:
    if len(r) == 2: print('%-48s %s' % r); bad += 1; continue
    flag = bool(max(r[1:6]) > 1e-6 or r[6] > 1e-6 or r[9] or r[10])
    if flag or '-v' in sys.argv: print('%-48s %8.1e %8.1e %8.1e %8.1e %8.1e %8.1e %8.1e %s %s n=%d' % (r[0][:48], *r[1:8], 'NaN!' if r[9] else '', r[10], r[11]))
    bad += flag
nr = [r for r in rows if len(r) > 2]
print('cases', len(rows), 'flagged', bad)
for i, n in enumerate(['deckM', 'colM', 'v', 'u', 'theta', 'R', 'eqOS']):
    j = max(range(len(nr)), key=lambda q: nr[q][i + 1]); print('max rel err %-6s %.2e  (%s)' % (n, nr[j][i + 1], nr[j][0]))
rand = [r for r in nr if r[0] == 'rand']
print('random cases:', len(rand), 'max deckM %.1e colM %.1e v %.1e R %.1e' % tuple(max(r[i] for r in rand) for i in (1, 2, 3, 6)))
