const FE=require('../../src/solver.js');
const P0=(x,top='mono',base='fixed')=>({L:60,x,E:34e6,deck:{b:8,h:0.6},col:{b:4,t:0.6,H:8,top,base},g:0});
const T=(f)=>{try{return f()}catch(e){return 'THROWS: '+e.message}};
for (const dx of [1e-2,1e-3,1e-4,1e-5,1e-6,1e-7,1e-8,2e-9]) console.log('axle at 30+'+dx, T(()=>{
  const r=FE.snapshot(P0([6,30,54]),0.25,0,[{x:30+dx,P:500}]); const n=r.ci[1];
  return 'v_col '+r.d[3*n+1].toExponential(4)+' MB L/R '+r.M[2*n-1].toFixed(3)+' '+r.M[2*n].toFixed(3)}));
for (const dx of [1e-2,1e-3,1e-4,1e-5,1e-6,1e-7,1e-8,2e-9]) for (const tb of [['mono','fixed'],['bearing','fixed']]) console.log('col A at',dx,tb.join('/'), T(()=>{
  const r=FE.snapshot(P0([dx,30,60-dx],...tb),0.25,159.5,[]);
  return 'MB '+r.M[2*r.ci[1]-1].toFixed(2)+' colA top '+r.C[1].toFixed(2)+' v(15) '+r.d[3*r.xs.findIndex(x=>Math.abs(x-15)<1e-9)+1].toExponential(5)}));
// same via analyze (page path): column a1 tiny
for (const dx of [1e-3,1e-5,1e-6,1e-7,1e-8]) console.log('analyze a1=',dx, T(()=>{const r=FE.analyze({...P0([dx,30,60-dx]),g:120,gam:{Gsup:1,Ginf:1,Q:1},lm1:{axle:500,q:39.5}},0.25); return 'H '+r.H.map(v=>v.toFixed(1))+' S '+r.S.toFixed(1)}));
