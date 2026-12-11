import * as T from './vendor/three.module.js';
import {toon} from './look.js';
import {bodyBoxes} from './body-pose.js';

// One skeleton follows the camera landmarks or the keyboard stride.
// Each mesh is authored once, then fitted to the joints in world space.
const hex=h=>new T.Color(h);
const C={
 jacket:hex('#ff7024'), cuff:hex('#af4022'), skin:hex('#df8454'), leather:hex('#60312a'),
 navy:hex('#22335b'), cream:hex('#fff3cf'), teal:hex('#087d8a'), hair:hex('#321f28'),
 scarf:hex('#ffce17'), scarfDeep:hex('#ff8815'), gold:hex('#ffb837'), red:hex('#e43d27')
};
const clamp=T.MathUtils.clamp,up=new T.Vector3(0,1,0);
const mix=(a,b,t)=>a.clone().lerp(b,clamp(t,0,1));

// ---------------------------------------------------------------- geometry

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
const lathe=(profile,segments)=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),segments);
const ball=(sx,sy,sz,x=0,y=0,z=0,detail=14)=>{const g=new T.SphereGeometry(1,detail,Math.round(detail*.75));g.scale(sx,sy,sz);g.translate(x,y,z);return g;};


const piece=(g,color)=>paint(weld(g),solid(color));
function box(color,x,y,z,w,h,d,angle=0){
 const g=new T.BoxGeometry(w,h,d);
 g.rotateZ(angle);g.translate(x,y,z);return piece(g,color);
}
function headGeometry(){
 const head=[piece(ball(.224,.244,.212,0,-.027,-.033,22),C.skin)];
 // Rounded flight helmet with cream racing stripe, goggle strap and brass headphones.
 const shell=ball(.28,.269,.268,0,.054,.012,34);
 paint(weld(shell),v=>Math.abs(v.x)<.046?C.cream:C.teal);
 head.push(shell);
 const strap=new T.TorusGeometry(.276,.022,8,28);
 strap.rotateX(Math.PI/2);strap.translate(0,.07,.01);head.push(piece(strap,C.leather));
 for(const s of [-1,1]){
  head.push(piece(ball(.071,.116,.107,s*.26,-.022,0),C.leather));
  head.push(piece(ball(.04,.088,.087,s*.313,-.023,0),C.gold));
  head.push(piece(ball(.025,.058,.056,s*.339,-.023,0),C.teal));
  head.push(piece(ball(.116,.092,.05,s*.114,.123,-.23),C.gold));
  head.push(piece(ball(.095,.068,.05,s*.114,.123,-.247),C.navy));
  head.push(piece(ball(.023,.034,.014,s*.083,-.058,-.236),C.hair));
  for(let i=0;i<3;i++){
   const lock=ball(.085,.093,.092,s*(.04+i*.073),-.148+i*.008,.16-i*.021);
   head.push(piece(lock,C.hair));
  }
 }
 return merge(head);
}
function torsoGeometry(){
 const jacket=lathe([[.001,-.07],[.22,-.06],[.258,.025],[.226,.18],[.25,.32],[.29,.48],[.29,.56],[.21,.64],[.001,.68]],22);
 jacket.scale(1,1,.81);
 const parts=[piece(jacket,C.jacket),piece(ball(.234,.185,.18,0,-.025,0),C.navy)];
 const scarf=new T.TorusGeometry(.19,.071,10,28);
 scarf.rotateX(Math.PI/2);scarf.scale(1,1,.91);scarf.rotateX(-.17);scarf.translate(0,.622,0);
 parts.push(piece(scarf,C.scarf),piece(ball(.088,.065,.07,.14,.602,.165),C.scarf));
 parts.push(box(C.leather,0,.375,.196,.065,.72,.055,.69));
 parts.push(box(C.leather,.08,.164,.225,.421,.32,.158,-.072));
 parts.push(box(hex('#a74c24'),.08,.227,.31,.428,.173,.05,-.072));
 parts.push(box(C.gold,.08,.15,.35,.073,.09,.027,-.072));
 for(const s of [-1,1]){
  parts.push(box(C.cream,.08+s*.069,.237,.348,.145,.025,.018,s*.29-.072));
 }
 return merge(parts);
}
function limbGeometry(profile,color,trim){
 const g=lathe(profile,14);
 return paint(weld(g),v=>trim&&v.y>.77?trim:color);
}
function shoeGeometry(){
 return merge([
  piece(ball(.104,.086,.174,0,-.006,-.065),C.red),
  piece(ball(.11,.042,.181,0,-.067,-.066),C.cream),
  piece(ball(.087,.091,.09,0,.045,.003),C.red),
  box(C.cream,0,.036,.092,.123,.049,.012)
 ]);
}
let cache;
function geometries(){
 return cache??={
  head:headGeometry(),torso:torsoGeometry(),
  neck:limbGeometry([[.108,0],[.111,1]],C.skin),
  upperArm:limbGeometry([[.102,-.06],[.134,.18],[.125,.6],[.118,.8],[.104,1]],C.jacket,C.cream),
  lowerArm:limbGeometry([[.083,-.06],[.09,.28],[.07,.8],[.067,1.05]],C.skin,C.leather),
  thigh:limbGeometry([[.13,-.12],[.154,.2],[.146,.54],[.114,.94],[.104,1.08]],C.navy),
  shin:limbGeometry([[.105,-.05],[.107,.3],[.09,.7],[.083,.79],[.068,.84],[.065,1.08]],C.navy,C.cream),
  hand:piece(ball(.081,.72,.079,0,.43,0),C.leather),
  foot:shoeGeometry(),elbow:piece(ball(.086,.087,.086),C.skin),
  shoulder:piece(ball(.123,.124,.12),C.jacket),knee:piece(ball(.104,.11,.102),C.navy)
 };
}

// ---------------------------------------------------------------- materials
let suitMaterial,inkMaterial,ribbonMaterial;
const suit=()=>suitMaterial??=toon({rim:.34,rimColor:'#ffcf9e',flat:false,bands:[150,206,255]});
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
   mvPosition.xyz+=normalize(normalMatrix*inkNormal)*.0026*clamp(-mvPosition.z,1.5,26.0);
   gl_Position=projectionMatrix*mvPosition;`);
 };
 m.customProgramCacheKey=()=>'updraft-ink';
 return inkMaterial=m;
}
function part(parent,geometry){
 const mesh=new T.Mesh(geometry,suit());
 mesh.castShadow=true;parent.add(mesh);return mesh;
}
function outline(mesh){
 const line=new T.Mesh(mesh.geometry,ink());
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
  this.mesh=new T.Mesh(g,ribbonMaterial??=toon({rim:.35,rimColor:'#fff4b7',flat:false,side:T.DoubleSide,bands:[150,206,255]}));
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

// ---------------------------------------------------------------- the courier
export class Courier{
 constructor(group){
  const G=geometries();
  this.root=new T.Group();group.add(this.root);outline(part(this.root,G.torso));
  this.neck=outline(part(group,G.neck));
  this.head=new T.Group();group.add(this.head);outline(part(this.head,G.head));
  this.limbs=[[true,1],[true,-1],[false,1],[false,-1]].map(([arm,side])=>{
   const upper=outline(part(group,arm?G.upperArm:G.thigh)),lower=outline(part(group,arm?G.lowerArm:G.shin));
   const endMesh=outline(part(group,arm?G.hand:G.foot)),joint=outline(part(group,arm?G.elbow:G.knee)),cap=arm?outline(part(group,G.shoulder)):null;
   const ids=arm?(side>0?[11,13,15,19]:[12,14,16,20]):(side>0?[23,25,27,31]:[24,26,28,32]);
   return {ids,arm,upper,lower,endMesh,joint,cap};
  });
  this.shoes=this.limbs.filter(limb=>!limb.arm).map(limb=>limb.endMesh);
  this.scarf=[new ScarfTail(group,1.22,.19,0,10),new ScarfTail(group,.85,.145,2.1,6)];
  this.anchors=[new T.Vector3(.14,.61,.2),new T.Vector3(.12,.6,.2)];this.anchor=new T.Vector3();
  this.shoulders=new T.Vector3();this.across=new T.Vector3();this.rise=new T.Vector3();this.behind=new T.Vector3();
  this.axis=new T.Vector3();this.basis=new T.Matrix4();this.reset();
 }
 reset(){this.scarf.forEach(tail=>tail.reset());}
 segment(mesh,a,b){
  mesh.position.copy(a);this.axis.subVectors(b,a);
  const length=this.axis.length();mesh.scale.y=Math.max(length,.001);
  mesh.quaternion.setFromUnitVectors(up,this.axis.multiplyScalar(1/(length||1)));
 }
 update(pose){
  const j=pose.joints;
  this.root.position.copy(j[23]).lerp(j[24],.5);
  // The courier always runs away from the viewer, the way the player faces the
  // screen. Keyboard poses place joint 11 on the courier's right. A webcam sees the
  // player's own left side (11, 7) on the courier's left, so tracked poses swap them.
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
  const step=clamp((j[27].z-j[28].z)/.76,-1,1);
  const tall=clamp((j.head.y-Math.min(j[27].y,j[28].y)-.86)/.93,0,1);
  this.head.quaternion.copy(this.root.quaternion);
  if(tracked&&j[0]&&j[rightEar]&&j[leftEar]){
   const dx=j[rightEar].x-j[leftEar].x,dz=j[rightEar].z-j[leftEar].z;
   if(Math.hypot(dx,dz)>.025){
    const yaw=Math.atan2(-dz,dx),torsoYaw=Math.atan2(this.behind.x,this.behind.z);
    this.head.rotateY(clamp(Math.atan2(Math.sin(yaw-torsoYaw),Math.cos(yaw-torsoYaw)),-1.05,1.05));
    this.head.rotateZ(clamp(Math.atan2(j[rightEar].y-j[leftEar].y,Math.hypot(dx,dz))-.85*Math.asin(clamp(this.across.y,-1,1)),-.48,.48));
   }
  }else if(!tracked)this.head.rotateY(step*.07);
  this.head.rotateX(.02+(1-tall)*.06);
  for(const {ids,upper,lower,endMesh,arm,joint,cap} of this.limbs){
   const [start,hinge,end,tip]=ids;
   this.segment(upper,j[start],j[hinge]);this.segment(lower,j[hinge],j[end]);joint.position.copy(j[hinge]);cap?.position.copy(j[start]);
   if(arm){this.segment(endMesh,j[end],j[tip]);continue;}
   endMesh.position.copy(j[end]);this.axis.subVectors(j[tip],j[end]);
   const planar=Math.hypot(this.axis.x,this.axis.z);
   endMesh.rotation.set(Math.atan2(this.axis.y,planar||.001),Math.atan2(-this.axis.x,-this.axis.z),0,'YXZ');
   endMesh.scale.z=clamp(this.axis.length()/.21,.62,1.6);
  }
 }
 // Runs after the courier's world matrices are current.
 updateScarf(dt,time,wind){
  this.scarf.forEach((tail,i)=>tail.step(this.root.localToWorld(this.anchor.copy(this.anchors[i])),dt,time,wind));
 }
}

export class CourierAvatar{
 constructor(scene){
  this.group=new T.Group();this.group.visible=false;scene.add(this.group);
  this.courier=new Courier(this.group);this.shoes=this.courier.shoes;

  this.hitboxes=new T.Group();this.hitboxes.visible=false;this.group.add(this.hitboxes);
  const wire=new T.MeshBasicMaterial({color:0xacee6c,wireframe:true,depthTest:false});
  this.outlines=Array.from({length:17},()=>{const m=new T.Mesh(new T.BoxGeometry(),wire);this.hitboxes.add(m);return m;});
  this.time=0;this.wind=8;
 }
 resetMotion(){this.courier.reset();}
 scarfTip(){return this.courier.scarf[0].points.at(-1);}
 update(pose,collisionPose=pose,dt=0){
  this.courier.update(pose);this.time+=dt;
  this.group.updateMatrixWorld(true);
  this.courier.updateScarf(dt,this.time,this.wind);
  const boxes=bodyBoxes(collisionPose);
  if(this.hitboxes.visible)boxes.forEach((b,i)=>{const m=this.outlines[i];m.position.copy(b.min).add(b.max).multiplyScalar(.5);m.scale.copy(b.max).sub(b.min);});
  return boxes;
 }
}
