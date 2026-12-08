import * as THREE from './vendor/three.module.js';
import {BODY_SEGMENTS,bodyBoxes} from './body-pose.js';
import {loadHuman} from './human-avatar.js';
import {torsoGeometry,fabricMaterial,headDetails,detailMesh,makeSneaker} from './character.js';

export class BodyAvatar{
 constructor(scene){
  this.group=new THREE.Group();this.group.visible=false;scene.add(this.group);
  const colors={jacket:0xf08955,trousers:0x263f38,skin:0xc98e61,shoes:0xf3eacb};
  this.materials=Object.fromEntries(Object.entries(colors).map(([key,color])=>[key,['jacket','trousers'].includes(key)?fabricMaterial(color):new THREE.MeshStandardMaterial({color,roughness:key==='skin'?.67:.85})]));
  this.cylinder=new THREE.CylinderGeometry(.82,1,1,12);this.sphere=new THREE.SphereGeometry(1,20,14);this.box=new THREE.BoxGeometry(1,1,1);
  this.limbs=BODY_SEGMENTS.map(([, ,radius,color])=>this.mesh(this.cylinder,this.materials[color]));
  this.joints=Object.fromEntries([11,12,13,14,15,16,23,24,25,26,27,28].map(i=>[i,this.mesh(this.sphere,this.materials[i>=23?'trousers':i>=15?'skin':'jacket'])]));
  this.torso=this.mesh(torsoGeometry(),this.materials.jacket);this.hips=this.mesh(this.sphere,this.materials.trousers);
  const piping=new THREE.MeshStandardMaterial({color:0xdedec8,roughness:.8}),dark=this.materials.trousers;
  detailMesh(this.torso,this.sphere,fabricMaterial(0xb96c3f),[0,.32,.28],[.27,.19,.35]);
  detailMesh(this.torso,this.sphere,piping,[0,.16,.47],[.36,.023,.025]);
  for(const side of [-1,1])detailMesh(this.torso,this.sphere,dark,[side*.34,-.25,.30],[.023,.22,.08]);
  this.head=this.mesh(this.sphere,this.materials.skin);this.neck=this.mesh(this.cylinder,this.materials.skin);
  const hairMaterial=headDetails(this.head,this.sphere,this.materials.skin);this.hair=this.mesh(new THREE.SphereGeometry(1,20,12,0,Math.PI*2,0,Math.PI*.60),hairMaterial);
  this.shoes=[makeSneaker(this.sphere,this.materials.shoes,piping),makeSneaker(this.sphere,this.materials.shoes,piping)];this.group.add(...this.shoes);
  for(let i=8;i<10;i++){const hand=this.limbs[i];hand.geometry=this.sphere.clone();hand.geometry.scale(1,.55,.48);detailMesh(hand,this.sphere,this.materials.skin,[i===8?-1:1,-.13,0],[.35,.37,.4]);}
  this.limbs[10].visible=false;this.limbs[11].visible=false;
  this.hitboxes=new THREE.Group();this.group.add(this.hitboxes);this.hitboxes.visible=false;
  this.up=new THREE.Vector3(0,1,0);this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.direction=new THREE.Vector3();this.matrix=new THREE.Matrix4();
  this.visual=new THREE.Group();for(const child of [...this.group.children])if(child!==this.hitboxes)this.visual.add(child);this.group.add(this.visual);
  if(typeof document!=='undefined')loadHuman().then(rig=>{this.human=rig;this.visual.visible=false;this.group.add(rig.model);if(this.lastPose)rig.update(this.lastPose);}).catch(error=>console.warn('Human model unavailable; using the lightweight runner.',error));
  this.outlines=Array.from({length:17},()=>{const mesh=new THREE.Mesh(this.box,new THREE.MeshBasicMaterial({color:0xd6fc75,wireframe:true,transparent:true,opacity:.65,depthTest:false}));this.hitboxes.add(mesh);return mesh;});
 }
 mesh(geometry,material){const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;this.group.add(mesh);return mesh;}
 connect(mesh,a,b,radius){
  this.a.set(a.x,a.y,a.z);this.b.set(b.x,b.y,b.z);mesh.position.copy(this.a).add(this.b).multiplyScalar(.5);
  this.direction.subVectors(this.b,this.a);mesh.scale.set(radius,Math.max(.001,this.direction.length()),radius);
  mesh.quaternion.setFromUnitVectors(this.up,this.direction.normalize());
 }
 update(pose,collisionPose=pose){
  this.lastPose=pose;const j=pose.joints;
  if(this.human)this.human.update(pose);
  if(!this.human){
  BODY_SEGMENTS.forEach(([a,b,r],i)=>this.connect(this.limbs[i],j[a],j[b],r));
  for(const [i,mesh] of Object.entries(this.joints)){mesh.position.set(j[i].x,j[i].y,j[i].z);mesh.scale.setScalar(i>=23?.105:i>=15?.075:.10);}
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
  const shoulders=mid(j[11],j[12]),hips=mid(j[23],j[24]);
  this.connect(this.neck,shoulders,j.head,.09);
  this.connect(this.torso,hips,shoulders,1);
  const width=Math.hypot(j[11].x-j[12].x,j[11].y-j[12].y,j[11].z-j[12].z);
  // Build a torso basis from both shoulders to preserve lean and body twist.
  const y=new THREE.Vector3(shoulders.x-hips.x,shoulders.y-hips.y,shoulders.z-hips.z).normalize();
  const x=new THREE.Vector3(j[11].x-j[12].x,j[11].y-j[12].y,j[11].z-j[12].z).normalize();
  const z=new THREE.Vector3().crossVectors(x,y).normalize();x.crossVectors(y,z).normalize();
  this.matrix.makeBasis(x,y,z);this.torso.quaternion.setFromRotationMatrix(this.matrix);this.torso.scale.x=width;this.torso.scale.z=.32;
  this.hips.position.set(hips.x,hips.y,hips.z);this.hips.quaternion.copy(this.torso.quaternion);this.hips.scale.set(width*.36,.15,.17);
  this.head.position.set(j.head.x,j.head.y,j.head.z);this.head.scale.set(.19,.245,.21);
  this.hair.position.copy(this.head.position);this.hair.position.y+=.025;this.hair.scale.set(.20,.25,.225);
  if(j[0]){this.a.set(j[0].x-j.head.x,j[0].y-j.head.y,j[0].z-j.head.z);if(Math.hypot(this.a.x,this.a.z)>.04){this.head.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),this.a.normalize());}else this.head.quaternion.copy(this.torso.quaternion);this.hair.quaternion.copy(this.head.quaternion);}
  for(let i=0;i<2;i++){const ankle=j[i===0?27:28],toe=j[i===0?31:32],shoe=this.shoes[i];shoe.position.set(ankle.x,Math.max(.065,ankle.y-.045),ankle.z-.035);this.direction.set(toe.x-ankle.x,toe.y-ankle.y,toe.z-ankle.z);if(this.direction.length()<.03)this.direction.set(0,0,-1);shoe.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),this.direction.normalize());}
  }
  const boxes=bodyBoxes(collisionPose);
  if(this.hitboxes.visible)this.outlines.forEach((mesh,i)=>{const box=boxes[i];mesh.visible=!!box;if(box){mesh.position.set((box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2,(box.min.z+box.max.z)/2);mesh.scale.set(box.max.x-box.min.x,box.max.y-box.min.y,box.max.z-box.min.z);}});
  return boxes;
 }
}
