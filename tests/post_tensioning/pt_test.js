const FE=require('../../src/solver.js');const fs=require('fs');const {execSync}=require('child_process');
const pr=(...a)=>console.log(...a);
// 1. Port vs Python reference (user's image geometry: L=43.025, columns 4.3/22.5/40.7, infl 0.2)
const u=[0,4.3,13.4,22.5,31.6,40.7,43.025], v=[-0.15,0.2,-0.2,0.2,-0.2,0.2,-0.05], P=24000;
fs.writeFileSync('pt_case.json',JSON.stringify({u,v,P,infl:0.2}));
const ref=JSON.parse(execSync('python3 pt_py_ref.py').toString());
const t=FE.tendon(u.map((x,i)=>({x,e:v[i]})),P,0.2);
let err=0; ref.segs.forEach((s,i)=>{err=Math.max(err,Math.abs(s[0]-t.segs[i].u0),Math.abs(s[1]-t.segs[i].u1),Math.abs(s[2]-t.segs[i].w));});
pr('1. port vs Python: segments',t.segs.length,'max diff',err.toExponential(1),'V0',t.V0.toFixed(1),ref.V0.toFixed(1),'V1',t.V1.toFixed(1),ref.V1.toFixed(1));
pr('   boundaries',t.segs.map(s=>s.u0.toFixed(2)).join(' '),' sum Fy',t.sum.toExponential(1));
// 2. Determinate check: hinged layout (outer columns pendulums, middle fixed) => deck axial = P; cantilevers: M = P*e(x); spans: M - P*e linear
const base=(lay)=>({L:60,x:[7.1,30,52.9],E:33e6,deck:{b:8,h:0.6},col:{b:4,t:0.6,H:8,...lay},g:120,gam:{Gsup:1,Ginf:1,Q:1,P:1},lm1:{axle:0,q:0},
  pt:{sigma:5,eA:[0,0],eH:[0.2,0.2,0.2],eL:[-0.2,-0.2],low:0.5,infl:0.2}});
const hinged={top:['bearing','mono','bearing'],base:['pinned','fixed','pinned']};
let p=base(hinged); let r=FE.snapshot(p,0.25,0,[]); const Pf=r.pt.P;
let ec=0; for(let i=0;i<r.sx.length;i++){const x=r.sx[i]; if(x<7.1-1e-6||x>52.9+1e-6){ec=Math.max(ec,Math.abs(r.M[i]-Pf*r.pt.t.ecc(x)));}}
pr('2. P =',Pf,'kN; cantilevers: max |M - P*e| =',ec.toExponential(2),'kNm');
// secondary moment linear within each span: second difference ~0
const sec=[];for(let i=0;i<r.sx.length;i+=2) sec.push([r.sx[i],r.M[i]-Pf*r.pt.t.ecc(r.sx[i])]);
let lin=0; for(let i=1;i<sec.length-1;i++){const [x0,a]=sec[i-1],[x1,b]=sec[i],[x2,c]=sec[i+1]; if((x0>7.1&&x2<30)||(x0>30&&x2<52.9)){const interp=a+(c-a)*(x1-x0)/(x2-x0); lin=Math.max(lin,Math.abs(b-interp));}}
pr('   spans: secondary moment deviation from linear =',lin.toExponential(2),'kNm; secondary at B =',(sec.find(q=>Math.abs(q[0]-30)<0.2)[1]).toFixed(1));
// 3. regression: PT off gives old values
const q={...base({top:['mono','mono','mono'],base:['fixed','fixed','fixed']}),lm1:{axle:500,q:39.5}}; delete q.pt;
const a0=FE.analyze(q,0.25); pr('3. no PT regression H',a0.H.map(Math.round).join('/'),'S',Math.round(a0.S),'(expected 10520/10535/10520, 7366)');
// 4. PT on, rigid frame: export for OpenSees
const p4={...q,pt:base({}).pt}; const r4=FE.snapshot(p4,0.25,0,[]); const a4=FE.analyze(p4,0.25);
pr('4. rigid + PT: H',a4.H.map(Math.round).join('/'),'S',Math.round(a4.S), 'PT moment at B', Math.round(r4.MP[2*(r4.ci[1]-1)+1]));
fs.writeFileSync('pt_os.json',JSON.stringify({xs:r4.xs,ci:r4.ci,M:[...r4.MP],C:[...r4.CP],d:[...r4.d],dist:r4.pt.dist,nodal:r4.pt.nodal}));
