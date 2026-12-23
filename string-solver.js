// Exhaustive backtracking in a dedicated worker. Only a completed search
// with no route is evidence that the board is impossible.
importScripts('string-rules.js');

function solve(board,progress=()=>{}){
 const {pegs,symbols,starts,ends}=board;
 const finish=new Set([...pegs.keys()].filter(i=>hasPoint(ends,pegs[i])));
 const forbidden=new Set(symbols.filter(s=>['w','b','block'].includes(s.type)).map(s=>String(s.p)));
 const edges=[],adj=pegs.map(()=>[]);
 // Every legal connection has just one half-grid point, its midpoint.
 for(let i=0;i<pegs.length;i++)for(let j=i+1;j<pegs.length;j++){
   const a=pegs[i],b=pegs[j];
   if(!adjacent(a,b))continue;
   const mid=lerp(a,b,.5);
   if(gapStop(board,a,b)<1||[a,mid,b].some(p=>forbidden.has(String(p))))continue;
   const e={i,j,a,b,goals:[]};
   edges.push(e);adj[i].push(e);adj[j].push(e);
 }
 const goals=[];
 function requireEdge(point,count,accept){
   const g={point,left:count,options:edges.filter(accept)};
   for(const e of g.options)e.goals.push(g);
   goals.push(g);
 }
 for(const {type,p} of symbols){
   if(type==='r'||slope[type])requireEdge(p,1,e=>follows({type,p},e.a,e.b));
 }
 // Any separation must cut the straight segment between opposite dots.
 // Nearby pairs guide the search. The full region test still runs at the end.
 const blacks=symbols.filter(s=>s.type==='b');
 for(const {type,p} of symbols){
   if(type!=='w'||!blacks.length)continue;
   const nearest=Math.min(...blacks.map(s=>distance(p,s.p)));
   for(const {p:q} of blacks){
     if(distance(p,q)>nearest)continue;
     const between=r=>cross(p,q,r)===0&&(r[0]-p[0])*(r[0]-q[0])<=0&&(r[1]-p[1])*(r[1]-q[1])<=0;
     requireEdge(lerp(p,q,.5),1,e=>between(e.a)||between(e.b)||intersect(p,q,e.a,e.b));
   }
 }
 const used=new Set(),route=[];
 let nodes=0,last=performance.now();
 function visit(at){
   nodes++;
   if((nodes&255)===0&&performance.now()-last>350){
     last=performance.now();progress(nodes);
   }
   if(finish.has(at))return inspect(board,route).complete?route.slice():null;
   // Flood the graph of remaining moves. Reaching the finish ends a route,
   // so it cannot be used as a bridge to another goal.
   const reachable=new Set([at]),available=new Set();
   for(const i of reachable){
     if(finish.has(i))continue;
     for(const e of adj[i]){
       const j=e.i===i?e.j:e.i;
       if(available.has(e)||used.has(j))continue;
       available.add(e);
       reachable.add(j);
     }
   }
   if(![...finish].some(id=>reachable.has(id)))return null;
   const pending=goals.filter(g=>g.left>0);
   // No future move can free a used peg.
   for(const g of pending){
     let need=g.left;
     for(const e of g.options)if(available.has(e)&& --need===0)break;
     if(need>0)return null;
   }
   const moves=[];
   for(const e of adj[at]){
     if(!available.has(e))continue;
     const to=e.i===at?e.j:e.i;
     const gain=e.goals.filter(g=>g.left>0).length;
     if(finish.has(to)&&gain<pending.length)continue;
     let remaining=Math.min(...ends.map(p=>distance(pegs[to],p)));
     if(pending.length){
       remaining=Infinity;
       for(const g of pending)remaining=Math.min(remaining,distance(pegs[to],g.point));
     }
     const score=finish.has(to)?-Infinity:1.35*remaining-4*gain;
     moves.push({to,e,score});
   }
   moves.sort((a,b)=>a.score-b.score);
   used.add(at);
   for(const {to,e} of moves){
     route.push(pegs[to]);
     for(const g of e.goals)g.left--;
     const answer=visit(to);
     if(answer)return answer;
     for(const g of e.goals)g.left++;
     route.pop();
   }
   used.delete(at);
   return null;
 }
 for(const start of starts){
   route.push(start);
   const result=visit(pegs.findIndex(p=>equal(p,start)));
   if(result)return result;
   route.pop();
 }
 return null;
}

self.onmessage=({data})=>{
 const route=solve(data,nodes=>self.postMessage({nodes}));
 self.postMessage({route});
};
