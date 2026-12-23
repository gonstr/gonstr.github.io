const equal=(p,q)=>p[0]===q[0]&&p[1]===q[1];
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
// Each step follows one grid edge.
function adjacent(a,b){
 return Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])===1;
}
function gcd(a,b){return b?gcd(b,a%b):a}
function span(a,b){
 const n=gcd(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
 return Array.from({length:n},(_,i)=>lerp(a,b,(i+1)/n).map(Math.round));
}
function intersect(a,b,c,d){
 const u=cross(a,b,c),v=cross(a,b,d);
 if(u*v>=0||cross(c,d,a)*cross(c,d,b)>=0)return null;
 return lerp(c,d,u/(u-v));
}
function contains(loop,[x,y]){
 let odd=false;
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
   const [a,b]=loop[i],[c,d]=loop[j];
   if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))odd=!odd;
 }
 return odd;
}
const hasPoint=(points,p)=>points.some(q=>equal(q,p));
const edgeMark=([x,y])=>Number.isInteger(x)!==Number.isInteger(y);
const cellMark=([x,y])=>!Number.isInteger(x)&&!Number.isInteger(y);
const slope={horizontal:[1,0],vertical:[0,1]};
const edgeType=p=>Number.isInteger(p[0])?'vertical':'horizontal';
const gapLength=.36;
function covers(a,b,p){
 return cross(a,b,p)===0&&(a[0]-p[0])*(b[0]-p[0])<=0&&(a[1]-p[1])*(b[1]-p[1])<=0;
}
function follows(s,a,b){
 if(!covers(a,b,s.p))return false;
 const d=slope[s.type];
 return !d||(b[0]-a[0])*d[1]===(b[1]-a[1])*d[0];
}
// Find the first missing piece along a span. Use the same dimensions for
// drawing, the drag stop, the solution checker and the search graph.
function gapStop(l,a,b,aiming=false){
 let stop=1;
 for(const {type,p} of l.symbols){
   if(type!=='gap')continue;
   const k=Number.isInteger(p[0])?1:0,j=1-k;
   const along=b[k]-a[k],across=b[j]-a[j];
   if(a[j]===p[j]&&along&&(across===0||aiming&&Math.abs(across)<.16)){
     const near=(p[k]-a[k]-Math.sign(along)*gapLength/2)/along;
     if(near>=0)stop=Math.min(stop,near);
   }else if(across){
     const t=(p[j]-a[j])/across;
     if(t>0&&t<stop&&Math.abs(a[k]+along*t-p[k])<gapLength/2)stop=t;
   }
 }
 return stop;
}
// Close each rim-to-rim stretch clockwise.
// A pair of points is separated if any cycle has them on opposite sides.
function inspect(l,path){
 const {cols:w,h,symbols}=l,loops=[],faults=[],bad=new Set(),lit=new Set();
 const edge=([x,y])=>y===0?x:x===w?w+y:y===h?2*w+h-x:x===0?2*w+2*h-y:null;
 const corners=[[0,0],[w,0],[w,h],[0,h]],perimeter=2*(w+h);
 // A loose tail from an interior start does not split the board.
 let last=edge(path[0])===null?null:0;
 for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   if(!adjacent(a,b)||hasPoint(path.slice(0,i),b)||i<path.length-1&&hasPoint(l.ends,b))faults.push(b);
   const stop=gapStop(l,a,b);
   if(stop<1)faults.push(lerp(a,b,stop));
   if(edge(b)!==null&&last!==null){
     const from=edge(b),to=edge(path[last]);
     const along=p=>(edge(p)-from+perimeter)%perimeter;
     const rim=corners.filter(p=>along(p)>0&&along(p)<(to-from+perimeter)%perimeter).sort((p,q)=>along(p)-along(q));
     loops.push([...path.slice(last,i+1),...rim]);
   }
   if(edge(b)!==null)last=i;
 }
 const groups=new Map();
 for(const s of symbols){
   if(s.type==='gap')continue;
   const hit=path.some((q,i)=>i&&follows(s,path[i-1],q));
   if(slope[s.type]||s.type==='r'){if(hit)lit.add(s);continue}
   if(s.type==='block'){if(hit)bad.add(s);continue}
   if(hit){bad.add(s);continue}
   const key=loops.map(c=>+contains(c,s.p)).join('');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(s);
 }
 for(const group of groups.values())if(group.some(s=>s.type!==group[0].type))group.forEach(s=>bad.add(s));
 const complete=hasPoint(l.starts,path[0])&&hasPoint(l.ends,path.at(-1))&&!faults.length&&!bad.size&&symbols.every(s=>['gap','block','b','w'].includes(s.type)||lit.has(s));
 return {complete,bad,lit,faults,loops,groups};
}
