import * as T from './vendor/three.module.js';
import {toon,Glows} from './look.js';
import {bodyBoxes} from './body-pose.js';

// Foxfire's fox: a cel-shaded kitsune with an ink outline, a big expressive
// head, a fluffy white-tipped brush and a teal scarf that streams in the wind.
// A skeleton drives every part: the keyboard gait and camera tracking use the
// same joints, so limbs stretch between joints and the torso follows the hips
// and shoulders. The nose points down the trail (-Z); the brush trails to +Z.

const hex=h=>new T.Color(h);
const C={
 fur:hex('#f0612a'),furDeep:hex('#c7421c'),furLight:hex('#ff9449'),
 cream:hex('#fff4e4'),creamShade:hex('#f3d9c2'),sock:hex('#302538'),tip:hex('#2a1e2c'),
 inner:hex('#ffc6a6'),eye:hex('#1a1320'),scarf:hex('#17aaa3'),scarfDeep:hex('#0b6a75'),gold:hex('#ffc65a')
};
const clamp=T.MathUtils.clamp,up=new T.Vector3(0,1,0);
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a.clone().lerp(b,clamp(t,0,1));

// ---------------------------------------------------------------- geometry
function deform(g,fn){const p=g.attributes.position,v=new T.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);fn(v);p.setXYZ(i,v.x,v.y,v.z);}return g;}
// Smooth normals that also agree across UV seams and poles, so the ink
// outline, which pushes each vertex along its normal, never cracks.
function weld(g){
 g.computeVertexNormals();
 const p=g.attributes.position,n=g.attributes.normal,groups=new Map(),v=new T.Vector3();
 for(let i=0;i<p.count;i++){
  const key=Math.round(p.getX(i)*2e3)+','+Math.round(p.getY(i)*2e3)+','+Math.round(p.getZ(i)*2e3);
  let list=groups.get(key);if(!list)groups.set(key,list=[]);list.push(i);
 }
 for(const list of groups.values()){
  if(list.length<2)continue;v.set(0,0,0);
  for(const i of list){v.x+=n.getX(i);v.y+=n.getY(i);v.z+=n.getZ(i);}
  v.normalize();for(const i of list)n.setXYZ(i,v.x,v.y,v.z);
 }
 return g;
}
function paint(g,fn){
 const p=g.attributes.position,n=g.attributes.normal,out=new Float32Array(p.count*3),v=new T.Vector3(),m=new T.Vector3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);m.fromBufferAttribute(n,i);const c=fn(v,m);out[i*3]=c.r;out[i*3+1]=c.g;out[i*3+2]=c.b;}
 g.setAttribute('color',new T.BufferAttribute(out,3));return g;
}
const solid=color=>()=>color;
function merge(list){
 let count=0;const index=[];
 for(const g of list){const n=g.attributes.position.count,idx=g.index?g.index.array:Array.from({length:n},(_,i)=>i);for(const i of idx)index.push(i+count);count+=n;}
 const out=new T.BufferGeometry();
 for(const name of ['position','normal','color']){
  const data=new Float32Array(count*3);let offset=0;
  for(const g of list){data.set(g.attributes[name].array,offset);offset+=g.attributes[name].array.length;}
  out.setAttribute(name,new T.BufferAttribute(data,3));
 }
 out.setIndex(index);return out;
}
// three r169 drops half of a segmented cone's faces, so cones are cylinders with a pinpoint top.
const cone=(radius,height,radial,rows)=>new T.CylinderGeometry(1e-4,radius,height,radial,rows);
const lathe=(profile,segments)=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments);
const ball=(sx,sy,sz,x=0,y=0,z=0,detail=14)=>{const g=new T.SphereGeometry(1,detail,Math.round(detail*.75));g.scale(sx,sy,sz);g.translate(x,y,z);return g;};

function headGeometry(){
 const skull=ball(1,1,1,0,0,0,30);
 deform(skull,v=>{
  v.set(v.x*.24,v.y*.215+.03,v.z*.235+.01);
  // Fuller cheeks below the eyes.
  v.x*=1+.16*smooth(.02,-.13,v.y)*smooth(.16,-.08,v.z);
 });
 paint(weld(skull),v=>{
  // White cheeks start just under the eyes and wrap toward the jaw.
  const mask=smooth(.012,-.03,v.y+.035*smooth(-.2,.05,v.z))*smooth(.09,-.04,v.z);
  return mix(mix(C.fur,C.furDeep,smooth(.02,.22,v.z)*.55),C.cream,mask);
 });
 // Muzzle: orange bridge, cream jaw and a dark nose.
 const muzzle=lathe([[.001,0],[.112,0],[.127,.05],[.116,.13],[.088,.2],[.057,.255],[.028,.29],[.001,.305]],18);
 paint(weld(muzzle),v=>mix(C.cream,C.fur,smooth(-.012,.03,v.z)));
 muzzle.rotateX(-Math.PI/2);muzzle.scale(1,.8,1);muzzle.rotateX(-.08);muzzle.translate(0,-.05,-.13);
 const nose=paint(weld(ball(.04,.029,.032,0,-.069,-.43,12)),solid(C.tip));
 const parts=[skull,muzzle,nose];
 for(const s of [-1,1]){
  // Two layered cheek tufts sweep outward and down.
  for(const [x,y,z,len,rad,tilt] of [[.2,-.06,-.02,.13,.085,.45],[.17,-.125,.01,.1,.07,.9]]){
   const tuft=cone(rad,len,12,3);tuft.translate(0,len/2,0);
   tuft.rotateZ(-s*(Math.PI/2+tilt));tuft.rotateY(s*.35);tuft.translate(s*x,y,z);
   parts.push(paint(weld(tuft),v=>mix(C.creamShade,C.cream,smooth(.0,-.09,v.y))));
  }
  // Big dark eyes set into the face plane.
  const eye=ball(.047,.06,.03,0,0,0,14);eye.rotateZ(s*.3);eye.rotateY(-s*.47);eye.translate(s*.108,.045,-.198);
  parts.push(paint(weld(eye),solid(C.eye)));
 }
 return merge(parts);
}
function sparkleGeometry(){
 const parts=[];
 for(const s of [-1,1]){const g=new T.SphereGeometry(.0135,8,6);g.translate(s*.122,.072,-.222);parts.push(g);const h=new T.SphereGeometry(.006,6,4);h.translate(s*.1,.028,-.226);parts.push(h);}
 for(const g of parts)paint(weld(g),solid(C.cream));
 return merge(parts);
}
function earGeometry(){
 const g=cone(.118,.34,14,5);g.translate(0,.17,0);
 deform(g,v=>{v.z*=.5;v.x*=1-.12*smooth(.05,.3,v.y);});
 return paint(weld(g),(v,n)=>{
  const tip=smooth(.2,.255,v.y),inner=smooth(-.25,-.7,n.z)*(1-smooth(.17,.23,v.y))*(1-smooth(.055,.085,Math.abs(v.x)));
  return mix(mix(C.fur,C.inner,inner),C.tip,tip);
 });
}
function torsoGeometry(){
 const body=lathe([[.001,-.19],[.12,-.165],[.195,-.09],[.215,.03],[.19,.17],[.2,.29],[.245,.41],[.272,.5],[.255,.585],[.195,.65],[.11,.705],[.001,.725]],22);
 deform(body,v=>{v.z=v.z*.8-.03*smooth(.3,.55,v.y);});
 paint(weld(body),v=>{
  // A cream bib on the chest and throat, warmer orange on the belly.
  const front=smooth(.03,.13,-v.z),bib=front*(1-smooth(.07+.1*smooth(.25,.6,v.y),.15+.1*smooth(.25,.6,v.y),Math.abs(v.x)))*smooth(.22,.36,v.y);
  const belly=front*(1-smooth(.08,.16,Math.abs(v.x)))*smooth(.3,.05,v.y)*.65;
  const back=smooth(.08,.2,v.z)*smooth(.45,.05,v.y)*.45;
  return mix(mix(mix(C.fur,C.furDeep,back),C.furLight,belly),C.cream,bib);
 });
 // The scarf wraps the neck, dipping in front, with a knot at the back.
 const scarf=new T.TorusGeometry(.19,.056,10,28);scarf.rotateX(Math.PI/2);scarf.scale(1,1,.86);scarf.rotateX(-.28);scarf.translate(0,.625,-.012);
 paint(weld(scarf),(v,n)=>mix(C.scarf,C.scarfDeep,smooth(.25,-.8,n.y)));
 const knot=paint(weld(ball(.075,.062,.055,0,.6,.19,12)),(v,n)=>mix(C.scarf,C.scarfDeep,smooth(.2,-.8,n.y)));
 const bell=paint(weld(ball(.04,.04,.04,0,.545,-.225,12)),(v,n)=>mix(C.gold,hex('#b9812c'),smooth(.2,-.7,n.y)));
 return merge([body,scarf,knot,bell]);
}
function neckGeometry(){
 const g=new T.CylinderGeometry(.105,.125,1,14,2);g.translate(0,.5,0);
 return paint(weld(g),v=>mix(C.fur,C.cream,smooth(.0,-.07,v.z)));
}
// Limbs are built one unit long along +Y and stretched between two joints.
function limbGeometry(r0,r1,sock=0){
 const g=new T.CylinderGeometry(r1,r0,1.1,12,5);g.translate(0,.5,0);
 return paint(weld(g),v=>sock?mix(C.fur,C.sock,smooth(sock,sock+.14,v.y)):C.fur);
}
function tailGeometry(){
 const g=lathe([[.001,0],[.075,.03],[.1,.12],[.142,.26],[.188,.42],[.222,.6],[.234,.76],[.222,.9],[.186,1.02],[.13,1.13],[.07,1.22],[.001,1.29]],20);
 g.rotateX(Math.PI/2);
 const bend=v=>{const t=clamp(v.z/1.29,0,1);return [.06*t*t,.3*t*t];};
 deform(g,v=>{
  const t=clamp(v.z/1.29,0,1),a=Math.atan2(v.y,v.x),f=1+.08*Math.sin(a*6+v.z*8)*smooth(.08,.35,t);
  v.x*=f;v.y*=f;const [bx,by]=bend(v);v.x+=bx;v.y+=by;
 });
 return paint(weld(g),v=>{
  const [bx,by]=bend(v),a=Math.atan2(v.y-by,v.x-bx),t=v.z/1.29;
  const tip=smooth(.96,1.02,v.z+.045*Math.sin(a*5));
  return mix(mix(C.furDeep,mix(C.fur,C.furLight,smooth(.3,.7,t)*.6),smooth(0,.3,t)),C.cream,tip);
 });
}

let cache;
function geometries(){
 return cache??={
  head:headGeometry(),sparkle:sparkleGeometry(),ear:earGeometry(),torso:torsoGeometry(),neck:neckGeometry(),tail:tailGeometry(),
  upperArm:limbGeometry(.098,.074),lowerArm:limbGeometry(.074,.058,.6),
  thigh:limbGeometry(.14,.1),shin:limbGeometry(.096,.064,.5),
  hand:paint(weld(ball(.074,.7,.064,0,.42,0,12)),solid(C.sock)),
  foot:paint(weld(ball(.072,.056,.142,0,-.018,-.075,14)),(v,n)=>mix(C.sock,hex('#463a52'),smooth(.2,.9,n.y)*.6)),
  elbow:paint(weld(ball(.076,.076,.076,0,0,0,12)),solid(C.fur)),shoulder:paint(weld(ball(.105,.105,.105,0,0,0,12)),solid(C.fur)),
  knee:paint(weld(ball(.098,.098,.098,0,0,0,12)),solid(C.fur))
 };
}

// ---------------------------------------------------------------- materials
let furMaterial,inkMaterial,sparkMaterial,ribbonMaterial;
const fur=()=>furMaterial??=toon({rim:.6,rimColor:'#ffcf9e',flat:false,bands:[150,206,255]});
// Inverted-hull outline: back faces pushed out along the normal by a fixed
// number of pixels, whatever the distance.
function ink(){
 if(inkMaterial)return inkMaterial;
 const m=new T.MeshBasicMaterial({color:'#1b1222',side:T.BackSide});
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
   #ifdef USE_SKINNING
    vec3 inkNormal=objectNormal;
   #else
    vec3 inkNormal=normal;
   #endif
   vec4 mvPosition=modelViewMatrix*vec4(transformed,1.0);
   mvPosition.xyz+=normalize(normalMatrix*inkNormal)*.0036*clamp(-mvPosition.z,1.5,26.0);
   gl_Position=projectionMatrix*mvPosition;`);
 };
 m.customProgramCacheKey=()=>'foxfire-ink';
 return inkMaterial=m;
}
function part(parent,geometry,{skinned=false,cast=true}={}){
 const mesh=skinned?new T.SkinnedMesh(geometry,fur()):new T.Mesh(geometry,fur());
 // The shadow map is far coarser than the fox, so it casts shadows but never
 // receives them; self-shadowing would stripe the ears and tufts.
 mesh.castShadow=cast;mesh.receiveShadow=false;parent.add(mesh);return mesh;
}
function outline(mesh){
 const line=mesh.isSkinnedMesh?new T.SkinnedMesh(mesh.geometry,ink()):new T.Mesh(mesh.geometry,ink());
 if(mesh.isSkinnedMesh){line.bind(mesh.skeleton,mesh.bindMatrix);line.frustumCulled=false;}
 line.raycast=()=>{};mesh.add(line);return mesh;
}

// ---------------------------------------------------------------- scarf
// Each scarf tail is a ribbon simulated as a chain of points in world space:
// gravity pulls it down, the run's headwind streams it back and a flutter
// ripples along it.
class ScarfTail{
 constructor(parent,length,width,phase,drift=0,count=9){
  this.drift=drift;this.n=count+1;this.segment=length/count;this.width=width;this.phase=phase;
  this.points=Array.from({length:this.n},()=>new T.Vector3());this.old=this.points.map(()=>new T.Vector3());this.velocity=this.points.map(()=>new T.Vector3());
  this.d=new T.Vector3();this.side=new T.Vector3();this.q=new T.Quaternion();
  const g=new T.BufferGeometry(),colors=new Float32Array(this.n*6),index=[];
  for(let i=0;i<this.n;i++){
   const k=i/(this.n-1),c=k>.8&&k<.9?C.gold:mix(C.scarf,C.scarfDeep,k*.45);
   colors.set([c.r,c.g,c.b,c.r,c.g,c.b],i*6);
   if(i<this.n-1)index.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
  }
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.n*6),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('color',new T.BufferAttribute(colors,3));g.setIndex(index);
  this.geometry=g;
  this.mesh=new T.Mesh(g,ribbonMaterial??=toon({rim:.35,rimColor:'#9ffff0',flat:false,side:T.DoubleSide,bands:[150,206,255]}));
  this.mesh.castShadow=true;this.mesh.frustumCulled=false;parent.add(this.mesh);
  this.ready=false;
 }
 reset(){this.ready=false;}
 place(anchor){
  for(let i=0;i<this.n;i++){this.points[i].set(anchor.x,anchor.y-i*this.segment*.5,anchor.z+i*this.segment*.85);this.velocity[i].set(0,0,0);}
  this.ready=true;
 }
 step(anchor,dt,time,wind){
  if(!this.ready)this.place(anchor);
  const h=Math.min(dt,1/30);
  if(h>0){
   this.points[0].copy(anchor);
   for(let i=1;i<this.n;i++){
    const p=this.points[i],v=this.velocity[i],k=i/(this.n-1),wave=time*10.5+this.phase-i*.85;
    v.x+=(Math.sin(wave)*(2.4+wind*.4)*k+this.drift)*h;
    v.y+=(-7.8+Math.sin(wave*1.17+.6)*(2.2+wind*.5)*k)*h;
    v.z+=wind*1.55*h;
    v.multiplyScalar(Math.exp(-h*3.6));
    this.old[i].copy(p);p.addScaledVector(v,h);
   }
   for(let pass=0;pass<3;pass++)for(let i=1;i<this.n;i++){
    const a=this.points[i-1],b=this.points[i];this.d.subVectors(b,a);
    b.copy(a).addScaledVector(this.d,this.segment/(this.d.length()||1e-4));
   }
   for(let i=1;i<this.n;i++)this.velocity[i].subVectors(this.points[i],this.old[i]).multiplyScalar(1/h);
  }
  const pos=this.geometry.attributes.position.array;
  for(let i=0;i<this.n;i++){
   const k=i/(this.n-1),a=this.points[Math.max(0,i-1)],b=this.points[Math.min(this.n-1,i+1)];
   this.d.subVectors(b,a).normalize();this.side.crossVectors(this.d,up);
   if(this.side.lengthSq()<1e-4)this.side.set(1,0,0);this.side.normalize();
   this.side.applyQuaternion(this.q.setFromAxisAngle(this.d,.55*k*Math.sin(time*8+this.phase-i*.7)));
   const w=this.width*(1-.3*k)*.5,p=this.points[i];
   pos[i*6]=p.x-this.side.x*w;pos[i*6+1]=p.y-this.side.y*w;pos[i*6+2]=p.z-this.side.z*w;
   pos[i*6+3]=p.x+this.side.x*w;pos[i*6+4]=p.y+this.side.y*w;pos[i*6+5]=p.z+this.side.z*w;
  }
  this.geometry.attributes.position.needsUpdate=true;this.geometry.computeVertexNormals();
 }
}

// ---------------------------------------------------------------- the fox
export class Fox{
 constructor(group){
  const G=geometries();
  this.root=new T.Group();group.add(this.root);outline(part(this.root,G.torso));
  this.neck=outline(part(group,G.neck));
  this.head=new T.Group();group.add(this.head);outline(part(this.head,G.head));
  const sparkle=new T.Mesh(G.sparkle,sparkMaterial??=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));this.head.add(sparkle);
  this.ears=[-1,1].map(s=>{const pivot=new T.Group();pivot.position.set(s*.138,.175,.035);this.head.add(pivot);const ear=outline(part(pivot,G.ear));ear.rotation.y=-s*.15;pivot.userData.side=s;return pivot;});
  this.brush=new T.Group();group.add(this.brush);this.bones=this.tailModel(G.tail);
  this.limbs=[[true,1],[true,-1],[false,1],[false,-1]].map(([arm,side])=>{
   const upper=outline(part(group,arm?G.upperArm:G.thigh)),lower=outline(part(group,arm?G.lowerArm:G.shin));
   const paw=outline(part(group,arm?G.hand:G.foot)),joint=outline(part(group,arm?G.elbow:G.knee)),cap=arm?outline(part(group,G.shoulder)):null;
   const ids=arm?(side>0?[11,13,15,19]:[12,14,16,20]):(side>0?[23,25,27,31]:[24,26,28,32]);
   return {ids,arm,upper,lower,paw,joint,cap};
  });
  this.shadowPaws=this.limbs.filter(limb=>!limb.arm).map(limb=>limb.paw);
  this.scarf=[new ScarfTail(group,.9,.14,0,2.2),new ScarfTail(group,.72,.12,2.1,-1.6)];
  this.anchors=[new T.Vector3(.07,.6,.2),new T.Vector3(-.05,.585,.2)];this.anchor=new T.Vector3();
  this.shoulders=new T.Vector3();this.across=new T.Vector3();this.rise=new T.Vector3();this.behind=new T.Vector3();
  this.axis=new T.Vector3();this.basis=new T.Matrix4();this.reset();
 }
 tailModel(geometry){
  const mesh=part(this.brush,geometry,{skinned:true}),positions=geometry.getAttribute('position');
  if(!geometry.getAttribute('skinIndex')){
   const weights=[],indices=[];
   for(let i=0;i<positions.count;i++){
    const along=clamp(positions.getZ(i)/.52,0,2),bone=Math.min(1,Math.floor(along));
    indices.push(bone,bone+1,0,0);weights.push(1-(along-bone),along-bone,0,0);
   }
   geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  }
  const bones=[new T.Bone(),new T.Bone(),new T.Bone()];mesh.add(bones[0]);
  for(let i=1;i<3;i++){bones[i-1].add(bones[i]);bones[i].position.z=.52;}
  mesh.bind(new T.Skeleton(bones));mesh.frustumCulled=false;outline(mesh);
  const anchor=new T.Object3D();anchor.position.set(.06,.3,.25);bones[2].add(anchor);bones.tip=anchor;return bones;
 }
 reset(){this.lastX=null;this.lag=0;this.tipLag=0;this.earFold=0;this.scarf?.forEach(tail=>tail.reset());}
 segment(mesh,a,b){
  mesh.position.copy(a);this.axis.subVectors(b,a);
  const length=this.axis.length();mesh.scale.y=Math.max(length,.001);
  mesh.quaternion.setFromUnitVectors(up,this.axis.multiplyScalar(1/(length||1)));
 }
 update(pose,dt){
  const j=pose.joints,frame=clamp(dt,0,.05);
  this.root.position.copy(j[23]).lerp(j[24],.5);
  // The fox always runs away from the viewer, the way the player faces the
  // screen. Keyboard poses place joint 11 on the fox's right. A webcam sees the
  // player's own left side (11, 7) on the fox's left, so tracked poses swap them.
  const tracked=Number.isFinite(pose.timestamp),[right,left,rightEar,leftEar]=tracked?[12,11,8,7]:[11,12,7,8];
  this.shoulders.copy(j[right]).lerp(j[left],.5);this.rise.subVectors(this.shoulders,this.root.position);
  const torsoLength=this.rise.length(),shoulderWidth=this.across.subVectors(j[right],j[left]).length();
  this.rise.normalize();this.across.normalize();this.behind.crossVectors(this.across,this.rise);
  if(this.behind.lengthSq()>.001){
   this.behind.normalize();this.across.crossVectors(this.rise,this.behind).normalize();
   this.root.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.across,this.rise,this.behind));
  }
  this.root.scale.set(clamp(shoulderWidth/.58,.75,1.25),clamp(torsoLength/.59,.48,1.52),clamp(shoulderWidth/.58,.8,1.15));
  this.head.position.copy(j.head);this.head.position.y-=.03;
  this.segment(this.neck,this.shoulders,this.head.position);
  const step=clamp((j[27].z-j[28].z)/.76,-1,1),lift=pose.lift||0,hx=this.root.position.x;
  const tall=clamp((j.head.y-Math.min(j[27].y,j[28].y)-.86)/.93,0,1);
  const vx=frame&&this.lastX!==null?clamp((hx-this.lastX)/frame,-6,6):0;this.lastX=hx;
  // Only the ears and brush have momentum. All four limbs retarget immediately.
  this.lag+=(step*.22-vx*.090-this.lag)*(1-Math.exp(-frame*8.4));
  this.tipLag+=(this.lag-this.tipLag)*(1-Math.exp(-frame*5.2));
  this.earFold+=((1-tall)*.6+lift*.14-this.earFold)*(1-Math.exp(-frame*12));
  this.head.quaternion.copy(this.root.quaternion);
  if(tracked&&j[0]&&j[rightEar]&&j[leftEar]){
   const dx=j[rightEar].x-j[leftEar].x,dz=j[rightEar].z-j[leftEar].z;
   if(Math.hypot(dx,dz)>.025){
    const yaw=Math.atan2(-dz,dx),torsoYaw=Math.atan2(this.behind.x,this.behind.z);
    this.head.rotateY(clamp(Math.atan2(Math.sin(yaw-torsoYaw),Math.cos(yaw-torsoYaw)),-1.05,1.05));
    this.head.rotateZ(clamp(Math.atan2(j[rightEar].y-j[leftEar].y,Math.hypot(dx,dz))-.85*Math.asin(clamp(this.across.y,-1,1)),-.48,.48));
   }
  }else if(!tracked)this.head.rotateY(.3+step*.045);
  this.head.rotateX(.02+(1-tall)*.06);
  this.ears.forEach(ear=>{const s=ear.userData.side;ear.rotation.set(-.08+this.earFold-s*step*.05,0,-s*(.26+step*s*.03-this.lag*.4));});
  this.brush.position.set(.055,.03,.16).applyQuaternion(this.root.quaternion).add(this.root.position);
  this.brush.quaternion.copy(this.root.quaternion);this.brush.rotateY(.72+this.lag*.75);
  this.brush.rotateX(-.22-lift*.13+(1-tall)*.22);this.brush.scale.setScalar(.92);
  this.bones[1].rotation.y=this.lag*.65;this.bones[2].rotation.y=this.tipLag*.71;this.bones[2].rotation.x=step*.092-.08;
  for(const {ids,upper,lower,paw,arm,joint,cap} of this.limbs){
   const [start,hinge,end,tip]=ids;
   this.segment(upper,j[start],j[hinge]);this.segment(lower,j[hinge],j[end]);joint.position.copy(j[hinge]);cap?.position.copy(j[start]);
   if(arm){this.segment(paw,j[end],j[tip]);continue;}
   paw.position.copy(j[end]);this.axis.subVectors(j[tip],j[end]);
   const planar=Math.hypot(this.axis.x,this.axis.z);
   paw.rotation.set(Math.atan2(this.axis.y,planar||.001),Math.atan2(-this.axis.x,-this.axis.z),0,'YXZ');
   paw.scale.z=clamp(this.axis.length()/.21,.62,1.6);
  }
 }
 // Runs after the fox's world matrices are current.
 updateScarf(dt,time,wind){
  this.scarf.forEach((tail,i)=>tail.step(this.root.localToWorld(this.anchor.copy(this.anchors[i])),dt,time,wind));
 }
}

// The playable fox. Its tracked skeleton drives the figure, and the
// collision boxes always come from the unanimated pose. The tail carries a
// foxfire flame that brightens with the run's streak.
export class FoxAvatar{
 constructor(scene){
  this.group=new T.Group();this.group.visible=false;scene.add(this.group);
  this.fox=new Fox(this.group);this.shadowPaws=this.fox.shadowPaws;
  this.flame=new Glows(3,{dynamic:true});this.flame.points.renderOrder=3;scene.add(this.flame.points);
  this.hitboxes=new T.Group();this.hitboxes.visible=false;this.group.add(this.hitboxes);
  const wire=new T.MeshBasicMaterial({color:0xacee6c,wireframe:true,depthTest:false});
  this.outlines=Array.from({length:17},()=>{const m=new T.Mesh(new T.BoxGeometry(),wire);this.hitboxes.add(m);return m;});
  this.tip=new T.Vector3();this.fire=0;this.time=0;this.wind=8;
 }
 resetMotion(){this.fox.reset();}
 tailTip(){return this.fox.bones.tip.getWorldPosition(this.tip);}
 update(pose,collisionPose=pose,dt=0){
  this.fox.update(pose,dt);this.time+=dt;
  this.group.updateMatrixWorld(true);
  this.fox.updateScarf(dt,this.time,this.wind);
  const tip=this.tailTip(),visible=this.group.visible,f=this.fire,t=this.time;
  const flick=1+.12*Math.sin(t*17)+.08*Math.sin(t*29+1.3);
  this.flame.set(0,tip.x,tip.y,tip.z,(.55+f*.6)*flick,'#4ff0dc',visible?.55+f*.35:0);
  this.flame.set(1,tip.x,tip.y+.05,tip.z,(.2+f*.14)*flick,'#f2fffb',visible?.75:0);
  this.flame.set(2,tip.x,tip.y+.14+f*.08,tip.z+.04,(.2+f*.3)*(2-flick),'#9ffff0',visible?.4+f*.3:0);
  this.flame.commit(3);
  const boxes=bodyBoxes(collisionPose);
  if(this.hitboxes.visible)boxes.forEach((b,i)=>{const m=this.outlines[i];m.position.copy(b.min).add(b.max).multiplyScalar(.5);m.scale.copy(b.max).sub(b.min);});
  return boxes;
 }
}
