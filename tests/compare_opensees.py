import json, openseespy.opensees as ops
E=34e6
for c in json.load(open('cases.json')):
  xs=c['xs']; nn=len(xs)
  ops.wipe(); ops.model('basic','-ndm',2,'-ndf',3)
  for i,x in enumerate(xs): ops.node(i+1,x,0.0)
  ops.geomTransf('Linear',1)
  for i in range(nn-1): ops.element('elasticBeamColumn',i+1,i+1,i+2,4.8,E,8*0.6**3/12,1)
  for k,n in enumerate(c['ci']):
    ops.node(1000+k,xs[n],-8.0); ops.fix(1000+k,1,1,1); ops.element('elasticBeamColumn',5000+k,1000+k,n+1,2.4,E,4*0.6**3/12,1)
  ops.timeSeries('Linear',1); ops.pattern('Plain',1,1)
  for i in range(nn-1): ops.eleLoad('-ele',i+1,'-type','-beamUniform',-c['w'])
  for q in c['pts']:
    if q['x']<0: continue
    k=min(range(nn),key=lambda i:abs(xs[i]-q['x'])); assert abs(xs[k]-q['x'])<1e-9; ops.load(k+1,0.0,-q['P'],0.0)
  ops.system('BandGeneral'); ops.numberer('RCM'); ops.constraints('Plain'); ops.integrator('LoadControl',1.0); ops.algorithm('Linear'); ops.analysis('Static'); ops.analyze(1)
  M=[]; [M.extend([-ops.eleForce(i+1)[2],ops.eleForce(i+1)[5]]) for i in range(nn-1)]
  C=[]; [C.extend([-ops.eleForce(5000+k)[2],ops.eleForce(5000+k)[5]]) for k in range(3)]
  # reactions vs total load
  ops.reactions(); R=sum(ops.nodeReaction(1000+k)[1] for k in range(3)); tot=c['w']*c['L']+sum(q['P'] for q in c['pts'] if 0<=q['x']<=c['L'])
  print('L=%.1f a1=%.2f a2=%.2f: max|M|=%.0f  deck diff=%.1e  column diff=%.1e  sum reactions %.3f vs load %.3f'%(c['L'],c['a1'],c['a2'],max(map(abs,M)),max(abs(a-b) for a,b in zip(M,c['M'])),max(abs(a-b) for a,b in zip(C,c['C'])),R,tot))
