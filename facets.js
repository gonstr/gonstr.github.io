const $=s=>document.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d');
// The Ginkgo build sets this flag at compile time to drop all lab code.
const local=!window.FACETS_PLAYER_ONLY;
const lab=local&&!!$('#tools');
const gold='#ffd166',ivory='#f5f3e8',ink='#080d11',mint='#78e8bc';
const blank=()=>({facets:2,cols:4,rows:4,limit:2,dots:[],diamonds:[]});
const storage='facets-grid-draft',winStorage='facets-grid-wins';
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const validEdge=([x,y],b)=>x>0&&y>0&&x<b.cols&&y<b.rows&&
 Number.isInteger(x*2)&&Number.isInteger(y*2)&&Number.isInteger(x)!==Number.isInteger(y);
const valid=b=>b?.facets===2&&integer(b.cols,2,8)&&integer(b.rows,2,8)&&integer(b.limit,1,10)&&
 (b.mirror==null||['horizontal','vertical'].includes(b.mirror))&&
 (b.diamonds===undefined||Array.isArray(b.diamonds)&&b.diamonds.every((p,i)=>
  Array.isArray(p)&&p.length===2&&validEdge(p,b)&&!b.diamonds.slice(0,i).some(q=>same(p,q))))&&
 Array.isArray(b.dots)&&b.dots.length<=b.cols*b.rows&&b.dots.every((p,i)=>
  Array.isArray(p)&&p.length===3&&integer(p[0],0,b.cols-1)&&integer(p[1],0,b.rows-1)&&
  integer(p[2],0,15)&&!b.dots.slice(0,i).some(q=>same(p,q)))&&
 pairTypes.every(t=>b.dots.filter(p=>p[2]===t).length<=2);
let draft=lab?(JSON.parse(localStorage.getItem(storage))||blank()):null;
const wins=new Set(JSON.parse(localStorage.getItem(winStorage)||'[]'));
// Preserve earned wins for boards that moved or changed names.
const moved={'Pinwheel':4,'Nightfall':15,'Borrowed light':13,'Room for two':14,'Far apart':17};
const winKey=i=>moved[levels[i].name]??(i===0?i:levels[i].name);
let board,index=0,editing,testing,tool=0,history=[],pieces,cuts,hover,drag,won;
let worker,solution,step=0,audio,sound=true,frame,animation;
let failure=null;
const missingLink=b=>pairTypes.some(t=>b.dots.filter(p=>p[2]===t).length===1);
const ready=()=>!missingLink(draft)&&boardFaults([first(draft)]).length>0;
const diamondTool=16,moveTool=17,eraseTool=18;
let pad,unit,density;
const center=([x,y])=>[x+.5,y+.5];
const cell=([x,y])=>[Math.floor(x),Math.floor(y)];
function note(freq){
 if(!sound||!window.AudioContext)return;
 audio??=new AudioContext();
 const t=audio.currentTime,g=audio.createGain(),o=audio.createOscillator();
 o.frequency.value=freq;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.07,t+.012);
 g.gain.exponentialRampToValueAtTime(.0001,t+.55);o.connect(g).connect(audio.destination);o.start();o.stop(t+.56);
}
function dot([x,y],r,fill){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
// Shared outlines for the board and editor, centred on the origin.
const star='M0 -13.8L4.17 -4.17L13.8 0L4.17 4.17L0 13.8L-4.17 4.17L-13.8 0L-4.17 -4.17Z';
const triangles=n=>Array.from({length:n},(_,i)=>{
 const x=(i-(n-1)/2)*16.6;
 return `M${x} -8.525l7.285 15.5h-14.57Z`;
}).join('');
const glyphs={
 2:star,3:star,
 4:triangles(1),5:triangles(2),6:triangles(3),7:triangles(4),
 13:'M-1.5 12V4Q-12 5 -13 -7Q-3 -7 0 0Q0 -12 13 -12Q13 0 1.5 0V12Z',
 14:'M-10 -5H10M-10 5H10',
 15:'M0 3V-9M0 3L-10.4 9M0 3L10.4 9'
};
const palette=[ivory,ink,'#d7c1ff','#ffcb88','#79e6ff','#ffad98','#d5ee8c','#9de9ed','#ff9ab8'];
const shade=p=>p[2]>=11?p[2]-7:isShape(p)?3:isCount(p)?2:colour(p);
const paths={};
for(const [key,d] of Object.entries(glyphs)){
 const type=Number(key),color=palette[shade([0,0,type])];
 const width=type===14||type===15?4:0;
 paths[type]={path:new Path2D(d),width};
 if(!lab)continue;
 const span=isCount([0,0,type])?68:30;
 const button=$('#tools').children[type];
 button.insertAdjacentHTML('afterbegin',`<svg viewBox="${-span/2} -15 ${span} 30" style="width:${span===68?38:20}px" aria-hidden="true">
  <path d="${d}" fill="${width?'none':color}" stroke="${width?color:'none'}" stroke-width="${width}" stroke-linecap="round"/>
 </svg>`);
}
function symbol(p,r,fill){
 const [x,y]=center(p);
 const glyph=paths[p[2]];
 if(glyph){
  const scale=isCount(p)?Math.min(.185/15.5,r/10):r/10;
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  if(glyph.width){
   ctx.lineWidth=glyph.width;ctx.strokeStyle=fill;ctx.stroke(glyph.path);
  }else{
   ctx.fillStyle=fill;ctx.fill(glyph.path);
  }
  ctx.restore();return;
 }
 if(isShape(p)){
  const w=r*(p[2]===8?1:p[2]===9?1.38:.68);
  const h=r*(p[2]===8?1:p[2]===10?1.38:.68);
  ctx.lineWidth=r*.34;ctx.strokeStyle=fill;
  ctx.strokeRect(x-w,y-h,2*w,2*h);
  return;
 }
 if(isLink(p)){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  ctx.strokeStyle=fill;ctx.lineWidth=r*.36;ctx.stroke();
  if(p[2]===12)dot([x,y],r*.37,fill);
  return;
 }
 dot([x,y],r,fill);
}
function line([a,b],color,width){
 ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function diamond([x,y],radius,fill){
 ctx.beginPath();ctx.moveTo(x,y-radius);ctx.lineTo(x+radius,y);
 ctx.lineTo(x,y+radius);ctx.lineTo(x-radius,y);ctx.closePath();
 ctx.fillStyle=fill;ctx.fill();
}
function drawCounter(){
 const remaining=board.limit-(step||cuts.length);
 const spacing=Math.min(.47*pad,board.cols/board.limit);
 const y=board.rows+pad/2;
 for(let i=0;i<board.limit;i++){
  const x=board.cols/2+(i-(board.limit-1)/2)*spacing;
  line([[x-.29*spacing,y],[x+.29*spacing,y]],i<remaining?mint:'#788b91',.09*pad);
 }
}
const expand=cut=>segments(cut,board.mirror,[board.cols,board.rows]);
function draw(){
 if(density!==window.devicePixelRatio)sizeCanvas();
 const {cols,rows}=board;
 ctx.setTransform(unit,0,0,unit,pad*unit,pad*unit);
 ctx.clearRect(-pad,-pad,cols+2*pad,rows+2*pad);
 ctx.lineCap='round';
 if((!editing&&!won)||step)drawCounter();
 const preview=lab&&step?solution.slice(0,step):null;
 const size=Math.max(cols,rows)+2*pad,width=size/200;
 const finish=won&&!preview?(animation?.finish??1):0;
 ctx.globalAlpha=1-finish;
 const vertical=board.mirror==='vertical',horizontal=board.mirror==='horizontal';
 // Replace a coincident grid line so the mirror always has exactly two strokes.
 for(let x=1;x<cols;x++)if(!vertical||x!==cols/2)line([[x,0],[x,rows]],'#507481',width);
 for(let y=1;y<rows;y++)if(!horizontal||y!==rows/2)line([[0,y],[cols,y]],'#507481',width);
 ctx.strokeStyle='#70939b';ctx.lineWidth=width;
 ctx.strokeRect(0,0,cols,rows);
 if(finish){
  ctx.globalAlpha=finish;
  ctx.strokeStyle=mint;ctx.lineWidth=width*2.4;
  ctx.strokeRect(0,0,cols,rows);
 }
 ctx.globalAlpha=1;
 if(board.mirror){
  ctx.globalAlpha=1-finish;
  for(const offset of [-.85*width,.85*width]){
   const x=cols/2+offset,y=rows/2+offset;
   line(vertical?[[x,0],[x,rows]]:[[0,y],[cols,y]],'#b6b1dc',width*.5);
  }
  ctx.globalAlpha=1;
 }
 const moves=preview||cuts;
 const seams=moves.flatMap(expand);
 for(const move of moves)expand(move).forEach((cut,i)=>{
  if(!preview&&animation?.cut===move){
   const {origin,progress}=animation;
   const from=i?reflect(origin,board.mirror,[cols,rows]):origin;
   const ends=cut.map(p=>p.map((v,j)=>from[j]+(v-from[j])*progress));
   line(cut,'#9ab4ba',width);line(ends,mint,width*2.4);
  }else line(cut,mint,width*2.4);
 });
 if(failure?.lit)for(const piece of pieces){
  if(!failure.dots.has(piece))continue;
  const [x,y]=piece.lo;
  ctx.fillStyle='#ff64643d';ctx.fillRect(x,y,piece.hi[0]-x,piece.hi[1]-y);
 }
 const radius=Math.min(.16,size/40);
 const flash=won&&!preview?(animation?.flash??0):0;
 const tint=base=>flash===0?base:flash===1?mint:
  `color-mix(in srgb, ${base}, ${mint} ${flash*100}%)`;
 const fills=palette.map(tint);
 for(const p of board.dots){
  const red=failure?.lit&&failure.dots.has(p);
  symbol(p,radius,red?'#ff6464':fills[shade(p)]);
 }
 for(const marker of board.diamonds||[]){
  const [x,y]=marker;
  const crosses=([a,b])=>x>=a[0]&&x<=b[0]&&y>=a[1]&&y<=b[1];
  const red=failure?.lit&&failure.dots.has(marker);
  // Previously hit diamonds are already mint when the last cut starts.
  const alreadyMint=animation?.tinting&&moves.slice(0,-1).some(move=>expand(move).some(crosses));
  const color=won&&!preview?(alreadyMint?mint:tint(gold)):seams.some(crosses)?mint:gold;
  diamond(marker,radius*.83,red?'#ff6464':color);
 }
 if(preview){
  moves.forEach((move,i)=>expand(move).forEach(([a,b])=>{
   const p=a.map((x,k)=>x+(b[k]-x)*.5);
   // Keep numbers between intersections, even when another cut ends here.
   const axis=a[0]===b[0]?1:0;
   p[axis]=Math.floor(p[axis])+.5;
   if(board.diamonds?.some(d=>same(p,d)))p[axis]-=.25;
   const size=Math.max(.11,width*6);
   dot(p,size,gold);ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font='bold '+size*1.3+'px system-ui';ctx.fillText(i+1,...p);
  }));
 }else if(hover){
  if(lab&&editing&&drag?.edge)diamond(hover,radius*.83,ivory);
  else if(lab&&editing)symbol([...hover,draft.dots[drag.i][2]],radius,gold);
  else for(const cut of expand(hover))line(cut,ivory,width*1.8);
 }
}
function status(msg){
 $('#status').textContent=msg||(lab&&step?'Solution preview':lab&&editing?(draft.dots.length+(draft.diamonds?.length||0))+' symbols':won?'Puzzle solved':
  failure?'Resetting…':hover?'Click to cut':'Click or tap a grid line');
 $('#status').classList.toggle('win',won&&!step);
}
function update(){
 $('#undo').disabled=lab&&editing?!history.length:!cuts.length;
 $('#reset').hidden=editing;
 if(lab)updateLab();
 else{
  $('#field').classList.toggle('solved',won);
  $('#action').hidden=!won;
  $('#action').textContent=index===levels.length-1?'Play again ↻':(index+1)%10?'Next →':'Next chapter →';
  [...$('#chapters').children].forEach((button,i)=>{
   button.classList.toggle('done',levels.slice(i*10,i*10+10).every((_,j)=>wins.has(winKey(i*10+j))));
  });
 }
 [...$('#steps').children].forEach((b,i)=>{
  b.hidden=Math.floor(index/10)!==Math.floor(i/10);
  b.setAttribute('aria-current',index===i);b.classList.toggle('done',wins.has(winKey(i)));
 });
 status();draw();
}
function updateLab(){
 $('#test').disabled=!ready();
 $('#show').disabled=!!failure||editing&&!draft.dots.length&&!draft.diamonds?.length;
 $('#next').classList.toggle('ready',won);
 $('#answer').hidden=!step;
 $('#answer span').textContent='Cut '+step+' of '+solution?.length;
 $('#less').disabled=step<=1;$('#more').disabled=step===solution?.length;
 $('#show').textContent=step?'Hide solution':editing?'Solvable?':'Show solution';

}
function hide(){
 if(!lab)return;
 worker?.terminate();worker=null;solution=null;step=0;$('#result').textContent='';
}
function clearFailure(){
 if(!failure)return;
 failure.timers.forEach(clearTimeout);
 failure=null;
}
function showFailure(symbols){
 const dots=new Set(symbols);
 const flashes=matchMedia('(prefers-reduced-motion: reduce)').matches?[0]:[230,430,610,830];
 failure={dots,lit:false,timers:flashes.map(delay=>setTimeout(()=>{
  failure.lit=!failure.lit;
  draw();
 },delay))};
 failure.timers.push(setTimeout(restart,1500));
}
function restart(){
 clearFailure();
 hide();stopAnimation();clearHover();drag=null;cuts=[];pieces=[first(board)];won=false;update();
}
function sizeCanvas(){
 // Supersample at twice the display resolution, independent of cell count.
 const {width,height}=canvas.getBoundingClientRect();
 density=window.devicePixelRatio;
 const scale=Math.min(2*density,3072/Math.max(width,height));
 const w=Math.round(width*scale),h=Math.round(height*scale);
 if(!w||!h)return;
 unit=w/(board.cols+2*pad);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
}
function load(){
 const route=location.hash.slice(1);
 if(local&&!lab&&(route==='editor'||route==='test')){
  location.replace('facets-lab.html#'+route);
  return;
 }
 testing=lab&&route==='test'&&ready();
 editing=lab&&(route==='editor'||(route==='test'&&!testing));
 if(!editing&&!testing)index=Math.max(0,Math.min(levels.length-1,(parseInt(route)||1)-1));
 board=lab&&(editing||testing)?draft:levels[index];
 $('#back').disabled=!index;
 [...$('#chapters').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===Math.floor(index/10)));
 if(lab)loadLab();
 else{
  $('#counter').textContent=String(index+1).padStart(2,'0')+' / '+levels.length;
  $('#next').disabled=index===levels.length-1;
  if(local)$('#lab').href='facets-lab.html#'+(index+1);
 }
 pad=Math.max(board.cols,board.rows)*.085;
 const aspect=(board.cols+2*pad)/(board.rows+2*pad);
 canvas.style.aspectRatio=aspect;
 canvas.style.width=Math.min(100,100*aspect)+'%';
 canvas.style.margin='auto';
 sizeCanvas();
 restart();
}
function loadLab(){
 $('#standalone').href='facets.html#'+(index+1);
 $('#game').hidden=editing;$('#edit').hidden=!editing;$('#share').hidden=!editing;
 $('#puzzles').hidden=testing;$('#return').hidden=!testing;
 $('#counter').textContent=testing?'Test draft':'Puzzle '+String(index+1).padStart(2,'0')+' of '+levels.length;
 const stars=board.dots.some(isStar),shapes=board.dots.some(isShape),links=board.dots.some(isLink);
 const bothDots=[0,1].every(type=>board.dots.some(p=>p[2]===type));
 const goals=[];
 if(bothDots)goals.push('Separate black and white dots.');
 if(stars)goals.push('Each star needs exactly one other star or dot of its colour in the same piece.');
 if(board.diamonds?.length)goals.push('Cut through the diamonds.');
 if(board.dots.some(isCount))goals.push('Count the sides made by cuts.');
 if(shapes)goals.push('Match each frame to its piece.');
 if(links)goals.push('Put matching rings in neighbouring pieces that share an edge.');
 if(board.dots.some(isSeed))goals.push('Leave one sprout in every piece.');
 if(board.mirror)goals.push('Both reflections count as one move.');
 if(board.dots.some(isTwin))goals.push('Give the two equals signs matching pieces. Their dimensions must match, even if rotated.');
 if(board.dots.some(isCancel))goals.push('Each three-spoked mark must cancel one conflicting clue in its piece.');
 if(goals.length===1&&bothDots)goals.push('Each cut crosses one piece.');
 $('#goal').textContent=goals.join(' ');
 $('h2').textContent=testing?'Your puzzle':board.name;
 $('#mirror').value=draft.mirror||'';
 $('#limit').value=draft.limit;$('#notice').textContent=editing&&missingLink(draft)?'Add the matching symbol to complete the pair.':'';
 $('#next').textContent=index===levels.length-1?'First ↺':'Next →';
 $('#play').href='#'+(index+1);
 $('#play').setAttribute('aria-current',!editing&&!testing);
 $('#editor').setAttribute('aria-current',editing||testing);
 for(const key of ['rows','cols'])$('#'+key).value=draft[key];
}
function solveBoard(){
 if(step||worker){hide();update();return}
 clearHover();drag=null;update();
 const w=worker=new Worker('facets-solver.js');
 $('#result').textContent='Checking the starting board…';
 w.onmessage=e=>{
  if(worker!==w)return;
  worker.terminate();worker=null;
  const n=e.data?.length;
  solution=n>0&&n<=board.limit?e.data:null;step=solution?1:0;
  $('#result').textContent=n===0?'Already solved without cuts.':!e.data?'No solution with these symbols.':solution?'Solvable in '+n+(n===1?' cut.':' cuts.'):'Needs '+n+' cuts. The limit is '+board.limit+'.';
  $('#result').dataset.state=solution||n===0?'yes':'no';update();
 };
 w.onerror=()=>{hide();$('#result').textContent='Could not run the solver.'};
 w.postMessage(board);
}
function pos(e){
 const r=canvas.getBoundingClientRect();
 return [(e.clientX-r.left)*(board.cols+2*pad)/r.width-pad,(e.clientY-r.top)*(board.rows+2*pad)/r.height-pad];
}
// A grid segment belongs to the rectangle under the pointer. At an
// intersection wait for a direction instead of guessing the player's intent.
function pick(p){
 if(failure||won||cuts.length>=board.limit||worker||step)return null;
 const delta=p.map(x=>Math.abs(x-Math.round(x)));
 if(Math.abs(delta[0]-delta[1])<.035)return null;
 const axis=delta[0]<delta[1]?0:1,other=1-axis;
 if(delta[axis]>.27)return null;
 for(const piece of pieces){
  if(p[other]<=piece.lo[other]||p[other]>=piece.hi[other])continue;
  const match=divisions(piece).find(({cut:[a,b]})=>a[axis]===b[axis]&&a[axis]===Math.round(p[axis]));
  if(match)return match.cut;
 }
 return null;
}
function clearHover(){hover=null}
const sameCut=(a,b)=>a&&b&&same(a[0],b[0])&&same(a[1],b[1]);
function previewCut(cut){
 if((!cut&&!hover)||sameCut(cut,hover))return;
 hover=cut;status();draw();
}
function stopAnimation(){
 cancelAnimationFrame(frame);animation=null;
}
function animateCut(cut,p){
 stopAnimation();
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const origin=cut[0].map((v,i)=>v===cut[1][i]?v:p[i]);
 const start=performance.now();
 const cutTime=230,fadeTime=400,tintTime=130,holdTime=1500;
 const duration=won?2*tintTime+holdTime:cutTime;
 animation={cut,origin,progress:0,finish:0,flash:0,tinting:won};
 function advance(t){
  const elapsed=Math.max(0,t-start);
  if(elapsed>=duration)animation=null;
  else{
   animation.progress=1-(1-Math.min(1,elapsed/cutTime))**3;
   animation.tinting=won&&elapsed<tintTime;
   animation.flash=Math.min(1,elapsed/tintTime,(duration-elapsed)/tintTime);
   const f=Math.min(1,Math.max(0,elapsed-cutTime)/fadeTime);
   animation.finish=f*f*(3-2*f);
   frame=requestAnimationFrame(advance);
  }
  draw();
 }
 frame=requestAnimationFrame(advance);
}
function commit(cut,p){
 clearHover();
 const after=applyCut(pieces,cut);
 if(!after)return;
 cuts.push(cut);pieces=after;won=!boardFaults(pieces).length;
 animateCut(cut,p);
 note(294+cuts.length*66);
 if(won){
  note(660);note(880);
  if(!testing){wins.add(winKey(index));localStorage.setItem(winStorage,JSON.stringify([...wins]))}
 }else{
  const finished=cuts.length===board.limit||pieces.length===board.cols*board.rows;
  const errors=finished?boardFaults(pieces):irreversible(pieces);
  if(errors.length)showFailure(errors);
 }
 update();
}
function save(next,remember=true){
 if(remember){history.push(draft);if(history.length>100)history.shift()}
 draft=next;localStorage.setItem(storage,JSON.stringify(draft));load();
}
// Snap to the midpoint of an internal grid edge. Erase and Move also
// work directly on a diamond without changing the neighbouring cell.
function edgeAt(p){
 const [x,y]=p;
 const q=Math.abs(x-Math.round(x))<Math.abs(y-Math.round(y))?
  [Math.round(x),Math.floor(y)+.5]:[Math.floor(x)+.5,Math.round(y)];
 return validEdge(q,draft)&&Math.hypot(q[0]-x,q[1]-y)<.48?q:null;
}
function editAt(p){
 const {i,edge}=drag;
 if(!p)return;
 const key=edge?'diamonds':'dots',items=[...draft[key]||[]];
 if(tool===eraseTool){
  if(i<0)return;
  items.splice(i,1);
 }else if(edge){
  if(i>=0)items[i]=p;
  else if(tool===diamondTool)items.push(p);
  else return;
 }else if(i>=0){
  if(same(items[i],p)&&tool===moveTool)return;
  items[i]=[...p,same(items[i],p)?tool:items[i][2]];
 }else if(tool!==moveTool)items.push([...p,tool]);
 else return;
 const next={...draft,[key]:items};
 if(valid(next)){save(next);note(400)}
 else status(pairTypes.includes(tool)&&items.filter(d=>d[2]===tool).length>2?'Use two of each paired symbol.':'Choose an empty position on the board.');
}
canvas.onpointerdown=e=>{
 if(drag||e.button!==0)return;
 if(step||worker){hide();update();return}
 const p=pos(e);
 if(lab&&editing){
  const q=edgeAt(p),j=q?(draft.diamonds||[]).findIndex(d=>same(q,d)):-1;
  const edge=tool===diamondTool||(tool===moveTool||tool===eraseTool)&&j>=0&&Math.hypot(q[0]-p[0],q[1]-p[1])<.25;
  drag={id:e.pointerId,edge,i:edge?j:draft.dots.findIndex(d=>same(cell(p),d))};
  canvas.setPointerCapture(e.pointerId);
 }else{
  const cut=pick(p);
  if(cut){
   drag={id:e.pointerId,cut};
   canvas.setPointerCapture(e.pointerId);
   previewCut(cut);
  }
  else{clearHover();update()}
 }
};
canvas.onpointermove=e=>{
 if(step||won||worker||drag&&drag.id!==e.pointerId)return;
 const p=pos(e);
 if(lab&&editing){
  if(drag&&tool!==eraseTool&&(drag.edge||drag.i>=0)){hover=drag.edge?edgeAt(p):cell(p);draw()}
  return;
 }
 if(drag)previewCut(sameCut(drag.cut,pick(p))?drag.cut:null);
 else if(e.pointerType!=='touch'&&!e.buttons)previewCut(pick(p));
};
function leave(){clearHover();status();draw()}
canvas.onpointerleave=leave;
window.onblur=leave;
document.onvisibilitychange=leave;
canvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 const p=pos(e),cut=drag.cut;
 clearHover();
 if(lab&&editing)editAt(drag.edge?edgeAt(p):cell(p));
 drag=null;
 if(cut&&sameCut(cut,pick(p)))commit(cut,p);
 else{status();draw()}
};
canvas.onpointercancel=()=>{drag=null;leave()};
function undo(){
 if(lab&&editing){if(history.length)save(history.pop(),false);return}
 clearFailure();
 hide();stopAnimation();clearHover();cuts.pop();won=false;
 pieces=cuts.reduce(applyCut,[first(board)]);update();
}
function selectTool(n){
 $('#toolHelp').textContent=n===13?'Every piece needs exactly one sprout, including otherwise empty pieces.':
 n===14?'Place two equals signs in separate pieces with matching dimensions. Rotation is allowed.':
 n===15?'Each three-spoked mark must fix a conflict by removing one dot, star, side count or frame.':
 n===diamondTool?'Tap an internal grid line to require a cut there.':
 pairTypes.includes(n)?'Place two matching rings in pieces that will share an edge.':
 'Tap cells to place symbols. Drag to move them.';
 tool=n;[...$('#tools').children].forEach((b,i)=>b.setAttribute('aria-pressed',n===i));
}
function goToPuzzle(number){
 // In the embedded player, Back should close the game in a single step.
 if(window.self===window.top){location.hash=number;return}
 window.history.replaceState(null,'','#'+number);
 load();
}
if(lab)initLab();
else{
 if(local)$('#lab').hidden=!['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
 $('#action').onclick=()=>goToPuzzle((index+1)%levels.length+1);
}
chapterNames.forEach((name,i)=>{
 const button=document.createElement('button');
 const number=['I','II','III','IV','V','VI','VII','VIII','IX'][i];
 button.textContent=lab?number+' · '+name:number;
 button.title=name;button.setAttribute('aria-label',name);
 $('#chapters').append(button);
});
[...$('#chapters').children].forEach((b,i)=>b.onclick=()=>{if(i!==Math.floor(index/10))goToPuzzle(i*10+1)});
levels.forEach((b,i)=>{
 const button=document.createElement('button');if(lab)button.textContent=i+1;
 button.title=(i+1)+' · '+b.name;button.setAttribute('aria-label',button.title);
 button.onclick=()=>goToPuzzle(i+1);$('#steps').append(button);
});
$('#back').onclick=()=>goToPuzzle(index);
$('#next').onclick=()=>goToPuzzle((index+1)%levels.length+1);
$('#undo').onclick=undo;$('#reset').onclick=restart;
$('#sound').onclick=()=>{
 sound=!sound;
 if(lab)$('#sound').textContent=sound?'Sound on':'Sound off';
 else $('#sound').setAttribute('aria-pressed',sound);
 note(440);
};
function initLab(){
[...$('#tools').children].forEach((b,i)=>b.onclick=()=>selectTool(i));
selectTool(0);

$('#show').onclick=solveBoard;
$('#less').onclick=()=>{step--;update()};$('#more').onclick=()=>{step++;update()};
$('#duplicate').onclick=()=>{save({...board});location.hash='editor'};
$('#return').onclick=()=>location.hash='editor';$('#test').onclick=()=>location.hash='test';
for(const key of ['cols','rows','limit']){
 const control=$('#'+key);
 for(let i=key==='limit'?1:2;i<=(key==='limit'?10:8);i++)control.add(new Option(i,i));
 control.onchange=()=>{
  const next={...draft,[key]:Number(control.value)};
  if(valid(next))save(next);
  else{control.value=draft[key];status('Move or erase symbols outside the new size first.')}
 };
}
$('#mirror').onchange=e=>save({...draft,mirror:e.target.value||null});
$('#new').onclick=()=>save(blank());
const levelData=({cols,rows,limit,dots,diamonds=[],mirror=null})=>({facets:2,cols,rows,limit,dots,diamonds,mirror});
function openJSON(value){
 $('textarea').value=value;$('#error').textContent='';$('dialog').showModal();$('textarea').select();
}
$('#copy').onclick=async()=>{
 const json=JSON.stringify(levelData(draft));
 try{await navigator.clipboard.writeText(json);$('#notice').textContent='Level copied. Paste it into chat.'}
 catch{openJSON(json)}
};
$('#import').onclick=()=>openJSON('');
$('#load').onclick=()=>{
 try{
  const b=JSON.parse($('textarea').value);
  if(!valid(b))throw Error();
  save(levelData(b));$('dialog').close();
 }catch{$('#error').textContent='Check the level format and symbol positions.'}
};
}
window.onkeydown=e=>{
 if($('dialog')?.open||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(!lab&&won&&k==='enter'&&!e.target.closest('button,a'))$('#action').click();
 if(k==='r'&&!editing)restart();
 if(k==='z')undo();
 if(k==='escape'){clearHover();drag=null;hide();update()}
};
window.onhashchange=load;load();
function redrawCanvas(){if(board){sizeCanvas();draw()}}
new ResizeObserver(redrawCanvas).observe(canvas);
window.addEventListener('resize',redrawCanvas);
function watchDensity(){
 matchMedia('(resolution: '+window.devicePixelRatio+'dppx)').addEventListener('change',()=>{
  redrawCanvas();
  watchDensity();
 },{once:true});
}
watchDensity();
