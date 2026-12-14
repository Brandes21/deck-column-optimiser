import json, openseespy.opensees as ops
J=json.load(open('pt_os.json')); xs=J['xs']; nn=len(xs); E=33e6
ops.wipe(); ops.model('basic','-ndm',2,'-ndf',3)
for i,x in enumerate(xs): ops.node(i+1,x,0.0)
ops.geomTransf('Linear',1)
for i in range(nn-1): ops.element('elasticBeamColumn',i+1,i+1,i+2,4.8,E,8*0.6**3/12,1)
for j,n in enumerate(J['ci']): ops.node(1000+j,xs[n],-8.0); ops.fix(1000+j,1,1,1); ops.element('elasticBeamColumn',5000+j,1000+j,n+1,2.4,E,4*0.6**3/12,1)
ops.timeSeries('Linear',1); ops.pattern('Plain',1,1)
for i in range(nn-1):
  xm=(xs[i]+xs[i+1])/2; q=sum(d['q'] for d in J['dist'] if d['x0']<xm<d['x1'])
  if q: ops.eleLoad('-ele',i+1,'-type','-beamUniform',-q)
for nd in J['nodal']:
  k=min(range(nn),key=lambda i:abs(xs[i]-nd['x'])); ops.load(k+1,nd['Fx'],nd['Fy'],nd['M'])
ops.system('BandGeneral'); ops.numberer('RCM'); ops.constraints('Plain'); ops.integrator('LoadControl',1.0); ops.algorithm('Linear'); ops.analysis('Static'); ops.analyze(1)
M=[]; [M.extend([-ops.eleForce(i+1)[2],ops.eleForce(i+1)[5]]) for i in range(nn-1)]
C=[]; [C.extend([-ops.eleForce(5000+j)[2],ops.eleForce(5000+j)[5]]) for j in range(3)]
ops.reactions(); Ry=sum(ops.nodeReaction(1000+j)[1] for j in range(3)); Rx=sum(ops.nodeReaction(1000+j)[0] for j in range(3))
print('5. OpenSees PT load case: deck M diff %.1e (max |M| %.0f), column diff %.1e, sum reactions Fx %.2e Fy %.2e'%(max(abs(a-b) for a,b in zip(M,J['M'])),max(map(abs,M)),max(abs(a-b) for a,b in zip(C,J['C'])),Rx,Ry))
