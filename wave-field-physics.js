// Damped 2D wave equation. One cell is one unit of board space.
const W=160,H=112,pad=18,stride=W+2*pad,size=stride*(H+2*pad);
const cell=(x,y)=>(y+pad)*stride+x+pad;
class Pool {
 constructor(level){
  this.level=level;
  this.t=0;
  this.u=new Float32Array(size);
  this.prev=new Float32Array(size);
  this.drag=new Float32Array(size);
  this.rock=new Uint8Array(size);
  this.faces=[];
  this.samples=level.goals.map(()=>new Float32Array(40));
  this.power=level.goals.map(()=>0);
  for(const [x,y,w,h] of level.walls||[]){
   for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)this.rock[cell(i,j)]=1;
  }
  for(let i=stride;i<size-stride;i++){
   const x=i%stride-pad,y=Math.floor(i/stride)-pad;
   const edge=Math.max(0,-x,-y,x-W+1,y-H+1);
   this.drag[i]=.005+.45*(edge/pad)**2;
   if(this.rock[i])continue;
   for(const d of [-1,1,stride,-stride])if(this.rock[i+d])this.faces.push(i);
  }
 }
 step(sources){
  const {u,prev:v,drag,rock,faces}=this;
  for(let i=stride+1;i<size-stride-1;i++){
   if(rock[i])continue;
   const lap=u[i-1]+u[i+1]+u[i-stride]+u[i+stride]-4*u[i];
   v[i]=u[i]+(1-drag[i])*(u[i]-v[i])+.36*lap;
  }
  // Mirror the water surface at solid faces (zero normal gradient).
  for(const i of faces)v[i]+=.36*u[i];
  const force=Math.sin(this.t*Math.PI/20);
  for(const [x,y] of sources)v[cell(x,y)]+=force;
  this.prev=u;this.u=v;
  this.level.goals.forEach(([x,y],k)=>{
   const samples=this.samples[k];
   samples[this.t%40]=v[cell(x,y)];
   let sum=0,sq=0;
   for(const a of samples){sum+=a;sq+=a*a}
   this.power[k]=Math.sqrt(Math.max(0,2*(sq/40-(sum/40)**2)));
  });
  this.t++;
 }
}
const target=kind=>kind==='quiet'?.075:kind==='strong'?.27:.123;
const satisfied=(kind,power)=>kind==='quiet'?power<=target(kind):power>=target(kind);
