const FE=require('../../src/solver.js');
const p={L:60,x:[6.78,30,53.22],E:33e6,deck:{b:8,h:0.6},col:{b:4,t:0.6,H:8,top:['mono','mono','mono'],base:['fixed','fixed','fixed']},g:120,gam:{Gsup:1,Ginf:1,Q:1,P:1},lm1:{axle:500,q:39.5},pt:{sigma:5,eA:[0,0],eH:[0.2,0.2,0.2],eL:[-0.2,-0.2],low:0.5,infl:0.2}};
const r=FE.snapshot(p,0.25,159.5,[{x:15,P:500},{x:16.2,P:500}]);
const n=r.M.length; console.log('snapshot total M at x=0:',r.M[0].toExponential(2),' x=L:',r.M[n-1].toExponential(2),' PT-only at ends:',r.MP[0].toExponential(2),r.MP[n-1].toExponential(2));
console.log('M near end:',[0,1,2,3,4,5].map(i=>r.sx[i].toFixed(2)+':'+r.M[i].toFixed(1)).join('  '));
const a=FE.analyze(p,0.25); console.log('envelope at ends dmax/dmin:',a.deck[0].dmax.toFixed(2),a.deck[0].dmin.toFixed(2),a.deck[a.deck.length-1].dmax.toFixed(2));
// with eccentric anchor
p.pt.eA=[-0.15,0.1]; const r2=FE.snapshot(p,0.25,0,[]); console.log('eA=-0.15: PT M at x=0',r2.MP[0].toFixed(1),' expected P*e =',(24000*-0.15).toFixed(1));
