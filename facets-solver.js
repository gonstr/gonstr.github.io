importScripts('facets-geometry.js');
// A subproblem is one rectangle or a pair that must be cut together.
function groups(pieces){
 const rest=pieces.slice(),out=[];
 while(rest.length){
  const p=rest.pop(),group=[p];
  if(p.mirror){
   const center=p.lo.map((v,i)=>(v+p.hi[i])/2);
   const other=reflect(center,p.mirror,p.bounds);
   const i=rest.findIndex(q=>q.lo.every((v,j)=>v<other[j]&&q.hi[j]>other[j]));
   if(i>=0)group.push(...rest.splice(i,1));
  }
  out.push(group);
 }
 return out;
}
function solve(board){
 const memo=new Map();
 const types=pairTypes.filter(t=>board.dots.some(p=>p[2]===t));
 if(types.some(t=>board.dots.filter(p=>p[2]===t).length!==2))return null;
 const key=p=>[...p.lo,...p.hi].join(',');
 // Only the geometry of unresolved partners matters outside a group.
 function signature(open){
  return open.map((p,i)=>!p?'':types[i]===14?dimensions(p):key(p)).join('|');
 }
 function plans(group){
  const id=group.map(key).sort().join(';');
  if(memo.has(id))return memo.get(id);
  if(group.some(seedless))return [];
  const best=new Map();
  const partners=types.map(t=>group.flatMap(p=>p.dots.filter(d=>d[2]===t).map(()=>p)));
  if(!group.some(unsatisfied)&&partners.every((ps,i)=>ps.length<2||paired(types[i],...ps))){
   const open=partners.map(ps=>ps.length===1?ps[0]:null);
   best.set(signature(open),{cuts:[],open});
   // An outside twin can need a smaller piece. For adjacency, extra
   // cuts can only reduce the available contact.
   if(!open.some((p,i)=>p&&types[i]===14))return [...best.values()];
  }
  for(const {cut} of divisions(group[0])){
   const children=groups(applyCut(group,cut));
   const [left,right=[{cuts:[],open:[]}]]=children.map(plans);
   for(const a of left)for(const b of right){
    if(a.open.some((p,i)=>p&&b.open[i]&&!paired(types[i],p,b.open[i])))continue;
    const open=partners.map((ps,i)=>ps.length===1?a.open[i]||b.open[i]:null);
    const sig=signature(open),prev=best.get(sig);
    if(!prev||prev.cuts.length>1+a.cuts.length+b.cuts.length){
     best.set(sig,{cuts:[cut,...a.cuts,...b.cuts],open});
    }
   }
  }
  const result=[...best.values()];
  memo.set(id,result);
  return result;
 }
 return plans([first(board)])[0]?.cuts??null;
}
onmessage=({data})=>postMessage(solve(data));
