const $=s=>document.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d');
const surface=document.createElement('canvas');
surface.width=W;surface.height=H;
const paint=surface.getContext('2d'),pixels=paint.createImageData(W,H);
const palette=Array.from({length:513},(_,i)=>{
 const a=(i-256)/256,b=Math.max(0,a),crest=b**4;
 return [14+30*b+102*crest,54+29*a+54*b+72*crest,66+24*a+43*b+74*crest];
});
const gold='#ffd166',mint='#86ffcf',paper='#fffbed',ink='#061218';
let pool,level,index,sources,limit,drag,paused,show,won,age,stable,enabled=true,audio;
const completed=new Set(JSON.parse(localStorage.getItem('wave-field-wins')||'[]'));
function chime(freq,duration=.35){
 if(!enabled||!window.AudioContext)return;
 audio??=new AudioContext();
 const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
 osc.frequency.value=freq;
 gain.gain.setValueAtTime(0,t);
 gain.gain.linearRampToValueAtTime(.055,t+.015);
 gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(gain).connect(audio.destination);osc.start();osc.stop(t+duration);
}
function status(){
 const s=won?'In resonance ✓':!sources.length?'Place '+(limit===1?'a source':'two sources'):age<255?'Waves settling…':sources.length+' / '+limit+' sources';
 if($('#status').textContent!==s)$('#status').textContent=s;
 $('#status').classList.toggle('win',won);
 $('#next').classList.toggle('ready',won);
}
function changed(){
 age=stable=0;won=false;status();
}
function tick(){
 pool.step([...(level.fixed||[]),...sources]);
 age++;
 if(age===255)status();
 if(won||!sources.length||drag||age<255)return;
 if(level.goals.every((g,i)=>satisfied(g[2],pool.power[i])))stable++;
 else stable=0;
 if(stable===85){
  won=true;completed.add(index);
  localStorage.setItem('wave-field-wins',JSON.stringify([...completed]));
  $('#numbers').children[index].classList.add('done');
  status();[330,495,660].forEach(f=>chime(f,1.35));
 }
}
function ring(x,y,r,fill,stroke,line=.5,fraction=1){
 ctx.beginPath();ctx.arc(x,y,r,-Math.PI/2,Math.PI*(2*fraction-.5));
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}
}
function draw(){
 const data=pixels.data;
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++){
  const c=palette[Math.round(256+256*Math.tanh(pool.u[cell(x,y)]*5))];
  data[k++]=c[0];data[k++]=c[1];data[k++]=c[2];data[k++]=255;
 }
 paint.putImageData(pixels,0,0);
 ctx.setTransform(8,0,0,8,0,0);
 ctx.drawImage(surface,0,0,W,H);
 ctx.translate(.5,.5);
 if(level.zone){
  ctx.strokeStyle='#ffd684b0';ctx.lineWidth=.38;ctx.setLineDash([1.6,1.4]);
  ctx.strokeRect(...level.zone);ctx.setLineDash([]);
 }
 for(const [x,y,w,h] of level.walls||[]){
  ctx.fillStyle='#eddfc2';ctx.fillRect(x-.5,y-.5,w,h);
 }
 level.goals.forEach(([x,y,kind],i)=>{
  const a=pool.power[i],ok=satisfied(kind,a)&&sources.length&&age>80;
  const color=kind==='strong'?gold:paper;
  ring(x,y,4.7,'#071b24cc',ok?mint:'#668084',.35);
  ring(x,y,4,null,ok?mint:kind==='quiet'?'#ff927f':color,.68,Math.min(1,a/target(kind)));
  ring(x,y,2.45,kind==='quiet'?ink:color,color,.35);
  if(kind==='strong')ring(x,y,1.65,ink);
 });
 for(const [x,y] of level.fixed||[]){
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle='#ffb26b';ctx.fillRect(-2,-2,4,4);ctx.restore();
 }
 for(const [x,y] of sources){
  ring(x,y,3.1,ink,gold,.55);ring(x,y,1.55,gold);
 }
 if(show)for(const [x,y] of level.answer){
  ctx.setLineDash([1,1]);ring(x,y,4.5,null,paper,.55);ctx.setLineDash([]);
  ring(x,y,.65,paper);
 }
}
function load(){
 index=Math.max(0,Math.min(levels.length-1,(parseInt(location.hash.slice(1))||1)-1));
 level=levels[index];pool=new Pool(level);sources=level.initial?.slice()||[];drag=null;limit=level.limit||1;
 paused=show=false;changed();
 $('#pause').textContent='Pause';$('#show').textContent='Show solution';
 $('#chapter').textContent=String(index+1).padStart(2,'0')+'  /  '+chapters[Math.floor(index/3)];
 $('h2').textContent=level.name;
 $('#numbers').replaceChildren(...levels.map((l,i)=>{
  const b=document.createElement('button');b.textContent=i+1;b.title=l.name;
  if(completed.has(i))b.className='done';
  b.setAttribute('aria-current',i===index);b.onclick=()=>location.hash=i+1;return b;
 }));
 $('#back').disabled=!index;$('#next').textContent=index===14?'First ↺':'Next →';
 $('#how').textContent=(level.zone?'Place sources inside the dashed outline. ':'Tap the water to place a source. ')+'Drag to move. Tap a source to remove it.';
 $('#legend').innerHTML=[['w','Keep vibrating'],['strong','Vibrate strongly'],['b','Keep still'],['fixed','Fixed source']]
  .filter(([k],i)=>i===3?level.fixed:level.goals.some(g=>g[2]===[undefined,'strong','quiet'][i]))
  .map(([k,t])=>'<div><i class="'+k+'"></i>'+t+'</div>').join('');
 $('#note').textContent=['Watch the rings around the pearls. Keep them all green together.','Stone reflects waves. Water spreads through openings.','Watch for places where reflected waves meet incoming crests.','Both sources pulse in time. Move one and watch the other side of the pool.','A crest meeting a trough can leave the water still.'][Math.floor(index/3)];
 draw();
}
function point(e){
 const r=canvas.getBoundingClientRect();
 return [Math.round((e.clientX-r.left)/r.width*W-.5),Math.round((e.clientY-r.top)/r.height*H-.5)];
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function legal(p,i){
 const [x,y,w,h]=level.zone||[4,4,W-9,H-9];
 return p[0]>=x&&p[0]<=x+w&&p[1]>=y&&p[1]<=y+h&&
  !sources.some((s,j)=>i!==j&&dist(p,s)<8)&&
  ![...level.goals,...level.fixed||[]].some(s=>dist(p,s)<8);
}
canvas.onpointerdown=e=>{
 if(drag||e.button!==0)return;
 const p=point(e),hit=sources.findIndex(s=>dist(s,p)<6);
 const i=hit>=0?hit:sources.length<limit?sources.length:dist(p,sources[0])<=(sources[1]?dist(p,sources[1]):Infinity)?0:1;
 if(hit<0&&!legal(p,i))return;
 canvas.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,p,i,remove:hit>=0};
 if(hit<0){sources[i]=p;changed();chime(i?440:330);draw()}
};
canvas.onpointermove=e=>{
 const p=point(e);
 if(!drag||drag.id!==e.pointerId)return;
 if(dist(p,drag.p)>1)drag.remove=false;
 if(!drag.remove&&legal(p,drag.i)&&dist(p,sources[drag.i])){
  sources[drag.i]=p;changed();if(paused)draw();
 }
};
canvas.onlostpointercapture=e=>{
 if(drag?.id!==e.pointerId)return;
 if(drag.remove){sources.splice(drag.i,1);changed();chime(220);draw()}
 drag=null;
};
canvas.onpointercancel=()=>drag=null;
$('#clear').onclick=()=>{pool=new Pool(level);sources=[];drag=null;changed();draw()};
$('#pause').onclick=()=>{$('#pause').textContent=(paused=!paused)?'Resume':'Pause'};
$('#show').onclick=()=>{$('#show').textContent=(show=!show)?'Hide solution':'Show solution';draw()};
$('#sound').onclick=()=>{$('#sound').textContent=(enabled=!enabled)?'Sound on':'Sound off';chime(440)};
$('#back').onclick=()=>location.hash=index;
$('#next').onclick=()=>location.hash=(index+1)%levels.length+1;
window.onkeydown=e=>{if(e.key.toLowerCase()==='r'&&!e.metaKey&&!e.ctrlKey)$('#clear').click()};
window.onhashchange=load;
let last=performance.now(),debt=0;
function animate(t){
 if(!paused&&(sources.length||level.fixed||age<350)){
  debt+=Math.min(60,t-last)*.16;
  while(debt>=1){tick();debt--}
  draw();
 }
 last=t;requestAnimationFrame(animate);
}
load();requestAnimationFrame(animate);
