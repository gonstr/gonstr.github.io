importScripts('wave-rules.js');
function analyze(board){
 const r=rules(board),spots=new Map(),r2=board.radius**2;
 // Pick the most forgiving representative of each distinct pulse, with
 // a little clearance at the border so the hint remains clickable.
 for(let y=0;y<=height;y++)for(let x=0;x<=width;x++){
   let mask=0,margin=Infinity;
   for(let i=0;i<board.pearls.length;i++){
     const [,u,v]=board.pearls[i],d=(x-u)**2+(y-v)**2-r2;
     if(d<=0)mask|=1<<i;
     margin=Math.min(margin,Math.abs(d));
   }
   if(!mask||mask&r.quiet)continue;
   const score=Math.min(margin,2*board.radius*Math.min(x+1,y+1,width-x+1,height-y+1));
   if(!spots.has(mask)||score>spots.get(mask).score)spots.set(mask,{mask,score,p:[x,y]});
 }
 const choices=[...spots.values()].sort((a,b)=>b.score-a.score);
 const result={patterns:choices.length,count:0};
 // Count unordered multisets at the first depth with a solution. Repeating
 // a hit pattern can be essential when a pearl must hear two waves.
 for(let depth=1;depth<=board.drops;depth++){
   const chosen=[];
   function search(start,any){
     if(chosen.length===depth){
       const [a,b,c]=chosen;
       if(failures(r,a?.mask,b?.mask,c?.mask))return;
       if(!result.count)result.solution=chosen.map(s=>s.p);
       result.count++;
       return;
     }
     for(let i=start;i<choices.length;i++){
       const spot=choices[i],union=any|spot.mask;
       if(chosen.length===depth-1&&((r.gold|r.double)&~union))continue;
       chosen.push(spot);search(i,union);chosen.pop();
     }
   }
   search(0,0);
   if(result.count)break;
 }
 return result;
}
self.onmessage=e=>self.postMessage(analyze(e.data));
