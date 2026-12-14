import openseespy.opensees as ops
E=33e6; G=E/2.4; L=60; xs_c=[7.1,30,52.9]; n=240
def run(timo, w=120.0):
  ops.wipe(); ops.model('basic','-ndm',2,'-ndf',3)
  xs=sorted(set([round(i*L/n,6) for i in range(n+1)]+xs_c)); nn=len(xs)
  for i,x in enumerate(xs): ops.node(i+1,x,0.0)
  ops.geomTransf('Linear',1)
  A,I=4.8,8*0.6**3/12; Ac,Ic=2.4,4*0.6**3/12
  for i in range(nn-1):
    if timo: ops.element('ElasticTimoshenkoBeam',i+1,i+1,i+2,E,G,A,I,A*5/6,1)
    else: ops.element('elasticBeamColumn',i+1,i+1,i+2,A,E,I,1)
  for j,xc in enumerate(xs_c):
    k=xs.index(xc)+1; ops.node(1000+j,xc,-8.0); ops.fix(1000+j,1,1,1)
    if timo: ops.element('ElasticTimoshenkoBeam',5000+j,1000+j,k,E,G,Ac,Ic,Ac*5/6,1)
    else: ops.element('elasticBeamColumn',5000+j,1000+j,k,Ac,E,Ic,1)
  ops.timeSeries('Linear',1); ops.pattern('Plain',1,1)
  for i in range(nn-1): ops.eleLoad('-ele',i+1,'-type','-beamUniform',-w)
  ops.system('BandGeneral'); ops.numberer('RCM'); ops.constraints('Plain'); ops.integrator('LoadControl',1.0); ops.algorithm('Linear'); ops.analysis('Static'); ops.analyze(1)
  M=[]; 
  for i in range(nn-1): f=ops.eleForce(i+1); M+= [(xs[i],-f[2]),(xs[i+1],f[5])]
  kB=xs.index(30.0); kA=xs.index(7.1)
  return dict(MA=min(-ops.eleForce(kA)[2],ops.eleForce(kA)[5]), MB=min(ops.eleForce(kB)[5],-ops.eleForce(kB+1)[2]), Sag=max(m for x,m in M if 7.1<x<30), colA=ops.eleForce(5000)[5], v=min(ops.nodeDisp(i+1,2) for i in range(nn)))
eb=run(False); tb=run(True)
for k in eb: print(f'{k:5s} Euler-Bernoulli {eb[k]:12.4f}  Timoshenko {tb[k]:12.4f}  diff {100*(tb[k]-eb[k])/abs(eb[k]):6.2f} %')
