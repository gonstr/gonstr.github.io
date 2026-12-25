import {sequence,seams,divide,conflicts} from './puzzles.mjs';
export {sequence};
const mint='#78e8bc';
const smooth=x=>x*x*(3-2*x);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Board {
 constructor(level,paint,sleeping=false){
  this.b=level;
  this.paint=paint;
  this.u=544/Math.max(level.cols,level.rows);
  this.grid=seams(level,level.cells);
  // Exposed edges include the sides of every notch.
  this.outline=new Path2D();
  const edge=(x,y,a,b)=>{
   this.outline.moveTo(x,y);
   this.outline.lineTo(a,b);
  };
  const {cols,cells}=level;
  for(const id of level.cells){
   const x=id%cols,y=Math.floor(id/cols);
   if(!cells.has(id-cols))edge(x,y,x+1,y);
   if(!cells.has(id+cols))edge(x,y+1,x+1,y+1);
   if(x===0||!cells.has(id-1))edge(x,y,x,y+1);
   if(x===cols-1||!cells.has(id+1))edge(x+1,y,x+1,y+1);
  }
  this.reset(sleeping);
 }
 reset(sleeping=false){
  this.pieces=[this.b.cells];
  this.options=this.grid.map(cut=>({cut,piece:this.b.cells}));
  this.cuts=[];
  this.hover=this.failure=this.animation=null;
  this.won=false;
  this.draw(performance.now(),sleeping);
 }
 point(uv){
  const {b,u}=this;
  const p=[b.cols/2+(uv.x-.5)*768/u,b.rows/2+((.5-uv.y)*768+13)/u];
  const d=p.map(v=>Math.abs(v-Math.round(v)));
  const ax=d[0]<d[1]?0:1;
  if(d[ax]>.27||Math.abs(d[0]-d[1])<.025)return;
  const move=this.options.find(({cut:[a,b]})=>
   a[ax]===b[ax]&&a[ax]===Math.round(p[ax])&&
   p[1-ax]>a[1-ax]&&p[1-ax]<b[1-ax]);
  if(move){
   p[ax]=Math.round(p[ax]);
   return {...move,origin:p};
  }
 }
 input(uv,press,now){
  if(this.won||this.failure)return;
  const move=uv&&this.point(uv);
  if(!press||!move){
   if(this.hover!==move?.cut){
    this.hover=move?.cut;this.draw();
   }
   return;
  }
  this.hover=null;
  const children=divide(this.b,move.piece,move.cut);
  this.pieces=this.pieces.filter(p=>p!==move.piece).concat(children);
  this.options=this.pieces.flatMap(piece=>seams(this.b,piece).map(cut=>({cut,piece})));
  this.cuts.push(move.cut);
  const faults=this.pieces.flatMap(piece=>conflicts(this.b,piece));
  this.won=!faults.length;
  if(!this.won&&this.cuts.length===this.b.limit){
   this.failure={dots:new Set(faults),start:now};
  }
  this.animation={...move,start:now};
  this.draw(now);
  return true;
 }
 update(now){
  if(this.failure&&now-this.failure.start>=1150)this.reset();
  else if(this.animation||this.failure)this.draw(now);
 }
 draw(now=performance.now(),sleeping=false){
  const {b,u,animation:a,won,cuts}=this;
  const elapsed=a?Math.max(0,now-a.start):2000;
  const progress=reduced?1:1-(1-Math.min(1,elapsed/230))**3;
  const finish=won?(reduced?1:smooth(Math.max(0,Math.min(1,(elapsed-230)/400)))):0;
  const flash=won&&!reduced?Math.max(0,Math.min(1,elapsed/130,(1760-elapsed)/130)):0;
  const fail=this.failure&&now-this.failure.start;
  const red=this.failure&&(reduced||fail<230||fail>430&&fail<610||fail>830);
  this.paint(c=>{
   c.translate(384-b.cols*u/2,371-b.rows*u/2);c.scale(u,u);
   const gridWidth=6;
   c.lineCap='round';
   const line=([p,q],color,width)=>{
    c.beginPath();c.moveTo(...p);c.lineTo(...q);
    c.strokeStyle=color;c.lineWidth=width/u;c.stroke();
   };
   if(sleeping){
    c.strokeStyle='#59d6ff';
    c.lineWidth=gridWidth/u;
    c.stroke(this.outline);
    return;
   }
   if(finish===1){
    // Stroke the full solved shape once so collinear cuts and edges meet flush.
    const shape=new Path2D(this.outline);
    for(const [from,to] of cuts){
     shape.moveTo(...from);
     shape.lineTo(...to);
    }
    c.strokeStyle=mint;
    c.lineWidth=gridWidth/u;
    c.stroke(shape);
   }else{
    c.globalAlpha=1-finish;
    for(const seam of this.grid)line(seam,'#59d6ff',gridWidth);
    c.globalAlpha=1;
    c.strokeStyle=finish?`color-mix(in srgb, #59d6ff, ${mint} ${finish*100}%)`:'#59d6ff';
    c.lineWidth=gridWidth/u;
    c.stroke(this.outline);
    c.lineCap='butt';
    if(this.hover){
     // Seams run to frame centerlines. Stop the preview at their inner edges.
     const [from,to]=this.hover.map(point=>point.slice());
     const axis=from[0]===to[0]?1:0;
     const inset=gridWidth/(2*u);
     from[axis]+=inset;
     to[axis]-=inset;
     line([from,to],'#ffffff',8);
    }
    const width=10-4*finish;
    for(const cut of cuts){
     if(a?.cut===cut&&progress<1){
      line(cut,'#328dbd',6);
      line(cut.map(p=>p.map((v,i)=>a.origin[i]+(v-a.origin[i])*progress)),mint,width);
     }else line(cut,mint,width);
    }
   }
   c.save();
   for(const dot of b.dots){
    const base=dot[2]?'#ff9c36':'#f5ffff';
    c.fillStyle=red&&this.failure.dots.has(dot)?'#ff325b':flash?'color-mix(in srgb,'+base+','+mint+' '+flash*100+'%)':base;
    c.shadowColor=c.fillStyle;
    c.beginPath();c.arc(dot[0]+.5,dot[1]+.5,26/u,0,Math.PI*2);c.fill();
   }
   c.restore();
   c.lineCap='round';
   if(!won)for(let i=0;i<b.limit;i++){
    const x=b.cols/2+(i-(b.limit-1)/2)*54/u,y=b.rows+56/u;
    line([[x-15/u,y],[x+15/u,y]],i<b.limit-cuts.length?mint:'#284560',8);
   }
  },finish);
  if(elapsed>=(won?1760:230))this.animation=null;
 }
}
