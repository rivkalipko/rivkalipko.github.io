import * as THREE from './vendor/three.module.js';
// A fixed pool: one draw call, no per-pickup geometry/material allocation.
export class RunEffects{
 constructor(scene,edition){
  this.paper=edition==='paper';
  this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
  this.particles=Array.from({length:96},()=>({life:0}));this.cursor=0;
  this.mesh=new THREE.InstancedMesh(this.paper?new THREE.OctahedronGeometry(1):new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthWrite:false}),96);
  this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.frustumCulled=false;this.mesh.count=0;scene.add(this.mesh);
  this.dummy=new THREE.Object3D();this.color=new THREE.Color();
  this.halo=new THREE.Mesh(new THREE.TorusGeometry(.64,.025,6,40),new THREE.MeshBasicMaterial({color:0x80f3de,transparent:true,opacity:.65,depthWrite:false}));this.halo.rotation.x=Math.PI/2;this.halo.visible=false;scene.add(this.halo);
 }
 burst(position,color=0xffdc72,count=12,force=1){
  if(this.reduced)return;
  if(this.paper){count=Math.ceil(count*.60);color=({[0x01f8fb]:0xbce3c6,[0x80f3de]:0x93bfae,[0xc6fb68]:0xd5be72,[0xee8cc3]:0xd69482,[0xf0f7a0]:0xbbabd0})[color]??color;}
  for(let i=0;i<count;i++){
   const p=this.particles[this.cursor++%this.particles.length],angle=i/count*Math.PI*2;
   Object.assign(p,{x:position.x,y:position.y,z:position.z,vx:Math.cos(angle)*(1+Math.random())*force,vy:(1+Math.random()*2)*force,vz:Math.sin(angle)*force,life:.45+Math.random()*.2,total:.65,color,size:.025+Math.random()*.035});
  }
 }
 reset(){for(const p of this.particles)p.life=0;this.mesh.count=0;this.halo.visible=false;}
 update(dt,x,y,z,powers,time){
  let count=0;
  for(const p of this.particles){if(p.life<=0)continue;p.life-=dt;if(p.life<=0)continue;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=5*dt;
   this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(p.life*3,p.life*4,0);const size=p.size*Math.min(1,p.life/.18);this.dummy.scale.set(size,this.paper?size*.58:size,this.paper?size*.23:size);this.dummy.updateMatrix();this.mesh.setMatrixAt(count,this.dummy.matrix);this.color.setHex(p.color);this.mesh.setColorAt(count++,this.color);
  }
  this.mesh.count=count;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
  const active=Object.entries(powers.remaining).find(([,t])=>t>0);this.halo.visible=!!active;
  if(active){this.halo.position.set(x,y+.15,z);this.halo.material.opacity=this.paper?.34:.65;this.halo.material.color.setHex({shield:this.paper?0xbde3cd:0x80f3de,magnet:0xffdc72,focus:0xb8a0ff}[active[0]]);this.halo.scale.setScalar(this.reduced?1:1+Math.sin(time*5)*.08);}
 }
}
