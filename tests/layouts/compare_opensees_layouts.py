import json, openseespy.opensees as ops
E=34e6
for k,c in json.load(open('lay.json')).items():
  xs=c['xs']; nn=len(xs)
  ops.wipe(); ops.model('basic','-ndm',2,'-ndf',3)
  for i,x in enumerate(xs): ops.node(i+1,x,0.0)
  ops.geomTransf('Linear',1)
  for i in range(nn-1): ops.element('elasticBeamColumn',i+1,i+1,i+2,4.8,E,8*0.6**3/12,1)
  for j,n in enumerate(c['ci']):
    top,base=c['c']['top'][j],c['c']['base'][j]
    ops.node(1000+j,xs[n],-8.0); ops.fix(1000+j,1,1,1 if base=='fixed' else 0)
    tn=n+1
    if top!='mono': tn=2000+j; ops.node(tn,xs[n],0.0); ops.equalDOF(n+1,tn,1,2)
    ops.element('elasticBeamColumn',5000+j,1000+j,tn,2.4,E,4*0.6**3/12,1)
  ops.timeSeries('Linear',1); ops.pattern('Plain',1,1)
  for i in range(nn-1): ops.eleLoad('-ele',i+1,'-type','-beamUniform',-159.5)
  for x in (17.3,18.5):
    kk=min(range(nn),key=lambda i:abs(xs[i]-x)); ops.load(kk+1,0.0,-500.0,0.0)
  ops.system('BandGeneral'); ops.numberer('RCM'); ops.constraints('Transformation'); ops.integrator('LoadControl',1.0); ops.algorithm('Linear'); ops.analysis('Static'); ops.analyze(1)
  M=[]; [M.extend([-ops.eleForce(i+1)[2],ops.eleForce(i+1)[5]]) for i in range(nn-1)]
  C=[]; [C.extend([-ops.eleForce(5000+j)[2],ops.eleForce(5000+j)[5]]) for j in range(3)]
  v=[ops.nodeDisp(i+1,2) for i in range(nn)]
  print(k,'deck M diff %.1e  col diff %.1e  v diff %.1e'%(max(abs(a-b) for a,b in zip(M,c['M'])),max(abs(a-b) for a,b in zip(C,c['C'])),max(abs(a-c['d'][3*i+1]) for i,a in enumerate(v))))
