const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
ctx.scale(2,2);ctx.lineCap='round';
const paper='#f5f3e8',black='#080d11',gold='#ffd166',mint='#78e8bc',coral='#ff9187',lavender='#d6c1ff';
const colors=['#67eed7','#ffcf7d','#c8adff'];
const kinds=['white','black','gold','quiet','double'];
const storageKey='wave-regions.draft.1';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const blank=()=>({waveRegions:1,radius:145,drops:2,pearls:[]});
function parseLevel(raw){
 const b=JSON.parse(raw);
 if(b?.waveRegions!==1||![1,2,3].includes(b.drops)||!Number.isInteger(b.radius)||b.radius%5||
    b.radius<40||b.radius>300||!Array.isArray(b.pearls)||b.pearls.length>20)throw Error('Expected a Wave Regions level with up to 20 pearls.');
 for(const [i,pearl] of b.pearls.entries()){
   if(!Array.isArray(pearl)||pearl.length!==3)throw Error('Invalid pearl.');
   const [kind,x,y]=pearl;
   if(!kinds.includes(kind)||!Number.isInteger(x)||!Number.isInteger(y)||x<20||x>width-20||y<20||y>height-20||
      b.pearls.slice(0,i).some(([,u,v])=>distance([x,y],[u,v])<40))throw Error('Invalid or overlapping pearls.');
 }
 if(b.solution){
   const r=rules(b);
   if(!Array.isArray(b.solution)||!b.solution.length||b.solution.length>b.drops||
     !b.solution.every(p=>Array.isArray(p)&&p.length===2&&p.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=(i?height:width)))||
     failures(r,...b.solution.map(p=>hitMask(b,p))))throw Error('The included solution does not solve this puzzle.');
 }
 return b;
}
let draft=blank(),board,index=0,mode,tool='white',aim,drag,worker,animation,frameId,won,show,solution;
let drops=[],historyStack=[],sound=true,audio;
const solved=new Set();
try{const raw=localStorage.getItem(storageKey);if(raw)draft=parseLevel(raw)}catch{}
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(draft));$('notice').textContent='Draft saved on this device.'}
 catch{$('notice').textContent='Storage unavailable. Copy your level before leaving.'}
}
function note(midi,duration=.8){
 if(!sound||!window.AudioContext)return;
 audio??=new AudioContext();
 if(audio.state==='suspended')audio.resume();
 const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();
 o.frequency.value=440*2**((midi-69)/12);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.075,t+.015);
 g.gain.exponentialRampToValueAtTime(.0001,t+duration);
 o.connect(g).connect(audio.destination);o.start();o.stop(t+duration);
}
function circle([x,y],radius,fill,stroke,weight=2){
 ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke()}
}
function text([x,y],str,color,size=16){
 ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(str,x,y);
}
function pearl(p,kind,hits){
 if(kind==='white'||kind==='black')circle(p,14,kind==='white'?paper:black,'#b4e5df66',1.5);
 if(kind==='gold')circle(p,13,hits?gold:'#14343e',gold,3.5);
 if(kind==='quiet'){
   circle(p,15,'#14343e');text(p,'×',coral,28);
 }
 if(kind==='double'){
   circle(p,16,hits===2?lavender:'#14343e',lavender);
   for(const side of [-1,1]){
     const filled=hits>=(side===1?2:1);
     ctx.fillStyle=hits===2?'#14343e':filled?lavender:'#887cab';
     ctx.fillRect(p[0]+side*4-1.7,p[1]-7,3.4,14);
   }
 }
}
function currentMasks(){return drops.map(p=>hitMask(board,p))}
function draw(now=performance.now()){
 ctx.clearRect(0,0,width,height);
 const editing=mode==='editor',radius=board.radius,masks=currentMasks();
 if(editing){
   for(let y=20;y<height;y+=20)for(let x=20;x<width;x+=20)circle([x,y],1.1,'#b9ded432');
 }
 drops.forEach((p,i)=>{
   const color=colors[i];
   const live=animation&&i===drops.length-1;
   const r=live?Math.min(radius,Math.max(0,(now-animation.time)*.38)):radius;
   if(live){
     masks[i]=hitMask({...board,radius:r},p);
     if(r>12)circle(p,r-12,null,color+'85',1.8);
     if(r>26)circle(p,r-26,null,color+'47',1.4);
   }
   circle(p,r,color+'24',color,live?3.8:2.5);
   circle(p,4,color);
 });
 const preview=aim&&!editing&&!animation&&!won&&drops.length<board.drops;
 if(preview){
   ctx.setLineDash([4,9]);circle(aim,radius,'#ffffff09','#ffffffa8',2);ctx.setLineDash([]);circle(aim,5,paper);
 }
 const bad=failures(rules(board),...masks);
 const selected=preview?hitMask(board,aim):0;
 board.pearls.forEach(([kind,x,y],i)=>{
   let p=[x,y];
   if(editing&&drag?.moving===i)p=drag.to;
   const hits=masks.reduce((n,m)=>n+((m>>i)&1),0);
   if(selected>>i&1)circle(p,20,null,paper,1.8);
   if(won)circle(p,20,null,mint);
   else if(!editing&&!animation&&drops.length&&bad>>i&1)circle(p,19,null,coral,2.5);
   pearl(p,kind,hits);
 });
 if(editing&&aim&&!drag&&tool!=='erase'&&nearby(aim)<0){
   ctx.globalAlpha=.55;pearl(snap(aim),tool,0);ctx.globalAlpha=1;
 }
 if(show&&solution){
   solution.forEach((p,i)=>{
     ctx.setLineDash([3,7]);circle(p,radius,null,colors[i]+'a8',1.6);ctx.setLineDash([]);
     const badge=[clamp(p[0],17,width-17),clamp(p[1],17,height-17)];
     const same=q=>q[0]===p[0]&&q[1]===p[1];
     if(solution.findIndex(same)!==i)return;
     const count=solution.filter(same).length;
     circle(p,5,paper);circle(badge,15,colors[i],black);text(badge,count>1?'×'+count:i+1,black);
   });
 }
}
function finishWave(){
 animation=null;
 const bad=failures(rules(board),...currentMasks());
 won=!bad;
 if(won){
   if(mode==='play')solved.add(index);
   if(!board.solution){board.solution=drops.slice();if(mode==='test')save()}
   solution??=board.solution;
   note(72,1.2);note(79,1.3);note(83,1);
 }
 update();
}
function frame(now){
 if(!animation)return;
 while(animation.events.length&&animation.events[0].delay<=now-animation.time)note(animation.events.shift().pitch,.7);
 if((now-animation.time)*.38>=board.radius){finishWave();return}
 draw(now);frameId=requestAnimationFrame(frame);
}
function drop(p){
 if(animation||won||drops.length>=board.drops)return;
 const events=board.pearls.map(([,x,y],i)=>({delay:distance(p,[x,y])/.38,pitch:[65,69,72,76,79][i%5]}))
   .filter(e=>e.delay<=board.radius/.38).sort((a,b)=>a.delay-b.delay);
 aim=null;drops.push(p);animation={events,time:performance.now()};
 note(55,.9);note(67,.4);update();frameId=requestAnimationFrame(frame);
}
function update(){
 const edit=mode==='editor',left=board.drops-drops.length;
 const r=rules(board),meaningful=!!failures(r);
 $('status').textContent=edit?board.pearls.length+' / 20 pearls':won?'In tune ✓':
    !left&&!animation?'Try again':left+' drop'+(left===1?'':'s')+' left';
 $('markers').replaceChildren();
 if(!edit)colors.slice(0,board.drops).forEach((c,i)=>{
   const dot=document.createElement('i');dot.style.border='2px solid '+c;
   if(i<drops.length)dot.style.background=c;
   $('markers').append(dot);
 });
 $('status').classList.toggle('win',!!won);
 $('next').classList.toggle('win',!!won);
 $('undo').disabled=edit?!historyStack.length:!drops.length;
 $('clear').hidden=edit;
 $('test').disabled=!meaningful;
 $('solve').disabled=!meaningful;
 $('show').hidden=edit?!solution:!solution&&!worker;
 $('show').disabled=!solution;
 $('show').textContent=show?'Hide solution':solution?'Show solution':'Checking…';
 $('show').setAttribute('aria-pressed',!!show);
 $('prev').disabled=!index;
 $('next').textContent=index===levels.length-1?'First ↺':'Next →';
 [...$('steps').children].forEach((b,i)=>{
   b.setAttribute('aria-current',i===index);b.classList.toggle('done',solved.has(i));
 });
 if(edit){
   $('tip').textContent=!meaningful?'Add both colors, a gold ring or a double mark to give the board a goal.':
   'Click to place. Drag to move. Right-click to erase. Hold Shift for free placement.';
 }
 draw();
}
function analyze(){
 worker?.terminate();
 const task=new Worker('wave-solver.js');worker=task;
 $('solve').textContent='Checking…';
 task.onmessage=({data})=>{
   if(worker!==task)return;
   task.terminate();worker=null;$('solve').textContent='Solvable?';
   solution=data.solution;
   if(mode==='editor'){
     const n=solution?.length;
     $('result').textContent=data.count?data.count.toLocaleString()+' distinct solution'+(data.count===1?'':'s')+' in '+n+' drop'+(n===1?'':'s')+'. '+data.patterns+' usable hit patterns.':
       'No solution within the drop limit.';
     if(solution){board.solution=solution;save()}
   }else if(!solution)$('result').textContent='No solution within the drop limit.';
   update();
 };
 task.onerror=()=>{
   if(worker!==task)return;
   worker=null;task.terminate();$('solve').textContent='Solvable?';
   $('result').textContent='Could not check this board.';update();
 };
 task.postMessage(board);
 update();
}
function openBoard(b){
 worker?.terminate();worker=null;
 cancelAnimationFrame(frameId);animation=null;drag=null;aim=null;
 board=b;solution=b.solution;show=false;won=false;drops=[];
 $('solve').textContent='Solvable?';$('result').textContent='';
 $('drops').value=b.drops;$('radius').value=b.radius;$('value').textContent=b.radius;
 const kindsHere=new Set(b.pearls.map(p=>p[0]));
 $('legend').replaceChildren();
 for(const [type,icon,msg] of [
   ['both','','Keep black and white in different regions. At least one wave must reach one pearl and miss the other.'],
   ['gold','','Reach gold at least once.'],['quiet','×','Leave coral untouched.'],['double','Ⅱ','Reach lavender exactly twice.']
 ]){
   if(type==='both'?!(kindsHere.has('white')&&kindsHere.has('black')):!kindsHere.has(type))continue;
   const p=document.createElement('p'),i=document.createElement('i');i.className=type;i.textContent=icon;
   p.append(i,msg);$('legend').append(p);
 }
 $('instructions').textContent=mode==='editor'?'The checker counts solutions using the fewest drops. It groups waves by which pearls they reach, in any order.':
 'Aim anywhere and release to send a wave. The rings stay. Coral outlines show what still needs work.';
 update();
 if(mode!=='editor'&&!solution&&failures(rules(b)))analyze();
}
function load(){
 const n=Number(location.hash.slice(1))-1;
 mode=location.hash==='#editor'?'editor':location.hash==='#test'&&failures(rules(draft))?'test':'play';
 if(mode==='play')index=levels[n]?n:0;
 $('playTab').href='#'+(index+1);
 $('playTab').setAttribute('aria-current',mode==='play');
 $('editTab').setAttribute('aria-current',mode!=='play');
 $('editor').hidden=mode!=='editor';$('play').hidden=mode==='editor';
 $('back').hidden=mode!=='test';$('library').hidden=mode!=='play';
 $('share').hidden=mode==='play';$('notice').textContent='';
 $('title').textContent=['Separation','Reach & silence','Overlap'][Math.floor(index/5)];
 $('ordinal').textContent=(index+1)+' / '+levels.length;
 openBoard(mode==='play'?levels[index]:draft);
 window.scrollTo(0,0);
}
function change(b){
 historyStack.push(draft);if(historyStack.length>100)historyStack.shift();
 draft=b;save();
 if(mode==='editor')openBoard(b);else location.hash='editor';
}
function edit(changes){change({...draft,...changes,solution:undefined})}
function pos(e){
 const box=canvas.getBoundingClientRect();
 return [clamp(Math.round((e.clientX-box.left)*width/box.width),0,width),
         clamp(Math.round((e.clientY-box.top)*height/box.height),0,height)];
}
function snap(p,free=false){
 return p.map((v,i)=>clamp(free?v:Math.round(v/20)*20,20,(i?height:width)-20));
}
function nearby(p){
 let best=-1,d=23;
 board.pearls.forEach(([,x,y],i)=>{const gap=distance(p,[x,y]);if(gap<d){best=i;d=gap}});
 return best;
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(drag||!e.isPrimary)return;
 const p=pos(e);
 if(mode==='editor'){
   const i=nearby(p);
   if(e.button===2||tool==='erase'){
     if(i>=0)edit({pearls:board.pearls.filter((_,j)=>j!==i)});
     return;
   }
   drag={id:e.pointerId,moving:i,to:snap(p,e.shiftKey),from:p};
 }else{
   if(animation||won||drops.length>=board.drops)return;
   drag={id:e.pointerId};aim=p;
 }
 canvas.setPointerCapture(e.pointerId);draw();
};
canvas.onpointermove=e=>{
 if(animation||drag&&drag.id!==e.pointerId)return;
 const p=pos(e);
 aim=mode==='editor'?snap(p,e.shiftKey):p;
 if(drag&&mode==='editor')drag.to=aim;
 canvas.style.cursor=mode==='editor'&&nearby(p)>=0?'grab':'crosshair';
 draw();
};
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 const {moving,from}=drag,p=pos(e);drag=null;aim=null;
 if(mode!=='editor'){drop(p);return}
 const pearls=board.pearls.slice(),moved=distance(from,p)>5;
 const point=moving>=0&&!moved?pearls[moving].slice(1):snap(p,e.shiftKey);
 if(pearls.some(([,x,y],i)=>i!==moving&&distance(point,[x,y])<40)){
   $('notice').textContent='Leave some space between pearls.';draw();return;
 }
 if(moving<0&&pearls.length===20){$('notice').textContent='The maximum is 20 pearls.';draw();return}
 const kind=moving>=0&&moved?pearls[moving][0]:tool;
 pearls[moving<0?pearls.length:moving]=[kind,...point];edit({pearls});
};
canvas.onpointerleave=()=>{if(!drag&&!animation){aim=null;draw()}};
canvas.onpointercancel=()=>{aim=null;drag=null;draw()};
function resetPlay(){
 cancelAnimationFrame(frameId);animation=null;drag=null;won=false;aim=null;update();
}
$('undo').onclick=()=>{
 if(mode==='editor'){
   if(!historyStack.length)return;
   draft=historyStack.pop();save();openBoard(draft);
 }else{drops.pop();resetPlay()}
};
$('clear').onclick=()=>{drops=[];resetPlay()};
$('audio').onclick=()=>{sound=!sound;$('audio').textContent=sound?'Sound on':'Sound off';if(sound)note(70)};
$('reset').onclick=()=>edit({pearls:[]});
$('radius').oninput=()=>{
 const r=+$('radius').value;$('value').textContent=r;draw();
 ctx.setLineDash([5,8]);circle([width/2,height/2],r,null,paper);ctx.setLineDash([]);
};
$('radius').onchange=()=>edit({radius:+$('radius').value});
$('drops').onchange=()=>edit({drops:+$('drops').value});
$('solve').onclick=analyze;
$('test').onclick=()=>location.hash='test';
$('back').onclick=()=>location.hash='editor';
$('duplicate').onclick=()=>change(parseLevel(JSON.stringify(board)));
$('show').onclick=()=>{show=!show;update();if(show)canvas.scrollIntoView({block:'nearest'})};
$('prev').onclick=()=>location.hash=index;
$('next').onclick=()=>location.hash=(index+1)%levels.length+1;
for(const b of $('tools').children)b.onclick=()=>{
 tool=b.dataset.type;for(const option of $('tools').children)option.setAttribute('aria-pressed',option===b);
};
$('tools').firstElementChild.click();
levels.forEach((_,i)=>{
 const b=document.createElement('button');b.textContent=i+1;b.onclick=()=>location.hash=i+1;
 $('steps').append(b);
});
function transfer(copy){
 $('dialogTitle').textContent=copy?'Export level':'Import level';
 $('help').textContent=copy?'Copy this text and paste it into chat.':'Paste a Wave Regions level. You can undo the import.';
 $('json').readOnly=copy;$('json').value=copy?JSON.stringify(draft):'';
 $('message').textContent='';$('confirm').textContent=copy?'Copy again':'Load into editor';
 $('dialog').showModal();$('json').focus();$('json').select();
}
$('import').onclick=()=>transfer(false);
$('export').onclick=async()=>{
 try{await navigator.clipboard.writeText(JSON.stringify(draft));$('notice').textContent='Level copied. Paste it into chat.'}
 catch{transfer(true)}
};
$('confirm').onclick=async()=>{
 if($('json').readOnly){
   try{await navigator.clipboard.writeText($('json').value);$('dialog').close();$('notice').textContent='Level copied.'}
   catch{$('json').select();$('message').textContent='Use your device’s Copy command.'}
 }else{
   try{change(parseLevel($('json').value));$('dialog').close()}
   catch(e){$('message').textContent=e instanceof SyntaxError?'Invalid JSON. Paste the entire level.':e.message}
 }
};
window.onkeydown=e=>{
 if($('dialog').open||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key.toLowerCase()==='r'&&mode!=='editor')$('clear').click();
 if(e.key.toLowerCase()==='z')$('undo').click();
};
window.onhashchange=load;
load();
