import * as T from 'three';
let audio,listener;
export function enable(camera){
 if(!window.AudioContext)return;
 if(!audio){
  listener=new T.AudioListener();
  camera.add(listener);audio=listener.context;
  startMusic();
 }
 if(audio.state==='suspended')audio.resume();
}
function note(freq){
 if(!audio)return;
 const t=audio.currentTime,g=audio.createGain(),o=audio.createOscillator();
 o.frequency.value=freq;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.07,t+.012);
 g.gain.exponentialRampToValueAtTime(.0001,t+.55);o.connect(g).connect(audio.destination);o.start();o.stop(t+.56);
}
export function cut(count,won){
 note(294+count*66);
 if(won){note(660);note(880)}
}
// A short contact click and a rising CRT whine, emitted at the new display.
export function wake(face){
 if(!audio)return;
 const source=new T.PositionalAudio(listener);
 face.parent.add(source);source.position.z=.25;
 source.setRefDistance(3);source.setRolloffFactor(.34);
 source.panner.panningModel='HRTF';
 const rate=audio.sampleRate;
 const buf=audio.createBuffer(1,Math.floor(rate*.89),rate);
 const data=buf.getChannelData(0);
 let phase=0;
 for(let i=0;i<data.length;i++){
  const t=i/rate,s=Math.max(0,t-.057);
  phase+=2*Math.PI*(1220-990*Math.exp(-s*9))/rate;
  const clack=(Math.random()-.5)*(.59*Math.exp(-t*185)+.35*Math.exp(-Math.abs(t-.052)*240));
  data[i]=clack+.14*Math.sin(phase)*Math.min(1,s*35)*Math.exp(-s*6)+.092*Math.sin(660*s)*Math.exp(-s*5);
 }
 source.setBuffer(buf);
 const pos=source.getWorldPosition(new T.Vector3());
 source.panner.setPosition(pos.x,pos.y,pos.z);
 source.play();
 source.source.addEventListener("ended",()=>{source.disconnect();source.removeFromParent()},{once:true});
}

// A separate bus keeps the spatial puzzle cues audible when music is off.
let music,muted=false;
export function setMuted(value){
 muted=value;
 if(music)music.gain.setTargetAtTime(muted?0:1,audio.currentTime,.04);
}
function startMusic(){
 music=audio.createGain();
 music.gain.value=muted?0:1;
 music.connect(audio.destination);
 const echo=audio.createDelay(2),feedback=audio.createGain();
 echo.delayTime.value=.81;feedback.gain.value=.31;
 echo.connect(feedback);feedback.connect(echo);feedback.connect(music);

 function voice(key,time,attack,release,level,pan,detune=0){
  const tone=audio.createOscillator(),gain=audio.createGain(),stereo=audio.createStereoPanner();
  tone.frequency.value=440*2**((key-69)/12);
  tone.detune.value=detune;
  stereo.pan.value=pan;
  gain.gain.setValueAtTime(0,time);
  gain.gain.linearRampToValueAtTime(level,time+attack);
  gain.gain.exponentialRampToValueAtTime(.00001,time+attack+release);
  tone.connect(gain).connect(stereo);
  stereo.connect(music);stereo.connect(echo);
  tone.start(time);tone.stop(time+attack+release+.05);
 }
 // Slow, overlapping chords under a longer repeating sequence of high notes.
 const chords=[[38,45,53,64],[34,41,50,57],[41,48,55,60],[36,43,50,64]];
 const motif=[69,72,67,65,64,69,67,62,65,72,69,64];
 let bar=0,next=audio.currentTime+.03;
 function schedule(){
  if(next<audio.currentTime)next=audio.currentTime+.03;
  while(next<audio.currentTime+2){
   const chord=chords[bar%chords.length];
   chord.forEach((key,i)=>{
    const gain=[.035,.017,.012,.006][i];
    const at=next+i*.32;
    voice(key,at,2.8,12,gain,-.36,-3);
    voice(key,at,3.2,12,gain,.36,3);
   });
   voice(motif[bar%motif.length],next+3.1,.13,6,.013,bar%2 ? .55 : -.55);
   if(bar%3!==1)voice(chord[2]+12,next+5.53,.3,5,.008,-.32);
   next+=8.1;bar++;
  }
 }
 schedule();
 setInterval(schedule,1000);
}

// A latch, a sliding motor and a soft stop, timed to the door animation.
export function door(){
 if(!audio)return;
 const rate=audio.sampleRate;
 const buffer=audio.createBuffer(1,Math.floor(rate*2.1),rate);
 const samples=buffer.getChannelData(0);
 let phase=0,noise=0;
 for(let i=0;i<samples.length;i++){
  const t=i/rate;
  const speed=Math.max(0,1-((t-1.26)/.56)**2);
  phase+=2*Math.PI*(52+55*speed)/rate;
  noise=.92*noise+.08*(Math.random()*2-1);
  const impact=t<1.82?t-.42:t-1.82;
  const knock=impact<0?0:Math.exp(-impact*22)*(.16*Math.sin(impact*470)+noise);
  samples[i]=knock+speed*(.052*Math.sin(phase)+.021*Math.sin(phase*2)+noise*.23);
 }
 const source=audio.createBufferSource();
 source.buffer=buffer;
 source.connect(audio.destination);
 source.start();
}
