import * as T from 'three';
import {scene,panels,openDoor,links,resetRoom,walkable} from './space.js';
import {Board,sequence} from './board.js';
import * as sound from './audio.js';

const renderer=new T.WebGLRenderer({antialias:true});
const canvas=renderer.domElement;
document.body.prepend(canvas);
const camera=new T.PerspectiveCamera(59,1,.035,40);
const player=new T.Vector3(0,1.62,2.85);
const ray=new T.Raycaster(),point=new T.Vector2(),keys=new Set();
const hint=document.getElementById('hint');
const target=new T.Vector3(),rotation=new T.Quaternion();
const clamp=T.MathUtils.clamp;
let yaw=0,pitch=0,drag=null,last=0,index=0,board,active;
let zoom=0,selected=null,closeUp=false,solvedAt=null,door=null;
const zoomRange=2.6;
let slide=null,following=false;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');

const finishing=new Map();
const introduced=new Set();
let hasPointer=false;
function resize(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.setSize(innerWidth,innerHeight);
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
}
resize();addEventListener('resize',resize);
const boards=panels.map((panel,i)=>new Board(sequence[i],panel.paint,i!==0));
function activate(){
 active=panels[index];
 board=boards[index];
 board.draw();
 active.light(1);
}
activate();

const musicButton=document.getElementById('music');
musicButton.onclick=()=>{
 const muted=musicButton.getAttribute('aria-pressed')!=='true';
 sound.setMuted(muted);
 sound.enable(camera);
 musicButton.setAttribute('aria-pressed',String(muted));
 musicButton.title=muted?'Unmute music':'Mute music';
 musicButton.blur();
};

let bypass=false;
if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
 const button=document.createElement('button');
 button.id='bypass';
 button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V3h12v6M4 15v6h12v-6M2 12h20m-4-4 4 4-4 4"/></svg>';
 button.setAttribute('aria-label','Debug door bypass');
 function refresh(){
  button.setAttribute('aria-pressed',String(bypass));
  button.title=bypass?'Disable door bypass':'Debug: bypass doors';
 }
 button.onclick=()=>{
  bypass=!bypass;
  refresh();
  button.blur();
 };
 refresh();
 document.getElementById('controls').prepend(button);
}

function restart(){
 sound.enable(camera);
 leave();
 keys.clear();finishing.clear();introduced.clear();
 drag=door=solvedAt=null;
 yaw=pitch=zoom=index=0;
 hasPointer=false;
 player.set(0,1.62,2.85);
 resetRoom();
 boards.forEach((p,i)=>p.reset(i!==0));
 activate();
}
document.getElementById('reset').onclick=e=>{e.currentTarget.blur();restart()};

function track(e){
 point.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);
 hasPointer=true;
}
function hovered(){
 if(!hasPointer||player.x< -6)return null;
 ray.setFromCamera(point,camera);
 for(let i=0;i<=index&&i<panels.length;i++){
  if(ray.intersectObject(panels[i].face).length)return panels[i];
 }
 return null;
}
function enter(){
 const panel=hovered();
 if(!panel)return;
 selected=panel;
 drag=null;
 if(selected===active)introduced.add(index);
 selected.face.getWorldPosition(target);
 closeUp=player.distanceTo(target)<=zoomRange;
 if(closeUp)framePanel();
 else zoom=0;
 document.body.classList.add('interacting');
 hint.style.opacity='0';
 canvas.style.cursor='default';
}
function framePanel(){
 selected.face.getWorldQuaternion(rotation);
 selected.face.getWorldPosition(target);
 target.add(new T.Vector3(0,0,1.45).applyQuaternion(rotation));
}
function followPanel(now){
 selected=active;
 introduced.add(index);
 following=true;
 const from=target.clone(),orientation=rotation.clone();
 framePanel();
 const turn=orientation.angleTo(rotation)>Math.PI/2;
 // Take the half-turn past the wall carrying the link.
 if(turn)rotation.setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI);
 slide=reduced.matches?null:{from,orientation,start:now,duration:turn?1450:680};
}
function leave(){
 if(closeUp&&(following||solvedAt!==null)){
  // Back away from the current view, even if a slide was interrupted.
  target.copy(camera.position);
  rotation.copy(camera.quaternion);
  const back=new T.Vector3(0,0,1).applyQuaternion(rotation);
  player.copy(target).addScaledVector(back,.95);
  yaw=Math.atan2(back.x,back.z);
  pitch=0;
 }
 slide=null;
 following=false;
 if(selected&&selected===active)board.input(null,false);
 selected=null;
 closeUp=false;
 document.body.classList.remove('interacting');
}
function takeControl(){
 // Navigation can interrupt an automatic handoff, including the return zoom.
 if(following||solvedAt!==null&&closeUp)leave();
 if(!selected)zoom=0;
}
function input(press){
 if(selected!==active||board.won||slide||(closeUp&&zoom<1))return;
 ray.setFromCamera(point,camera);
 const uv=ray.intersectObject(selected.face)[0]?.uv;
 const now=performance.now();
 if(board.input(uv,press,now)){
  sound.cut(board.cuts.length,board.won);
  if(board.won){
   solvedAt=now;
   links[index].power();
  }
 }
}
canvas.onpointerdown=e=>{
 if(e.button!==0)return;
 sound.enable(camera);
 track(e);
 if(selected){input(true);return}
 takeControl();
 canvas.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY};
};
canvas.onpointermove=e=>{
 track(e);
 if(selected)input(false);
 else if(drag){
  yaw-=(e.clientX-drag.x)*.005;
  pitch-=(e.clientY-drag.y)*.005;
  drag={x:e.clientX,y:e.clientY};
 }
};
canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
canvas.onpointerleave=()=>{
 hasPointer=false;
 if(selected&&selected===active)board.input(null,false);
};
addEventListener('keydown',e=>{
 if(e.code==='KeyR'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  if(!e.repeat)restart();
  return;
 }
 if(e.target instanceof HTMLButtonElement&&e.code==='Space')return;
 if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){
  e.preventDefault();
  if(!e.repeat){takeControl();sound.enable(camera)}
  keys.add(e.code);
  return;
 }
 if(e.code==='Space')e.preventDefault();
 if(e.repeat)return;
 sound.enable(camera);
 if(e.code==='Space'){
  if(selected)leave();
  else if(solvedAt===null)enter();
 }else if(e.code==='Escape'&&selected)leave();
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();drag=null;hasPointer=false});
const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
// Keep the route back open if bypass is switched off beyond the threshold.
const bypassDoor=()=>bypass||player.x< -5.6;
function walk(dt,now){
 yaw+=axis('ArrowLeft','ArrowRight')*dt*2.3;
 pitch=clamp(pitch+axis('ArrowUp','ArrowDown')*dt*1.7,-1.33,1.33);
 const x=axis('KeyD','KeyA'),z=axis('KeyS','KeyW');
 const step=dt*3.25/Math.max(1,Math.hypot(x,z));
 const unlocked=bypassDoor()||(door!==null&&now-door>1850);
 const nextX=player.x+(x*Math.cos(yaw)+z*Math.sin(yaw))*step;
 const nextZ=player.z+(z*Math.cos(yaw)-x*Math.sin(yaw))*step;
 if(walkable(nextX,player.z,unlocked))player.x=nextX;
 if(walkable(player.x,nextZ,unlocked))player.z=nextZ;
}
function update(now){
 if(door===null)board.update(now);
 for(const [previous,panel] of finishing){
  previous.update(now);
  if(!previous.animation){
   panel.light(.54);
   finishing.delete(previous);
  }
 }
 if(solvedAt!==null&&now-solvedAt>=links[index].duration){
  const lastPanel=index===panels.length-1;
  const follow=closeUp&&!lastPanel;
  if(!follow)leave();
  solvedAt=null;
  finishing.set(board,active);
  if(lastPanel){
   door=now;
   active=null;
   sound.door();
  }else{
   index++;
   activate();
   sound.wake(active.face);
   if(follow)followPanel(now);
  }
 }
 openDoor(bypassDoor()?1:door===null?0:clamp((now-door-420)/1400,0,1));
}
function frame(now){
 // Keep the next frame scheduled even if a one-off panel or audio cue fails.
 requestAnimationFrame(frame);
 const dt=clamp((now-last)/1000,0,.08);last=now;
 // The return zoom is visual only. Release input with the interaction border.
 if(!selected)walk(dt,now);
 zoom=clamp(zoom+(closeUp?1:-1)*dt*1.65,0,1);
 const t=zoom*zoom*(3-2*zoom);
 camera.position.lerpVectors(player,target,t);
 camera.rotation.set(pitch,yaw,0,'YXZ');camera.quaternion.slerp(rotation,t);
 if(slide){
  const p=clamp((now-slide.start)/slide.duration,0,1);
  const ease=p*p*(3-2*p);
  camera.position.lerpVectors(slide.from,target,ease);
  camera.quaternion.slerpQuaternions(slide.orientation,rotation,ease);
  if(p===1)slide=null;
 }
 const close=2*Math.atan(.765/(1.45*Math.min(1,camera.aspect)))*180/Math.PI;
 camera.fov=T.MathUtils.lerp(61,close,t);camera.updateProjectionMatrix();
 update(now);
 camera.updateMatrixWorld();
 const hover=selected||drag||solvedAt!==null?null:hovered();
 for(const link of links)link.update();
 renderer.render(scene,camera);
 canvas.style.cursor=hover?'pointer':'default';
 hint.style.opacity=hover===active&&index<5&&!introduced.has(index)?'1':'0';
}
requestAnimationFrame(frame);
