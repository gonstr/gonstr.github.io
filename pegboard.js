// Example routes list corners. Each straight run expands to individual steps.
const levels=[
 ['02 22 20',['..','..']],
 ['02 12 10 20',['..','..'],{lines:[[1,1.5]]}],
 ['01 11 10 20 22 32 31',['...','...'],{lines:[[1.5,0],[2,1.5],[2.5,2]],gaps:[[1.5,1]]}],
 ['01 21',['ww','bb'],{lines:[[.5,1]],gaps:[[1.5,0]]}],
 ['01 11 10 20 21',['wb','bb']],
 ['02 12 11 31',['www','wbb','bbb'],{lines:[[1,1.5]],gaps:[[2,1.5]]}],
 ['02 12 10 20 22 32',['wbw','wbw','bbb'],{starts:[[0,3]],ends:[[3,3]],gaps:[[1.5,2]]}],
 ['02 12 11 21 20 30',['ww.','.bb','bbb'],{lines:[[2, .5],[.5,2]]}],
 ['03 02 22 21 41',['wwww','ww.b','.bbb'],{lines:[[2,1.5],[.5,2]],gaps:[[3,1.5]]}],
 ['01 11 12 22 21 31 32 42 41',['wwww','bwbw','bbbb'],{lines:[[1.5,2],[2.5,1]]}],
 ['03 13 11 21 22 42',['wwww','wb.w','.bbb'],{lines:[[1,2.5],[2.5,2]],gaps:[[3,1.5]]}],
 ['03 13 12 22 21 31 32 42 43 53',['wwwww','wwbww','wbbbw','bbbbb'],{lines:[[2.5,1],[4,2.5]],gaps:[[1.5,3],[3.5,3]]}],
 ['11 21 22 02 00 30 32',['...','...','...'],{lines:[[1.5,1],[1.5,2],[0,1.5],[2.5,0]],gaps:[[1,1.5],[2.5,2]]}],
 ['02 12 11 31 33 13 14 44 42',['wwww','wbbw','bbbw','.www'],{lines:[[2.5,1],[1.5,3],[3.5,4]],gaps:[[2,1.5],[3.5,3]],starts:[[4,0]],ends:[[0,3]]}],
 ['22 21 31 32 42 40 10 13 53',['bwwww','bw..w','bwwww','bbbbb'],{lines:[[2.5,1],[3.5,2],[4, .5],[1.5,0],[1,2.5],[4.5,3]],gaps:[[1.5,1],[2,2.5],[3.5,1],[4.5,2]],starts:[[0,4]],ends:[[0,1]]}]
];
function board([route,rows,{lines=[],gaps=[],starts=[],ends=[]}={}]){
 const cols=rows[0].length,h=rows.length,example=[],symbols=[];
 for(const pair of route.split(' ')){
   const p=pair.split('').map(Number);
   example.push(...(example.length?span(example.at(-1),p):[p]));
 }
 rows.forEach((row,y)=>[...row].forEach((type,x)=>{
   if(type!=='.')symbols.push({type,p:[x+.5,y+.5]});
 }));
 for(const p of lines)symbols.push({type:edgeType(p),p});
 for(const p of gaps)symbols.push({type:'gap',p});
 return {cols,h,example,symbols,pegs:makePegs(cols,h),starts:[example[0],...starts],ends:[example.at(-1),...ends]};
}
const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
ctx.scale(2,2);ctx.lineCap='round';ctx.lineJoin='round';
const gold='#ffd166',mint='#78e8bc',white='#f5f3e8',black='#080d11',deep='#244856';
let audio,sound=true;
function note(midi,duration=.8,delay=0){
 if(!sound || !window.AudioContext)return;
 audio??=new AudioContext();
 if(audio.state==='suspended')audio.resume();
 const t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();
 o.frequency.value=440*2**((midi-69)/12);
 g.gain.setValueAtTime(0,t);
 g.gain.linearRampToValueAtTime(.085,t+.015);
 g.gain.exponentialRampToValueAtTime(.0001,t+duration);
 o.connect(g).connect(audio.destination);o.start(t);o.stop(t+duration);
}
function circle([x,y],r,fill,color,width=2){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
}
function line(points,color,width=2,dash=[]){
 ctx.beginPath();ctx.setLineDash(dash);
 for(const [x,y] of points)ctx.lineTo(x,y);
 ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);
}
function text(p,str,color,size=16){
 ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(str,p[0],p[1]);
}
let index=0,l,unit,path,turns,drag,tip,won,show;
const solved=new Set();
const px=([x,y])=>[320+(x-l.cols/2)*unit,300+(y-l.h/2)*unit];
const coral='#ff7772';
function position(e){
 const b=canvas.getBoundingClientRect();
 return [((e.clientX-b.left)*640/b.width-320)/unit+l.cols/2,
         ((e.clientY-b.top)*600/b.height-300)/unit+l.h/2];
}
function nearest(p){
 return l.pegs.reduce((best,q)=>distance(q,p)<distance(best,p)?q:best);
}
function rewind(){
 if(path.length<=1)return;
 path.pop();turns.pop();note(53,.3);
}
// Passing directly over a peg seats the string. A sideways sweep catches a
// turning peg until the player reverses the bend. Retrace a seated span to undo.
function catchPeg(p,turn=0){
 const a=path.at(-1);
 if(!adjacent(a,p))return;
 if(path.length>1&&equal(p,path.at(-2))){rewind();return}
 if(hasPoint(l.ends,a)||path.some(q=>equal(q,p)))return;
 if(gapStop(l,a,p)<1)return;
 path.push(p);turns.push(turn);
 note(58+[0,4,7,9,12,16,19][(path.length-2)%7],.5);
}
function pull(to){
 const from=tip,steps=Math.ceil(distance(from,to)*40);
 for(let k=1;k<=steps;k++){
   const raw=lerp(from,to,k/steps),old=tip,anchor=path.at(-1);
   const stop=gapStop(l,anchor,raw,true);
   const q=stop<1?lerp(anchor,raw,stop):raw;
   tip=q;
   const p=nearest(q);
   if(distance(q,p)<.16){
     if(!equal(p,anchor))catchPeg(p);
     continue;
   }
   const turn=turns.at(-1);
   if(turn&&cross(path.at(-2),anchor,q)*turn<-.02){rewind();continue}
   if(hasPoint(l.ends,anchor))continue;
   let first=Infinity,pivot;
   for(const peg of l.pegs){
     if(!adjacent(anchor,peg)||hasPoint(path,peg)||hasPoint(l.ends,peg))continue;
     const u=cross(anchor,old,peg),v=cross(anchor,q,peg);
     if(u*v>0||u===v)continue;
     const t=u/(u-v),end=lerp(old,q,t);
     if(t<first&&distance(anchor,peg)+distance(peg,end)<=distance(anchor,end)+1e-6){
       first=t;pivot=peg;
     }
   }
   if(pivot)catchPeg(pivot,Math.sign(cross(anchor,pivot,q))||-Math.sign(cross(anchor,pivot,old)));
 }
}
const kinds={w:'white',b:'black',horizontal:'horizontal',vertical:'vertical',gap:'gaps',
 r:'pass',block:'blocked'};
const tips={
 w:'Place white dots in cells. Separate them from black dots.',
 b:'Place black dots in cells. Separate them from white dots.',
 lines:'Select a grid edge the string must follow, horizontally or vertically.',
 gap:'Choose an edge to cut. The string stops at the gap.',
 start:'Add starts on any peg. Tap a start again to remove it. Keep at least one.',
 end:'Add exits on the rim. Tap an exit again to remove it. Keep at least one.',
 erase:'Tap any mark to remove it, or right-click it with any tool.'
};
const makePegs=(w,h)=>Array.from({length:(w+1)*(h+1)},(_,i)=>[i%(w+1),Math.floor(i/(w+1))]);
const blank=(cols=4,h=4)=>({cols,h,starts:[[0,h]],ends:[[cols,0]],symbols:[],pegs:makePegs(cols,h)});
const inBounds=({cols,h},p)=>Array.isArray(p)&&p.length===2&&p.every((v,i)=>
 typeof v==='number'&&Number.isInteger(2*v)&&v>=0&&v<=(i?h:cols));
const onPeg=([x,y])=>Number.isInteger(x)&&Number.isInteger(y);
const rim=({cols,h},[x,y])=>x===0||y===0||x===cols||y===h;
function allowed(b,type,p){
 if(!inBounds(b,p))return false;
 if(type==='start')return onPeg(p);
 if(type==='end')return onPeg(p)&&rim(b,p);
 if(hasPoint(b.starts,p)||hasPoint(b.ends,p))return false;
 if(['w','b'].includes(type))return cellMark(p);
 if(type==='gap')return edgeMark(p);
 if(type==='horizontal'||type==='vertical')return edgeMark(p)&&edgeType(p)===type;
 return type==='r'||type==='block';
}
function encode(b){
 const data={stringLab:2,cols:b.cols,rows:b.h,starts:b.starts,ends:b.ends};
 for(const [type,name] of Object.entries(kinds)){
   const points=b.symbols.filter(s=>s.type===type).map(s=>s.p);
   if(points.length)data[name]=points;
 }
 if(b.example)data.solution=b.example;
 return JSON.stringify(data);
}
function decode(raw){
 const data=JSON.parse(raw);
 if(![1,2].includes(data?.stringLab)||![data.cols,data.rows].every(n=>Number.isInteger(n)&&n>=1&&n<=10))
   throw Error('Use a Witness Lab level with 1–10 cells per side.');
 const b=blank(data.cols,data.rows),seen=[];
 for(const name of ['start','end']){
   const points=data.stringLab===1?[data[name]]:data[name+'s'];
   if(!Array.isArray(points)||!points.length)throw Error('At least one start and finish are required.');
   for(const p of points){
     if(!allowed(b,name,p)||hasPoint(seen,p))throw Error('Use distinct pegs and keep finishes on the rim.');
     seen.push(p);
   }
   b[name+'s']=points;
 }
 for(const [type,name] of Object.entries(kinds)){
   if(!(name in data))continue;
   if(!Array.isArray(data[name]))throw Error('Invalid '+name+' list.');
   for(const p of data[name]){
     if((type==='r'||type==='block')&&inBounds(b,p)&&cellMark(p)){b.converted=true;continue}
     if(!allowed(b,type,p)||b.symbols.some(s=>equal(p,s.p)))throw Error('Invalid or duplicate '+name+' position.');
     b.symbols.push({type,p});
   }
 }
 // Keep compatible edits from older boards, but never show an obsolete route.
 if(['cross','legacyCross','rise','fall'].some(key=>data[key]?.length))b.converted=true;
 if(data.solution){
   const a=data.solution;
   if(!Array.isArray(a)||!a.length||a.length>b.pegs.length||!a.every(p=>inBounds(b,p)&&onPeg(p))||
      !hasPoint(b.starts,a[0])||!hasPoint(b.ends,a.at(-1)))
     throw Error('The included solution does not solve this board.');
   // Older exports could include long oblique moves. Keep the board, but
   // discard the obsolete answer so the checker searches under today's rules.
   if(a.every((p,i)=>!i||adjacent(a[i-1],p))){
     if(!inspect(b,a).complete)throw Error('The included solution does not solve this board.');
     b.example=a;
   }else b.converted=true;
 }
 return b;
}
const conversionNotice='Older board loaded. Removed unsupported marks or moves. Check the new route with Solvable?';
const storageKey='string-lab.draft.1';
let draft=blank(),mode,tool='w',hover=null,historyStack=[],persistent=true;
try{const raw=localStorage.getItem(storageKey);if(raw)draft=decode(raw)}catch{persistent=false}
function save(){
 try{localStorage.setItem(storageKey,encode(draft));persistent=true}catch{persistent=false}
 $('notice').textContent=persistent?'Draft saved on this device.':'Storage unavailable. Copy your level before leaving.';
}
function change(next){
 historyStack.push(draft);
 if(historyStack.length>100)historyStack.shift();
 draft=next;save();
 if(next.converted)$('notice').textContent=conversionNotice;
 if(mode==='edit')openBoard(draft);
 else location.hash='editor';
}
function resize(){
 const cols=+$('cols').value,h=+$('rows').value,b=blank(cols,h);
 const fit=([x,y])=>[x===draft.cols?cols:Math.min(x,cols),y===draft.h?h:Math.min(y,h)];
 const taken=[];
 for(const name of ['starts','ends']){
   b[name]=draft[name].map(fit).filter(p=>{
     if(hasPoint(taken,p))return false;
     taken.push(p);return true;
   });
 }
 if(!b.ends.length){
   const free=b.pegs.find(p=>rim(b,p)&&!hasPoint(taken,p));
   b.ends.push(free||b.starts.splice(b.starts.findIndex(p=>rim(b,p)),1)[0]);
 }
 b.symbols=draft.symbols.filter(s=>allowed(b,s.type,s.p));
 const count=o=>o.starts.length+o.ends.length+o.symbols.length;
 const lost=count(b)<count(draft);
 change(b);
 if(lost)$('notice').textContent='Some marks no longer fit. Undo restores them.';
}
function target(p,type){
 if(type==='erase'){
   return [...l.starts,...l.ends,...l.symbols.map(s=>s.p)].find(q=>distance(q,p)<.3);
 }
 if(type==='start'||type==='end'){
   const q=p.map(Math.round);return allowed(l,type,q)?q:null;
 }
 if(type==='lines'||type==='gap'){
   const [x,y]=p;
   const candidates=[[Math.floor(x)+.5,Math.round(y)],[Math.round(x),Math.floor(y)+.5]];
   return candidates.filter(q=>inBounds(l,q)&&distance(q,p)<.45).sort((a,b)=>distance(a,p)-distance(b,p))[0];
 }
 const q=p.map(v=>Math.floor(v)+.5);
 return allowed(l,type,q)?q:null;
}
const toolAt=(type,p)=>type==='lines'?edgeType(p):type;
function place(p,type){
 const q=target(p,type);if(!q)return;
 type=toolAt(type,q);
 const old=l.symbols.find(s=>equal(s.p,q));
 const next={...l,converted:false,example:undefined,symbols:l.symbols.filter(s=>s!==old)};
 const name=hasPoint(l.starts,q)?'starts':hasPoint(l.ends,q)?'ends':null;
 if(name){
   if(type!=='erase'&&type+'s'!==name){$('notice').textContent='Choose a different peg.';return}
   if(l[name].length===1){$('notice').textContent='Add another '+(name==='starts'?'start':'finish')+' before removing this one.';return}
   next[name]=l[name].filter(v=>!equal(v,q));
 }else if(type==='start'||type==='end')next[type+'s']=[...l[type+'s'],q];
 else if(type!=='erase'&&old?.type!==type)next.symbols.push({type,p:q});
 hover=null;change(next);
}
function mark(type,p,r,lit=false,error=false){
 const [x,y]=px(p),weight=Math.max(2,r*.27);
 if(type==='w'||type==='b')circle([x,y],r,type==='w'?white:black);
 if(slope[type]||type==='gap'){
   const gap=type==='gap',color=gap?deep:lit?mint:white;
   const [dx,dy]=slope[gap?edgeType(p):type],d=unit*gapLength/2;
   ctx.save();ctx.lineCap='butt';
   line([[x-d*dx,y-d*dy],[x+d*dx,y+d*dy]],color,Math.max(5,r*.57));
   ctx.restore();
 }
 // Original imports may still have unrestricted targets off the grid.
 if(type==='r'){
   const d=r*1.1;
   line([[x,y-d],[x+d,y],[x,y+d],[x-d,y],[x,y-d]],lit?mint:white,weight);
 }
 if(type==='block')line([[x-r,y+r],[x+r,y-r]],coral,weight*1.4);
 if(type==='start')circle([x,y],r*1.28,gold);
 if(type==='end'){
   const dx=p[0]===0?-1:p[0]===l.cols?1:0;
   const dy=p[1]===0?-1:p[1]===l.h?1:0;
   const scale=r*1.9/Math.hypot(dx,dy);
   const outside=[x+dx*scale,y+dy*scale];
   line([[x,y],outside],mint,r*.62);
   circle([x,y],r*.84,deep,mint,weight);
 }
 if(error||type==='erase')circle([x,y],1.55*r,null,coral,weight);
}
// Keep the free pointer for sweep detection, but show only a legal direction.
function previewTip(){
 const a=path.at(-1);
 const axis=Math.abs(tip[0]-a[0])>=Math.abs(tip[1]-a[1])?0:1;
 const b=a.slice();
 b[axis]+=Math.sign(tip[axis]-a[axis]);
 if(!inBounds(l,b))return a;
 return lerp(a,b,Math.min(gapStop(l,a,b),Math.abs(tip[axis]-a[axis])));
}
function draw(){
 const edit=mode==='edit',result=inspect(l,path),closed=hasPoint(l.ends,path.at(-1));
 const ink=won?mint:gold,r=Math.min(15,unit*.16),stroke=Math.min(6,unit*.06);
 ctx.clearRect(0,0,640,600);
 const [x,y]=px([0,0]);
 ctx.strokeStyle='#70939b';ctx.lineWidth=3;ctx.strokeRect(x,y,unit*l.cols,unit*l.h);
 for(let i=1;i<l.cols;i++)line([px([i,0]),px([i,l.h])],'#507481',3);
 for(let i=1;i<l.h;i++)line([px([0,i]),px([l.cols,i])],'#507481',3);
 for(const s of l.symbols)if(s.type==='gap')mark('gap',s.p,r);
 for(const p of l.pegs)circle(px(p),r*.44,'#9ab4ba');
 if(!edit){
   const fields=path.map(px);
   if(drag&&!closed)fields.push(px(previewTip()));
   line(fields,ink,stroke);
 }
 for(const p of l.starts)mark('start',p,r);
 for(const p of l.ends)mark('end',p,r,false,!won&&equal(p,path.at(-1)));
 for(const s of l.symbols){
   if(s.type==='gap')continue;
   const lit=result.lit.has(s),missed=!['w','b','block'].includes(s.type)&&!lit;
   mark(s.type,s.p,r,lit,closed&&missed||result.bad.has(s)&&(closed||s.type==='block'));
 }
 for(const p of result.faults)circle(px(p),r,coral);
 if(edit&&hover){
   ctx.globalAlpha=tool==='gap'?1:.55;mark(toolAt(tool,hover),hover,r);ctx.globalAlpha=1;
 }
 if(!edit&&!closed&&(drag||path.length>1)){
   const grip=px(drag?previewTip():path.at(-1));
   circle(grip,r,ink);circle(grip,r*.35,deep);
 }
 if(show&&l.example){
   line(l.example.map(px),white,2,[5,6]);
   l.example.forEach((p,i)=>{
     const [x,y]=px(p),badge=[x+r,y-r],size=Math.min(12,unit*.2);
     circle(badge,size,white);text(badge,i+1,deep,size*1.14);
   });
 }
}
function refresh(){
 const was=won,edit=mode==='edit';
 won=!drag&&!edit&&inspect(l,path).complete;
 if(won){
   if(mode==='play')solved.add(index);
   else if(!l.example){l.example=path.slice();save();$('notice').textContent='Solution included in your level.'}
   if(!was)[72,76,79,84].forEach((n,i)=>note(n,1,.1*i));
 }
 $('status').textContent=won?'Solved ✓':edit?l.cols+' × '+l.h+' cells':mode==='test'?'Testing':(index+1)+' / '+levels.length;
 $('status').classList.toggle('win',won);
 $('next').classList.toggle('win',won);
 $('next').textContent=index===levels.length-1?'First ↺':'Next →';
 $('prev').disabled=!index;
 $('undo').disabled=edit?!historyStack.length:!!drag||path.length===1;
 $('clear').hidden=edit;
 $('show').hidden=!l.example;
 $('show').textContent=show?'Hide solution':'Show solution';
 $('show').setAttribute('aria-pressed',show);
 [...$('steps').children].forEach((b,i)=>{
   b.setAttribute('aria-current',i===index);b.classList.toggle('done',solved.has(i));
 });
 canvas.style.cursor=edit?'crosshair':drag?'grabbing':'grab';
 draw();
}
function restart(){
 path=[l.starts[0]];turns=[];drag=null;tip=path[0];refresh();
}
let solver=null;
function stopSolver(){
 solver?.terminate();
 solver=null;
 $('solve').textContent='Solvable?';
}
function report(message,state=''){
 $('answer').hidden=false;
 $('result').textContent=message;
 $('result').dataset.state=state;
 $('reveal').hidden=state!=='yes';
 $('reveal').textContent='Show solution';
}
function checkDraft(){
 if(solver){
   stopSolver();
   report('Stopped. Solvability is still unknown.');
   return;
 }
 show=false;hover=null;draw();
 function finish(route){
   stopSolver();
   if(!route){report('No solution with these marks and endpoints.','no');return}
   // Check the worker result using the same validation as a pasted level.
   const verified=decode(encode({...draft,example:route}));
   draft.example=verified.example;
   save();
   report('Solvable ✓  ·  '+route.length+' pegs','yes');
 }
 function failed(){
   stopSolver();
   report('Could not finish the check. Try again.');
 }
 try{
   if(draft.example){finish(draft.example);return}
   const worker=new Worker('string-solver.js');
   solver=worker;
   $('solve').textContent='Stop search';
   report('Checking possible routes…');
   worker.onerror=()=>{if(solver===worker)failed()};
   worker.onmessage=({data})=>{
     if(solver!==worker)return;
     if(data.nodes){report('Searching… '+data.nodes.toLocaleString()+' paths checked.');return}
     try{finish(data.route)}catch{failed()}
   };
   worker.postMessage(draft);
 }catch{failed()}
}
$('solve').onclick=checkDraft;
$('reveal').onclick=()=>{
 show=!show;
 $('reveal').textContent=show?'Hide solution':'Show solution';
 draw();
 if(show)canvas.scrollIntoView({block:'nearest'});
};
function openBoard(b){
 stopSolver();
 $('answer').hidden=true;
 l=b;show=false;hover=null;
 unit=Math.min(560/l.cols,520/l.h,185);
 $('cols').value=l.cols;$('rows').value=l.h;
 restart();
}
function load(){
 if(mode)window.scrollTo(0,0);
 const n=Number(location.hash.slice(1))-1;
 mode=levels[n]?'play':location.hash==='#test'?'test':'edit';
 if(mode==='play')index=n;
 $('playTab').href='#'+(index+1);
 $('playTab').setAttribute('aria-current',mode==='play');
 $('editTab').setAttribute('aria-current',mode!=='play');
 $('editor').hidden=mode!=='edit';$('play').hidden=mode==='edit';
 $('back').hidden=mode!=='test';$('library').hidden=mode!=='play';
 $('share').hidden=mode==='play';
 $('notice').textContent=persistent?'One draft saved locally. Copy it before starting another.':'Storage unavailable. Copy your level before leaving.';
 document.querySelector('details').open=false;
 openBoard(mode==='play'?board(levels[index]):draft);
 if(mode==='edit'&&draft.converted)$('notice').textContent=conversionNotice;
 const types=new Set(l.symbols.map(s=>s.type));
 $('hint').textContent='Drag from any gold start to any mint exit. Move one peg at a time, horizontally or vertically. Retrace to undo. Use each peg once. '+
 'Follow each thick white line in either direction. Leave gaps untouched. '+
 (types.has('r')?'Pass through each gold diamond. ':'')+
 (types.has('w')||types.has('b')?'Separate black and white with the string and rim. Keep both clear of the string. ':'')+
 (types.has('block')?'Avoid the coral slashes on imported boards.':'');
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(mode==='edit'){
   if(e.isPrimary)place(position(e),e.button===2?'erase':tool);
   return;
 }
 if(drag||won||e.button!==0)return;
 const p=position(e);
 if(path.length===1){
   const start=l.starts.find(q=>distance(p,q)<Math.max(.29,24*640/canvas.clientWidth/unit));
   if(start)path=[start];
 }
 if(distance(p,path.at(-1))>Math.max(.29,24*640/canvas.clientWidth/unit))return;
 canvas.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,path:path.slice(),turns:turns.slice()};tip=path.at(-1);
 note(50,.35);refresh();
};
canvas.onpointerleave=()=>{if(mode==='edit'){hover=null;draw()}};
canvas.onpointermove=e=>{
 if(mode==='edit'){
   if(e.pointerType!=='touch'){hover=target(position(e),tool);draw()}
   return;
 }
 if(drag?.id!==e.pointerId)return;
 for(const sample of e.getCoalescedEvents?.()||[])pull(position(sample));
 pull(position(e));draw();
};
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 const p=position(e);pull(p);
 if(distance(nearest(tip),tip)<.25)catchPeg(nearest(tip));
 drag=null;refresh();
};
canvas.onpointercancel=e=>{
 if(drag?.id!==e.pointerId)return;
 path=drag.path;turns=drag.turns;drag=null;refresh();
};
levels.forEach((_,i)=>{
 const b=document.createElement('button');b.textContent=i+1;
 b.onclick=()=>location.hash=i+1;$('steps').append(b);
});
for(const id of ['cols','rows']){
 for(let i=1;i<=10;i++)$(id).add(new Option(i,i));
 $(id).onchange=resize;
}
function selectTool(type){
 tool=type;hover=null;$('tip').textContent=tips[type];
 for(const b of $('tools').children)b.setAttribute('aria-pressed',b.dataset.tool===type);
}
for(const b of $('tools').children)b.onclick=()=>selectTool(b.dataset.tool);
$('reset').onclick=()=>change(blank(l.cols,l.h));
$('duplicate').onclick=()=>change(decode(encode(l)));
$('test').onclick=()=>location.hash='test';
$('back').onclick=()=>location.hash='editor';
$('show').onclick=()=>{show=!show;refresh()};
$('clear').onclick=restart;
$('audio').onclick=()=>{sound=!sound;$('audio').textContent=sound?'Sound on':'Sound off';if(sound)note(72)};
$('undo').onclick=()=>{
 if(mode==='edit'){
   if(historyStack.length){draft=historyStack.pop();save();openBoard(draft)}
 }else{rewind();refresh()}
};
$('prev').onclick=()=>location.hash=index;
$('next').onclick=()=>location.hash=(index+1)%levels.length+1;
function transfer(copy){
 $('dialogTitle').textContent=copy?'Export level':'Import level';
 $('instructions').textContent=copy?'Copy this text and paste it into chat.':'Paste a Witness Lab level. You can undo the import.';
 $('json').readOnly=copy;
 $('json').value=copy?encode(draft):'';
 $('message').textContent='';
 $('confirm').textContent=copy?'Copy again':'Load into editor';
 $('dialog').showModal();$('json').focus();$('json').select();
}
$('import').onclick=()=>transfer(false);
$('export').onclick=async()=>{
 const data=encode(draft);
 try{
   await navigator.clipboard.writeText(data);
   $('notice').textContent='Level copied. Paste it into chat.';
 }catch{transfer(true)}
};
$('confirm').onclick=async()=>{
 if($('json').readOnly){
   try{await navigator.clipboard.writeText($('json').value);$('dialog').close();$('notice').textContent='Level copied.'}
   catch{$('json').select();$('message').textContent='Use your device’s Copy command.'}
 }else{
   try{change(decode($('json').value));$('dialog').close()}
   catch(e){$('message').textContent=e instanceof SyntaxError?'Invalid JSON. Paste the complete level.':e.message}
 }
};
window.onkeydown=e=>{
 if($('dialog').open||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key.toLowerCase()==='r'&&mode!=='edit')restart();
 if(e.key.toLowerCase()==='z'&&!drag)$('undo').click();
};
window.onhashchange=load;
selectTool(tool);load();
