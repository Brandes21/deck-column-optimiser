const FE=require('../src/solver.js');const fs=require('fs');
const base=(a1,a2,L=60)=>({L,x:[a1,L/2,L-a2],E:34e6,deck:{b:8,h:0.6},col:{b:4,t:0.6,H:8,top:'mono',base:'fixed'},g:120,gam:{Gsup:1,Ginf:1,Q:1},lm1:FE.lm1(8,1,1,1)});
const pr=(...a)=>console.log(...a);
// 1. Hand formulas: continuous beam on near-rigid pinned supports (bearing + very stiff column axially)
pr('--- 1. Hand formulas (bearings, rigid supports) ---');
{ const p={...base(0,0),col:{b:4000,t:0.6,H:8,top:'bearing',base:'fixed'}};
  let r=FE.snapshot(p,0.25,120,[]); const iB=2*(r.ci[1]-1)+1;
  pr('Two equal spans 30 m, UDL 120: M_B FE =',r.M[iB].toFixed(1),' exact -wl²/8 =',(-120*900/8).toFixed(1));
  let maxS=Math.max(...r.M); pr('  max sag FE =',maxS.toFixed(1),' exact 9wl²/128 =',(9*120*900/128).toFixed(1));
  // point load P=100 at 10 m in span 1: three-moment eq: M_B = -P a b (l+a) /(4 l²)  (two equal spans, a from A)
  r=FE.snapshot(p,0.25,0,[{x:10,P:100}]); const a=10,b=20,l=30;
  pr('Point load 100 kN at x=10: M_B FE =',r.M[iB].toFixed(3),' exact =',(-100*a*b*(l+a)/(4*l*l)).toFixed(3));
  // cantilever: a=6 m, UDL: moment at A = -w a²/2
  const p2={...base(6,6),col:{b:4000,t:0.6,H:8,top:'bearing',base:'fixed'}}; r=FE.snapshot(p2,0.25,120,[]);
  const nA=r.ci[0]; pr('Cantilever 6 m UDL 120: M_A FE =',r.M[2*(nA-1)+1].toFixed(1),' exact -wa²/2 =',(-120*36/2).toFixed(1));
  // with symmetric cantilever moments Mc at A and C: M_B = -wl²/8 + Mc... three-moment: 2M_B(2l) = -wl³/2 - 2*Mc*l  => M_B = -wl²/8 - Mc/2
  const Mc=-120*36/2, l2=24; pr('  M_B FE =',r.M[2*(r.ci[1]-1)+1].toFixed(1),' exact -wl²/8 - Mc/2 =',(-120*l2*l2/8-Mc/2).toFixed(1));
}
// 2. Equilibrium on the frame model
pr('--- 2. Equilibrium (frame, rigid joints) ---');
{ const p=base(6.17,5.9); const r=FE.snapshot(p,0.25,159.5,[{x:17.3,P:500},{x:18.5,P:500}]);
  let worst=0; r.ci.forEach((n,c)=>{ const jump=r.M[2*n]-r.M[2*(n-1)+1]; worst=Math.max(worst,Math.abs(jump-r.C[2*c+1])); pr(`  column ${'ABC'[c]}: deck jump ${jump.toFixed(3)}  column top ${r.C[2*c+1].toFixed(3)}`); });
  // global vertical equilibrium via shear: reactions = column axial forces; compute from model
  pr('  max |jump - column top moment| =',worst.toExponential(2));
}
// 3. Mesh convergence
pr('--- 3. Mesh convergence (envelope key values) ---');
for(const e of [1,0.5,0.25,0.1]){ const r=FE.analyze(base(6.17,5.9),e); pr(`  e=${e} m: H=${r.H.map(v=>v.toFixed(1)).join(', ')}  S=${r.S.toFixed(1)}`); }
// 4. Envelope checks
pr('--- 4. Envelope vs brute force ---');
{ const p=base(6.17,5.9), r=FE.analyze(p,0.25), m=r.m;
  // (a) UDL: qpos+qneg must equal full-UDL response
  const full=FE.snapshot(p,0.25,1,[]); let worstU=0;
  // map sections: same mesh (no extra nodes) so same order
  for(let s=0;s<m.ns;s++){ const d=r.deck[s]; const qsum=(d.Qmax+d.Qmin) - 0; }
  // recompute IL integrals directly
  const nn=m.nn; const IL=[]; // reconstruct IL for chosen sections
  const secs=[2*(r.m.ci[0]-1)+1, 2*r.m.ci[1]-1, 2*r.m.ci[1], 2*r.m.ci[2]]; 
  const sag=r.spanSag; const sagSec=[...Array(m.ns).keys()].filter(s=>Math.abs(m.sx[s]-sag[0].x)<1e-9)[0];
  secs.push(sagSec);
  for(const s of secs){
    // brute-force tandem: exact nodes under axles, step 0.05 m
    let tmax=-1e18,tmin=1e18; const L1={q:0};
    for(let t=-1.2;t<=60+1e-9;t+=0.05){ const q=FE.snapshot(p,0.25,0,[{x:t,P:1},{x:t+1.2,P:1}]);
      // find same x section: pick section with same x and same side (index parity relative)
      const xs=m.sx[s], left=(s%2===1); let best=null;
      for(let k=0;k<q.sx.length;k++) if(Math.abs(q.sx[k]-xs)<1e-9 && ((k%2===1)===left)) {best=k;break;}
      const v=q.M[best]; tmax=Math.max(tmax,v); tmin=Math.min(tmin,v);}
    tmax=Math.max(0,tmax); tmin=Math.min(0,tmin);
    // envelope from analyze (per unit axle): recover via Q with udl removed
    const pa={...p,lm1:{axle:1,q:0}}, ra=FE.analyze(pa,0.25), d=ra.deck[s];
    // full-UDL check
    const pu={...p,lm1:{axle:0,q:1}}, ru=FE.analyze(pu,0.25), du=ru.deck[s];
    const fs2=full.M[[...Array(full.sx.length).keys()].find(k=>Math.abs(full.sx[k]-m.sx[s])<1e-9 && ((k%2===1)===(s%2===1)))];
    pr(`  x=${m.sx[s].toFixed(2)}${s%2?' (left side)':' (right side)'}: tandem max/min envelope ${d.Qmax.toFixed(3)}/${d.Qmin.toFixed(3)}  brute force ${tmax.toFixed(3)}/${tmin.toFixed(3)} | UDL+ + UDL- = ${(du.Qmax+du.Qmin).toFixed(3)} vs full-UDL solve ${fs2.toFixed(3)}`);
  }
}
// 5. export random cases for OpenSees
const cases=[];
for(let i=0;i<6;i++){ const L=40+Math.random()*60, a1=Math.random()*L*0.3, a2=Math.random()*L*0.3, t=Math.random()*L;
  const p=base(a1,a2,L); const w=100+Math.random()*80; const pts=[{x:t,P:500},{x:t+1.2,P:500}];
  const r=FE.snapshot(p,0.25,w,pts); cases.push({L,a1,a2,w,pts:pts.filter(q=>q.x<=L),xs:r.xs,ci:r.ci,M:[...r.M],C:[...r.C]}); }
fs.writeFileSync('cases.json',JSON.stringify(cases));
