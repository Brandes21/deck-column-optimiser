const FE=require('../../src/solver.js');const fs=require('fs');
const out={};
const L={rigid:{top:['mono','mono','mono'],base:['fixed','fixed','fixed']},
 hinged:{top:['bearing','mono','bearing'],base:['pinned','fixed','pinned']},
 pinbase:{top:['mono','mono','mono'],base:['pinned','pinned','pinned']}};
for(const [k,c] of Object.entries(L)){
 const p={L:60,x:[7.1,30,52.9],E:34e6,deck:{b:8,h:0.6},col:{b:4,t:0.6,H:8,...c},g:120,gam:{Gsup:1,Ginf:1,Q:1},lm1:{axle:500,q:39.5}};
 const r=FE.snapshot(p,0.25,159.5,[{x:17.3,P:500},{x:18.5,P:500}]);
 const a=FE.analyze(p,0.25);
 out[k]={c,xs:r.xs,ci:r.ci,M:[...r.M],C:[...r.C],d:[...r.d]};
 console.log(k,'H',a.H.map(Math.round).join('/'),'S',Math.round(a.S),'C',[...r.C].map(Math.round).join(','));
}
fs.writeFileSync('lay.json',JSON.stringify(out));
