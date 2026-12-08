import {runnerMaterial} from './runner-materials.js';
import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {clone} from './vendor/SkeletonUtils.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

let source;
export function loadHuman(){
 source??=new GLTFLoader().loadAsync('./assets/runner/scout.glb').then(gltf=>prepareHuman(gltf.scene)).catch(error=>{source=null;throw error;});
 return source.then(model=>new HumanRig(clone(model)));
}

// Bake per-mesh quantization out of the inverse bind matrices, then batch
// clothing details by material. 78 separate skinned draws become eight.
export function prepareHuman(model){
 model.updateMatrixWorld(true);const meshes=[];model.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const bones=meshes[0].skeleton.bones,skeleton=new THREE.Skeleton(bones,bones.map(b=>b.matrixWorld.clone().invert())),groups=new Map();
 for(const mesh of meshes){
  const geometry=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(mesh.geometry.attributes)){
   const values=[];for(let i=0;i<attribute.count;i++)for(let c=0;c<attribute.itemSize;c++)values.push(attribute.getComponent(i,c));
   geometry.setAttribute(name,name==='skinIndex'?new THREE.Uint16BufferAttribute(values,attribute.itemSize):new THREE.Float32BufferAttribute(values,attribute.itemSize));
  }
  const needsUV=!geometry.attributes.uv;
  geometry.setIndex(mesh.geometry.index.clone());
  const decode=bones[0].matrixWorld.clone().multiply(mesh.skeleton.boneInverses[0]);geometry.applyMatrix4(decode);
  // Skin and boots originally had no UVs. Box projection in bind space gives
  // the leather real grain instead of sampling a single flat texture pixel.
  if(needsUV){const p=geometry.attributes.position,n=geometry.attributes.normal,uv=new Float32Array(p.count*2);
   for(let i=0;i<p.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    uv[i*2]=(nx>nz?p.getZ(i):p.getX(i))*3;uv[i*2+1]=(ny>Math.max(nx,nz)?p.getZ(i):p.getY(i))*3;
   }geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  }
  const key=mesh.material.uuid;if(!groups.has(key))groups.set(key,{material:mesh.material,geometries:[]});groups.get(key).geometries.push(geometry);
  mesh.removeFromParent();
 }
 for(const {material,geometries} of groups.values()){
  const combined=mergeGeometries(geometries),mesh=new THREE.SkinnedMesh(combined,material);mesh.bind(skeleton,new THREE.Matrix4());mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;model.add(mesh);
  for(const geometry of geometries)geometry.dispose();
 }
 model.traverse(o=>{if(o.isMesh)o.material=runnerMaterial(o.material);});
 return model;
}

const v=p=>new THREE.Vector3(p.x,p.y,p.z),mix=(a,b,t)=>a.clone().lerp(b,t);
function facing(direction,up=new THREE.Vector3(0,1,0)){const z=direction.clone().normalize(),x=new THREE.Vector3().crossVectors(up,z).normalize(),y=new THREE.Vector3().crossVectors(z,x).normalize();return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));}
export class HumanRig{
 constructor(model){
  this.model=model;let skeleton;model.traverse(o=>{if(o.isSkinnedMesh){skeleton??=o.skeleton;o.skeleton=skeleton;}});model.updateMatrixWorld(true);this.bones=[];this.byName={};this.rest={};
  model.traverse(b=>{if(b.isBone){const name=b.name.replace(/^scout/, '').replaceAll(':','');this.byName[name]=b;this.bones.push({bone:b,name,local:b.matrix.clone()});this.rest[name]=b.getWorldPosition(new THREE.Vector3());}});
  this.restHip=mix(this.rest['upperleg01L'],this.rest['upperleg01R'],.5);
  this.restShoulder=mix(this.rest['upperarm01L'],this.rest['upperarm01R'],.5);
  this.scale=new THREE.Vector3();this.matrix=new THREE.Matrix4();this.inverse=new THREE.Matrix4();
 }
 update(pose){
  const j=pose.joints,hips=mix(v(j[23]),v(j[24]),.5),shoulders=mix(v(j[11]),v(j[12]),.5);
  // Front-facing camera landmarks have the opposite shoulder order from the
  // keyboard template. Resolve the side correspondence before constructing
  // the chest basis; otherwise the head faces forward on a backward torso.
  const cameraOrder=j[11].x<j[12].x;
  const right=v(j[cameraOrder?11:12]).sub(v(j[cameraOrder?12:11])).normalize();
  const up=shoulders.clone().sub(hips).normalize(),forward=new THREE.Vector3().crossVectors(right,up).normalize();right.crossVectors(up,forward).normalize();
  const rotation=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,forward));
  const size=THREE.MathUtils.clamp(shoulders.distanceTo(hips)/this.restShoulder.distanceTo(this.restHip),.8,1.65);this.scale.setScalar(size);
  const target={},orient={};
  const core=name=>this.rest[name].clone().sub(this.restHip).multiplyScalar(size).applyQuaternion(rotation).add(hips);
  for(const {name} of this.bones){if(!/finger|metacarpal/.test(name)){target[name]=core(name);orient[name]=rotation;}}
  // Shoulder and hip joints retain their live positions. Twist bones interpolate
  // along the same segment so the elbows/knees deform as continuous surfaces.
  const segment=(names,start,end,restStart,restEnd)=>{
   const a=this.rest[restStart],b=this.rest[restEnd],axis=b.clone().sub(a),length=axis.length();axis.normalize();
   axis.applyQuaternion(rotation);const q=new THREE.Quaternion().setFromUnitVectors(axis,end.clone().sub(start).normalize()).multiply(rotation);
   for(const name of names){const fraction=THREE.MathUtils.clamp(this.rest[name].distanceTo(a)/length,0,1);target[name]=mix(start,end,fraction);orient[name]=q;}
  };
  const sides=cameraOrder?[['L',11,13,15,23,25,27,31,19],['R',12,14,16,24,26,28,32,20]]:[['L',12,14,16,24,26,28,32,20],['R',11,13,15,23,25,27,31,19]];
  for(const [suffix,s,e,w,h,k,a,t,f] of sides){
   target['shoulder01'+suffix]=mix(shoulders,v(j[s]),.62);
   segment(['upperarm01','upperarm02'].map(n=>n+suffix),v(j[s]),v(j[e]),'upperarm01'+suffix,'lowerarm01'+suffix);
   segment(['lowerarm01','lowerarm02'].map(n=>n+suffix),v(j[e]),v(j[w]),'lowerarm01'+suffix,'wrist'+suffix);
   segment(['wrist'+suffix],v(j[w]),v(j[f]),'wrist'+suffix,'metacarpal2'+suffix);
   segment(['upperleg01','upperleg02'].map(n=>n+suffix),v(j[h]),v(j[k]),'upperleg01'+suffix,'lowerleg01'+suffix);
   segment(['lowerleg01','lowerleg02'].map(n=>n+suffix),v(j[k]),v(j[a]),'lowerleg01'+suffix,'foot'+suffix);
   target['foot'+suffix]=v(j[a]);orient['foot'+suffix]=facing(v(j[t]).sub(v(j[a])));
  }
  const head=v(j.head).addScaledVector(up,-.075*size),neckStart=core('neck01');
  target.head=head;target.neck01=neckStart;target.neck02=mix(neckStart,head,.3);target.neck03=mix(neckStart,head,.65);
  if(j[0]){const direction=v(j[0]).sub(v(j.head));if(Math.hypot(direction.x,direction.z)>.04){direction.z=-Math.max(.08,Math.abs(direction.z));direction.x=THREE.MathUtils.clamp(direction.x,-.16,.16);orient.head=facing(direction,up);}}
  for(const {bone,name,local} of this.bones){
   if(/finger|metacarpal/.test(name)){bone.matrix.copy(local);bone.matrixAutoUpdate=false;}
   else{this.matrix.compose(target[name],orient[name],this.scale);this.inverse.copy(bone.parent.matrixWorld).invert();bone.matrix.multiplyMatrices(this.inverse,this.matrix);bone.matrixAutoUpdate=false;}
   bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld,bone.matrix);
  }
 }
}
