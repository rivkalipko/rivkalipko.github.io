import * as T from './vendor/three.module.js';
import {PaperFox} from './paper-fox.js';
import {bodyBoxes,BODY_SEGMENTS} from './body-pose.js';

// Each costume uses the same tracked joints. Decorative ears and tails stay out
// of collision detection, which always receives the unanimated camera skeleton.
export class StudioAvatar{
 constructor(scene,p){
  this.p=p;this.group=new T.Group();this.group.visible=false;scene.add(this.group);
  if(p.key==='paper'){this.fox=new PaperFox(this.group);this.shadowPaws=this.fox.shadowPaws;}
  else this.buildCostume(p);
  this.hitboxes=new T.Group();this.hitboxes.visible=false;this.group.add(this.hitboxes);
  const wire=new T.MeshBasicMaterial({color:0xacee6c,wireframe:true,depthTest:false});
  this.outlines=Array.from({length:17},()=>{const m=new T.Mesh(new T.BoxGeometry(),wire);this.hitboxes.add(m);return m;});
  this.a=new T.Vector3();this.b=new T.Vector3();this.axis=new T.Vector3();this.up=new T.Vector3(0,1,0);
 }
 buildCostume(p){
  const materials=new Map(),geometries={fold:new T.OctahedronGeometry(1),round:new T.SphereGeometry(1,16,12),cube:new T.BoxGeometry(1.6,1.6,1.6),cone:new T.ConeGeometry(1,2,4),peg:new T.CylinderGeometry(.68,1,2,8)};
  const make=(shape,color,parent=this.group)=>{
   if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:p.key==='candy'?.32:.82,flatShading:p.key==='mobile'}));
   const mesh=new T.Mesh(geometries[shape],materials.get(color));mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  };
  const part=(parent,shape,color,x,y,z,w,h,d,tilt=0)=>{
   const m=make(shape,color,parent);m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;return m;
  };
  this.head=new T.Group();this.group.add(this.head);this.trunk=new T.Group();this.group.add(this.trunk);
  const k=p.key,shape=k==='mobile'?'cube':'round';
  this.limbs=BODY_SEGMENTS.map((s,i)=>make(i<8?'peg':shape,i<4||i===4||i===6?p.skin:i<8?p.ink:p.tip));
  part(this.trunk,shape,p.skin,0,.03,0,.34,.55,.32);part(this.trunk,shape,p.tip,0,.27,.12,.32,.13,.23);
  if(k==='tide'){
   part(this.head,'round',p.skin,0,.03,0,.42,.31,.37);
   part(this.head,'round',p.tip,0,-.14,0,.40,.07,.35);
   for(let i=0;i<7;i++){const a=i*Math.PI*2/7;part(this.head,'fold',p.tip,Math.sin(a)*.30,-.26,Math.cos(a)*.28,.027,.14,.027);}
  }else if(k==='kiln'){
   part(this.head,'peg',p.skin,0,.02,0,.31,.23,.29);part(this.head,'round',p.tip,0,.22,0,.30,.062,.29);
   for(const s of [-1,1])part(this.head,'round',p.tip,s*.30,.01,0,.09,.12,.08);
  }else if(k==='candy'){
   part(this.head,'round',p.skin,0,0,0,.31,.28,.31);
   for(const s of [-1,1]){part(this.head,'round',p.skin,s*.15,.31,0,.103,.25,.105,-s*.17);part(this.head,'round',p.tip,s*.16,.34,.065,.05,.15,.05,-s*.17);}
   part(this.trunk,'round',p.tip,0,-.19,.25,.14,.14,.14);
  }else{
   part(this.head,'round',p.tip,0,.02,0,.225,.235,.225);
   part(this.trunk,'cube',p.ink,.14,.02,.12,.075,.32,.075,0);
   part(this.head,'cone',p.ink,0,.25,0,.14,.10,.16);
  }
 }
 resetMotion(){this.fox?.reset();}
 update(pose,collisionPose=pose,dt=0){
  if(this.fox)this.fox.update(pose,dt);else this.updateCostume(pose);
  const boxes=bodyBoxes(collisionPose);
  if(this.hitboxes.visible)boxes.forEach((b,i)=>{const m=this.outlines[i];m.position.copy(b.min).add(b.max).multiplyScalar(.5);m.scale.copy(b.max).sub(b.min);});
  return boxes;
 }
 updateCostume(pose){
  const j=pose.joints,mid=(a,b,out)=>out.copy(j[a]).add(j[b]).multiplyScalar(.5);
  for(const [i,[from,to,r]] of BODY_SEGMENTS.entries()){
   this.a.copy(j[from]);this.b.copy(j[to]);const limb=this.limbs[i];
   limb.position.copy(this.a).add(this.b).multiplyScalar(.5);
   this.axis.subVectors(this.b,this.a);
   limb.scale.set(r,Math.max(.008,this.axis.length()*.54),r);
   limb.quaternion.setFromUnitVectors(this.up,this.axis.normalize());
  }
  mid(23,24,this.a);mid(11,12,this.b);this.trunk.position.copy(this.a).add(this.b).multiplyScalar(.5);
  this.axis.subVectors(this.b,this.a);this.trunk.scale.y=Math.max(.45,this.axis.length()/.64);
  this.trunk.quaternion.setFromUnitVectors(this.up,this.axis.normalize());
  this.head.position.copy(j.head);
  this.head.rotation.z=Math.max(-.35,Math.min(.35,(j[11].y-j[12].y)*.8));
  this.head.rotation.y=Math.max(-.65,Math.min(.65,(j[12].z-j[11].z)*1.2));
 }
}
