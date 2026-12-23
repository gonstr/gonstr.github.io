// Rectangles have exclusive right/bottom bounds. Dot coordinates are cell indices.
const first=({cols,rows,dots,diamonds=[],mirror})=>({
 lo:[0,0],hi:[cols,rows],bounds:[cols,rows],dots,diamonds,mirror,seeded:dots.some(isSeed)
});
// 0/1 are white/black dots, 2/3 are white/black stars.
const colour=p=>p[2]%2;
const isStar=p=>p[2]===2||p[2]===3;
const isCount=p=>p[2]>=4&&p[2]<=7;
const isShape=p=>p[2]>=8&&p[2]<=10;
const isLink=p=>p[2]===11||p[2]===12;
const isSeed=p=>p[2]===13;
const isTwin=p=>p[2]===14;
const isCancel=p=>p[2]===15;
const pairTypes=[11,12,14];
const dimensions=p=>p.hi.map((v,i)=>v-p.lo[i]).sort((a,b)=>a-b).join('x');
const paired=(type,a,b)=>a!==b&&(type===14?dimensions(a)===dimensions(b):neighbours(a,b));
const shapeOf=({lo,hi})=>{
 const w=hi[0]-lo[0],h=hi[1]-lo[1];
 return w===h?8:w>h?9:10;
};
function neighbours(a,b){
 const dx=Math.min(a.hi[0],b.hi[0])-Math.max(a.lo[0],b.lo[0]);
 const dy=Math.min(a.hi[1],b.hi[1])-Math.max(a.lo[1],b.lo[1]);
 return (dx===0&&dy>0)||(dy===0&&dx>0);
}
// Pieces only shrink. A separated pair that lost contact cannot reconnect.
function linkFaults(pieces,early=false){
 const errors=[];
 for(const type of pairTypes){
  const pair=pieces.flatMap(piece=>piece.dots.filter(p=>p[2]===type).map(p=>({p,piece})));
  if(pair.length===2){
   const [a,b]=pair;
   if(early&&(type===14||a.piece===b.piece))continue;
   if(paired(type,a.piece,b.piece))continue;
  }
  errors.push(...pair.map(e=>e.p));
 }
 return errors;
}
const boardFaults=pieces=>pieces.flatMap(faults).concat(linkFaults(pieces));
const cutSides=({lo,hi,bounds})=>Number(lo[0]>0)+Number(lo[1]>0)+
 Number(hi[0]<bounds[0])+Number(hi[1]<bounds[1]);
// Later cuts can remove potential partners, but never bring one back.
function strandedStars({dots}){
 return dots.filter(p=>isStar(p)&&!dots.some(q=>p!==q&&q[2]<4&&colour(p)===colour(q)));
}
function localFaults(piece,dots){
 const counts=[0,0,0,0];
 for(const p of dots)if(p[2]<4)counts[p[2]]++;
 return dots.filter(p=>{
  if(p[2]>10)return false;
  if(isShape(p))return shapeOf(piece)!==p[2];
  if(isCount(p))return cutSides(piece)!==p[2]-3;
  if(!isStar(p))return counts[0]&&counts[1];
  const c=colour(p);
  return counts[c]+counts[c+2]!==2;
 });
}
const seedless=p=>p.seeded&&!p.dots.some(isSeed);
function faults(piece){
 const {dots,diamonds}=piece;
 const errors=diamonds.slice();
 if(piece.seeded){
  const seeds=dots.filter(isSeed);
  if(!seeds.length)errors.push(piece);
  if(seeds.length>1)errors.push(...seeds);
 }
 const cancel=dots.filter(isCancel);
 const wrong=localFaults(piece,dots);
 // Each eraser must fix a real local conflict. Paired and structural
 // clues stay active, and two erasers must be separated.
 if(cancel.length===1&&wrong.length&&dots.some(p=>
   p[2]<=10&&!localFaults(piece,dots.filter(q=>q!==p)).length))return errors;
 return errors.concat(cancel,wrong);
}
function irreversible(pieces){
 const errors=linkFaults(pieces,true);
 for(const p of pieces){
  if(seedless(p))errors.push(p);
  if(!p.dots.some(isCancel))errors.push(...strandedStars(p),
   ...p.dots.filter(d=>isCount(d)&&cutSides(p)>d[2]-3));
 }
 return errors;
}
const unsatisfied=piece=>faults(piece).length>0;
function divisions(piece){
 const {lo,hi,dots,diamonds}=piece,options=[];
 for(const axis of [0,1]){
  for(let n=lo[axis]+1;n<hi[axis];n++){
   const left=dots.filter(d=>d[axis]<n),right=dots.filter(d=>d[axis]>=n);
   const start=lo.slice(),end=hi.slice();
   start[axis]=end[axis]=n;
   // A diamond on the cut itself is satisfied and leaves both children.
   options.push({cut:[start,end],children:[
    {...piece,hi:end,dots:left,diamonds:diamonds.filter(d=>d[axis]<n)},
    {...piece,lo:start,dots:right,diamonds:diamonds.filter(d=>d[axis]>n)}
   ]});
  }
 }
 return options;
}
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
function splitOnce(pieces,[from,to]){
 for(const piece of pieces){
  const match=divisions(piece).find(({cut:[a,b]})=>
   (same(a,from)&&same(b,to))||(same(b,from)&&same(a,to)));
  if(match)return pieces.filter(p=>p!==piece).concat(match.children);
 }
}

// A move is stored as the selected segment. Reflection is deterministic,
// so the preview, solver, undo and playback all expand it the same way.
const mirrorAxis=mirror=>mirror==='vertical'?0:1;
function reflect(p,mirror,bounds){
 const axis=mirrorAxis(mirror);
 return p.map((v,i)=>i===axis?bounds[i]-v:v);
}
function segments(cut,mirror,bounds){
 if(!mirror)return [cut];
 const reflected=cut.map(p=>reflect(p,mirror,bounds));
 if(reflected.every(p=>cut.some(q=>same(p,q))))return [cut];
 if(reflected[0].some((v,i)=>v>reflected[1][i]))reflected.reverse();
 return [cut,reflected];
}
function applyCut(pieces,cut){
 const {mirror,bounds}=pieces[0];
 for(const segment of segments(cut,mirror,bounds)){
  pieces=splitOnce(pieces,segment);
  if(!pieces)return;
 }
 return pieces;
}
