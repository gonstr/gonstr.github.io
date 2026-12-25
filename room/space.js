import * as T from 'three';
import {sequence} from './puzzles.mjs';

export const scene=new T.Scene();
scene.background=new T.Color(0x02050b);
const flat=color=>new T.MeshBasicMaterial({color});
function group(parent,x,y,z,yaw=0){
 const obj=new T.Group();
 obj.position.set(x,y,z);
 obj.rotation.y=yaw;
 parent.add(obj);
 return obj;
}
const quad=new T.PlaneGeometry(1,1);
function plane(parent,mat,x,y,z,w,h){
 const o=new T.Mesh(quad,mat);
 o.position.set(x,y,z);
 o.scale.set(w,h,1);
 parent.add(o);
 return o;
}
function texture(size,draw){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 draw?.(canvas.getContext('2d'),size);
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 map.anisotropy=4;
 return map;
}
const mist=texture(256,(c,n)=>{
 const g=c.createRadialGradient(128,128,0,128,128,128);
 for(const [stop,a] of [[0,1],[.28,.61],[.68,.12],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+a+')');
 c.fillStyle=g;c.fillRect(0,0,n,n);
});
function luminous(map,color,opacity){
 return new T.MeshBasicMaterial({map,color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
}
// All puzzle and circuit ink shares a plane and a maximum blend. Drawing
// the same stroke twice at a junction cannot make it brighter.
const inkDepth=.002;
function ink(map,opacity){
 const material=new T.MeshBasicMaterial({
  map,opacity,transparent:true,depthWrite:false,premultipliedAlpha:true,
  blending:T.CustomBlending,blendEquation:T.MaxEquation,
  blendSrc:T.OneFactor,blendDst:T.OneFactor
 });
 // MAX compares against the wall itself. Restore the wall contribution
 // to the glow so faint strokes remain legible without summing overlaps.
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', `
   #include <premultiplied_alpha_fragment>
   gl_FragColor.rgb += vec3(8.,19.,39.)/255. * smoothstep(0.,.045,gl_FragColor.a);
  `);
 };
 return material;
}
const north=group(scene,0,0,-3.6),south=group(scene,0,0,3.6,Math.PI);
const west=group(scene,-6,0,0,Math.PI/2),east=group(scene,6,0,0,-Math.PI/2);
const side=flat(0x060d1c),ceiling=flat(0x040913);
// Distance to the nearest edge defines a single stroke, including corners.
// World coordinates keep adjoining wall sections and floor lines in register.
function surface(color,fragment){
 return new T.ShaderMaterial({
  uniforms:{base:{value:new T.Color(color)}},
  vertexShader:`
   varying vec3 world;
   varying vec2 local;
   void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    world=p.xyz;local=uv-.5;
    gl_Position=projectionMatrix*viewMatrix*p;
   }`,
  fragmentShader:`
   varying vec3 world;
   varying vec2 local;
   uniform vec3 base;
   const vec3 rim=vec3(.063,.61,.91);
   float stroke(float d,float radius){
    float aa=max(.00001,fwidth(d)*.55);
    return clamp(.5+(radius-d)/(2.*aa),0.,1.);
   }
   vec3 neon(vec3 tint,float d,float radius){
    return tint*max(stroke(d,radius),.15*exp(-d*42.));
   }
   void main(){
    vec3 color=base;
    ${fragment}
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
   }`
 });
}
const topEdge=`
 color=max(color,neon(vec3(.021,.13,.21),3.8-world.y,.018));
`;
const wall=surface(0x081327,topEdge+`
 color=max(color,neon(vec3(.037,.235,.37),6.-12.*abs(local.x),.019));
`);
const endWall=surface(0x060d1c,topEdge);
const grid=`
 vec2 grid=abs(fract(world.xz+.5)-.5);
 float lines=max(stroke(grid.x,.0035),stroke(grid.y,.0035));
 color=mix(color,vec3(.0065,.029,.069),lines);
`;
const floor=surface(0x050c1b,grid+`
 vec2 edge=(.5-abs(local))*vec2(12.,7.2);
 color=max(color,neon(rim,min(edge.x,edge.y),.032));
`);
// The floor owns the entire threshold. Only the jambs and lintel live on the wall.
function shell(parent,entrance,across){
 const frame=surface(0x060d1c,topEdge+`
  vec2 edge=vec2(abs(${across})-1.,world.y-2.9);
  color=max(color,neon(rim,length(max(edge,0.)),.026));
 `);
 for(const s of [-1,1]){
  plane(entrance,frame,s*2.3,1.9,0,2.6,3.8);
  plane(parent,wall,0,1.9,s*3.6,12,3.8).rotation.y=s>0?Math.PI:0;
 }
 plane(entrance,frame,0,3.35,0,2,.9);
 plane(parent,endWall,6,1.9,0,7.2,3.8).rotation.y=-Math.PI/2;
 plane(parent,ceiling,0,3.8,0,12,7.2).rotation.x=Math.PI/2;
 plane(parent,floor,0,0,0,12,7.2).rotation.x=-Math.PI/2;
}
shell(scene,west,'world.z');

function panel(parent,x){
 const g=group(parent,x,1.62,0);
 const glow=plane(g,luminous(mist,0x0078c4,0),0,0,.001,3.45,3.45);
 const map=texture(768),c=map.image.getContext('2d');
 const face=plane(g,ink(map,0),0,0,inkDepth,1.42,1.42);

 // A mirrored copy below eye level shows through the floor only.
 const reflection=plane(g,luminous(map,0x76aacc,0),0,-3.24,0,1.42,1.42);
 reflection.scale.y*=-1;
 reflection.material.side=T.DoubleSide;
 reflection.material.depthTest=false;
 reflection.renderOrder=1;
 function paint(draw,finish){
  c.clearRect(0,0,768,768);
  c.save();
  c.shadowBlur=15;c.shadowColor=finish?'#4dfebfac':'#00c4ffcc';
  draw(c);
  c.restore();
  map.needsUpdate=true;
 }
 function light(power){
  face.material.opacity=power||dormantOpacity;
  glow.material.opacity=power===1 ? .26 : power*.1;
  reflection.material.opacity=.13*power;
 }
 return {face,paint,light};
}

// Keep the frame on the wall as the door slides away.

const slab=group(west,0,0,-.001);
plane(slab,side,0,1.45,0,2,2.9);
export const panels=[north,south].flatMap(g=>[-4,-2,0,2,4].map(x=>panel(g,x)));

// Attach to the longest continuous span on the outer column of each grid.
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function terminal(i,x,side){

 const {cols,rows,cells}=sequence[i];
 const column=side===1?cols-1:0;
 let longest=0,run=0,mid=0;
 for(let y=0;y<rows;y++){
  run=cells.has(y*cols+column)?run+1:0;
  if(run>longest){
   longest=run;
   mid=y+1-run/2;
  }
 }
 // Convert the grid centre and scale used in Board.draw to wall coordinates.
 const unit=544/Math.max(cols,rows);
 return [x+side*cols*unit*scale/2,1.62+(13+(rows/2-mid)*unit)*scale];
}
// Use the same stroke, glow and additive blend as the board outlines.
const scale=1.42/768;
const dormantOpacity=.24;
function strokeMap(color,glow){
 return texture(64,c=>{
  c.shadowBlur=15;
  c.shadowColor=glow;
  c.fillStyle=color;
  c.fillRect(-32,29,128,6);
 });
}
const idleStroke=strokeMap('#59d6ff','#00c4ffcc');
const mintStroke=strokeMap('#78e8bc','#4dfebfac');

// Share the two vertices at every bend. The miter bisects the angle so
// both the core and its halo stay continuous without doubling the light.
function ribbon(wall,points,material){
 const vertices=[],uv=[],indices=[],normals=[];
 for(let j=1;j<points.length;j++){
  const [x,y]=points[j-1],[a,b]=points[j];
  normals.push(new T.Vector2(y-b,a-x).normalize());
 }
 for(let j=0;j<points.length;j++){
  const [x,y]=points[j];
  const before=normals[j-1]??normals[0],after=normals[j]??before;
  const miter=before.clone().add(after).multiplyScalar(32*scale/(1+before.dot(after)));
  for(const side of [-1,1]){
   vertices.push(x+side*miter.x,y+side*miter.y,inkDepth);
   uv.push(.5,(side+1)/2);
  }
  const k=j*2;
  if(j)indices.push(k-2,k,k-1,k-1,k,k+1);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 wall.add(new T.Mesh(geometry,material));
}
function route(i,build){
 const material=ink(idleStroke,dormantOpacity);
 const runs=build();
 const duration=reduced||runs.length===1?180:380;
 for(const [wall,...points] of runs){
  // Meet the adjacent surface exactly at the room corner.
  if(points[0][0]===-6||points[0][0]===-3.6)points[0][0]+=inkDepth;
  if(points.at(-1)[0]===6||points.at(-1)[0]===3.6)points.at(-1)[0]-=inkDepth;
  ribbon(wall,points,material);
 }
 function power(){
  material.map=mintStroke;
  material.opacity=panels[i].face.material.opacity;
 }
 function update(){
  if(material.map===mintStroke)material.opacity=panels[i].face.material.opacity;
 }
 function reset(){
  material.map=idleStroke;
  material.opacity=dormantOpacity;
 }
 return {update,power,duration,reset};
}
function row(wall,first){
 return [-4,-2,0,2].map((x,j)=>route(first+j,()=>{
  const from=terminal(first+j,x,1),to=terminal(first+j+1,x+2,-1);
  const a=from[1],b=to[1],half=Math.abs(b-a)/2,mid=x+1;
  if(half>.025)return [[wall,from,[mid-half,a],[mid+half,b],to]];
  const y=(a+b)/2+(j%2===0 ? .16 : -.16);
  return [[wall,from,[mid-.15-Math.abs(y-a),a],[mid-.15,y],
   [mid+.15,y],[mid+.15+Math.abs(y-b),b],to]];
 }));
}
export const links=[
 ...row(north,0),
 route(4,()=>{
  const a=terminal(4,4,1),b=terminal(5,-4,-1);
  return [
   [north,a,[5.68-(2.22-a[1]),a[1]],[5.68,2.22],[6,2.22]],
   [east,[-3.6,2.22],[-2.5,2.22],[-2.14,2.58],[2.14,2.58],[2.5,2.22],[3.6,2.22]],
   [south,[-6,2.22],[-5.68,2.22],[-5.68+(2.22-b[1]),b[1]],b]
  ];
 }),
 ...row(south,5),
 route(9,()=>{
  const a=terminal(9,4,1);
  return [
   [south,a,[5.56-(a[1]-1.16),a[1]],[5.56,1.16],[6,1.16]],
   [west,[-3.6,1.16],[-2.1,1.16],[-1.64,1.62],[-1.013,1.62]]
  ];
 })
];
export function resetRoom(){
 panels.forEach(panel=>panel.light(0));
 links.forEach(link=>link.reset());

 slab.position.set(0,0,-.001);
}
resetRoom();

// A four metre approach meets a two metre wide cross passage at x = -11.
const passageFloor=surface(0x030711,grid+`
 float border=min(world.x+12.,max(1.-abs(world.z),-10.-world.x));
 color=max(color,neon(rim,border,.032));
`);
const passageWall=surface(0x030815,`
 // Both wall faces share the same distance to each vertical corner.
 float corner=length(vec2(world.x+10.,abs(world.z)-1.));
 color=max(color,neon(vec3(.037,.235,.37),corner,.019));
 color=max(color,neon(vec3(.021,.13,.21),2.9-world.y,.018));
`);
function passage(x,width,length){
 plane(scene,passageFloor,x,0,0,width,length).rotation.x=-Math.PI/2;
 plane(scene,ceiling,x,2.9,0,width,length).rotation.x=Math.PI/2;
}
passage(-8,4,2);
passage(-11,2,12);
plane(scene,passageWall,-12,1.45,0,12,2.9).rotation.y=Math.PI/2;
for(const s of [-1,1]){
 plane(scene,passageWall,-8,1.45,s,4,2.9).rotation.y=s>0?Math.PI:0;
 plane(scene,passageWall,-10,1.45,s*3.5,5,2.9).rotation.y=-Math.PI/2;
 const room=group(scene,-11,0,s*12,-s*Math.PI/2);
 shell(room,group(room,-6,0,0,Math.PI/2),'world.x+11.');
}

// Overlap the walkable rectangles at the openings so the player can slide around corners.
export function walkable(x,z,unlocked){
 if(Math.abs(x)<=5.6&&Math.abs(z)<=3.15)return true;
 if(!unlocked)return false;
 const across=Math.abs(x+11),along=Math.abs(z);
 return (x>=-11.6&&x<=-5&&along<=.8) ||
        (across<=.8&&along<=7) ||
        (across<=3.15&&along>=6.4&&along<=17.6);
}

export function openDoor(t){

 slab.position.z=-.001-.04*Math.min(1,t*5);
 const slide=Math.max(0,(t-.2)/.8);
 slab.position.x=2.04*slide*slide*(3-2*slide);
}
