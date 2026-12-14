const FE=require('../../src/solver.js');
for (const [L,x] of [[60,[6,30,54]],[150,[20,75,130]],[300,[40,150,260]],[10,[1,5,9]]]) {
  const p={L,x,E:34e6,deck:{b:8,h:0.6},col:{b:4,t:0.6,H:8,top:'mono',base:'fixed'},g:120,gam:{Gsup:1,Ginf:1,Q:1},lm1:{axle:500,q:39.5}};
  const ref=FE.analyze(p,Math.min(0.05,L/2000)); const rows=[];
  for (const e of [Math.max(L/90,0.4),Math.max(0.25,L/400),L/200,L/100,L/40]) { const t=Date.now(); const r=FE.analyze(p,e); const dt=Date.now()-t;
    const err=Math.max(...r.H.map((h,i)=>Math.abs(h-ref.H[i])),Math.abs(r.S-ref.S))/ref.S;
    const og=Math.abs(FE.objective(r,'maxgap')-FE.objective(ref,'maxgap'));
    rows.push(`e=${e.toFixed(3)} nn=${r.m.nn} ${dt}ms relErr(H,S)=${err.toExponential(2)} |d maxgap|=${og.toFixed(1)} kNm`);}
  console.log(`L=${L} ref e=${Math.min(0.05,L/2000)}: H=${ref.H.map(v=>v.toFixed(0))} S=${ref.S.toFixed(0)}\n  `+rows.join('\n  '));
}
