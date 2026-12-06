const C = require('../assets/js/core.js');
const ref = require('./ref.json');
let bad = {norm:0, loc:0, ratio:0, ts:0, tso:0, pr:0, ward:0, name:0}, first = {};
for (const [a,n] of ref.norm) { const m = C.normalizeAddress(a,true); if (m!==n){bad.norm++; first.norm ??= [a,n,m];} }
for (const [n,k] of ref.loc) { const m = C.localityKeys(n); if (JSON.stringify(m)!==JSON.stringify(k)){bad.loc++; first.loc ??= [n,k,m];} }
const eq=(x,y)=>Math.abs(x-y)<1e-6;
let maxd=0;
for (const [a,b,r,ts,tso,pr] of ref.pairs) {
  const F=C.fuzz;
  if(!eq(F.ratio(a,b),r)){bad.ratio++; first.ratio ??= [a,b,r,F.ratio(a,b)];}
  if(!eq(F.tokenSetRatio(a,b),ts)){bad.ts++; first.ts ??= [a,b,ts,F.tokenSetRatio(a,b)];}
  if(!eq(F.tokenSortRatio(a,b),tso)){bad.tso++; first.tso ??= [a,b,tso,F.tokenSortRatio(a,b)];}
  const p=F.partialRatio(a,b); maxd=Math.max(maxd,Math.abs(p-pr));
  if(!eq(p,pr)){bad.pr++; first.pr ??= [a,b,pr,p];}
}
for (const [w,e] of ref.ward) { const m=C.splitNextlineMerged(w).sort(); if (JSON.stringify(m)!==JSON.stringify(e)){bad.ward++; first.ward ??= [w,e,m];} }
console.log(JSON.stringify(bad), 'maxPartialDiff', maxd);
console.log(JSON.stringify(first,null,1).slice(0,1800));
