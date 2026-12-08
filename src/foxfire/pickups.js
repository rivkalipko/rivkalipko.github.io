import * as T from './vendor/three.module.js';
import {Glows,toon} from './look.js';

// Foxfire wisps are the coins: a small white-hot flame inside a cyan halo.
export const WISP_COLOR='#5ff0da';
export class Wisps{
 constructor(scene,capacity=256){
  const profile=[[0,-.15],[.085,-.125],[.125,-.05],[.115,.04],[.07,.13],[.025,.22],[0,.27]].map(([x,y])=>new T.Vector2(x,y));
  const flame=new T.LatheGeometry(profile,8);
  this.core=new T.InstancedMesh(flame,new T.MeshBasicMaterial({color:'#e9fffb',toneMapped:false,fog:false}),capacity);
  this.core.instanceMatrix.setUsage(T.DynamicDrawUsage);this.core.frustumCulled=false;this.core.count=0;scene.add(this.core);
  this.glow=new Glows(capacity*2,{dynamic:true});scene.add(this.glow.points);
  this.capacity=capacity;this.m=new T.Matrix4();this.q=new T.Quaternion();this.s=new T.Vector3();this.e=new T.Euler();this.at=new T.Vector3();this.white=new T.Color('#f2fffd');
 }
 draw(entities,time){
  let n=0,g=0;
  for(const e of entities){
   if(e.kind!=='coin'||n>=this.capacity)continue;
   const p=e.mesh.position;if(p.z< -170||p.z>18)continue;
   const seed=p.z*.37+e.lane*1.7,flicker=1+.08*Math.sin(time*13+seed*5)+.05*Math.sin(time*7.3+seed);
   const bob=Math.sin(time*2.6+seed)*.07;
   this.e.set(0,time*1.6+seed,.12*Math.sin(time*3.1+seed));this.q.setFromEuler(this.e);
   this.s.set(.95,flicker*1.05,.95);
   this.m.compose(this.at.set(p.x,p.y+bob,p.z),this.q,this.s);
   this.core.setMatrixAt(n++,this.m);
   this.glow.set(g++,p.x,p.y+bob+.02,p.z,1.35*flicker,WISP_COLOR,.95);
   this.glow.set(g++,p.x,p.y+bob+.05,p.z,.42,this.white,.8);
  }
  this.core.count=n;this.core.instanceMatrix.needsUpdate=true;this.glow.commit(g);
 }
}

// Bonus rings: a ring of light with a glyph that names the move.
export const SIGNAL_COLORS={jump:'#ffc864',duck:'#79e6ff',thread:'#dccbff'};
const ringGeometry=new T.TorusGeometry(.62,.045,6,40);ringGeometry.userData.shared=true;
const glyphs={};
function glyph(action){
 if(glyphs[action])return glyphs[action];
 let g;
 if(action==='thread'){g=new T.RingGeometry(.1,.17,4);g.rotateZ(Math.PI/4);}
 else{
  const s=new T.Shape();
  s.moveTo(0,.27);s.lineTo(.23,.03);s.lineTo(.09,.03);s.lineTo(.09,-.22);s.lineTo(-.09,-.22);s.lineTo(-.09,.03);s.lineTo(-.23,.03);s.closePath();
  g=new T.ShapeGeometry(s);if(action==='duck')g.rotateZ(Math.PI);
 }
 g.userData.shared=true;glyphs[action]=g;return g;
}
const signalMaterials={};
export function makeSignal(action){
 const group=new T.Group(),color=SIGNAL_COLORS[action];
 const material=signalMaterials[action]??=new T.MeshBasicMaterial({color,toneMapped:false,side:T.DoubleSide,transparent:true,opacity:.95});
 const ring=new T.Mesh(ringGeometry,material);group.add(ring);
 const mark=new T.Mesh(glyph(action),material);mark.position.z=.01;group.add(mark);
 const lights=new Glows(10);
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2;lights.add(Math.cos(a)*.62,Math.sin(a)*.62,0,.55,color,.75);}
 lights.add(0,0,0,2.4,color,.35);lights.commit();lights.geometry.userData.shared=false;group.add(lights.points);
 group.userData.lights=lights.points;
 return group;
}

// Charms: shield (jade gem), magnet (rose crescent), slow motion (violet hourglass).
export const CHARM_COLORS={shield:'#79f0c6',magnet:'#ff86b5',focus:'#b9a2ff'};
const charmTemplates={};
export function makeCharm(kind){
 if(!charmTemplates[kind]){
  const color=CHARM_COLORS[kind],group=new T.Group();
  const body=toon({vertexColors:false,color,rim:.7,rimColor:'#ffffff'});
  const pale=toon({vertexColors:false,color:'#fff8ee',rim:.4,rimColor:'#ffffff'});
  if(kind==='shield'){
   const gem=new T.Mesh(new T.OctahedronGeometry(.36,0),body);gem.scale.set(.9,1.25,.9);group.add(gem);
  }else if(kind==='magnet'){
   const arc=new T.Mesh(new T.TorusGeometry(.26,.095,6,14,Math.PI),body);arc.rotation.z=Math.PI;group.add(arc);
   for(const s of [-1,1]){const tip=new T.Mesh(new T.CylinderGeometry(.095,.095,.17,6),pale);tip.position.set(s*.26,.08,0);group.add(tip);}
  }else{
   for(const s of [-1,1]){const cone=new T.Mesh(new T.ConeGeometry(.24,.32,6),body);cone.position.y=s*.17;cone.rotation.x=s>0?Math.PI:0;group.add(cone);}
   for(const s of [-1,1]){const cap=new T.Mesh(new T.CylinderGeometry(.28,.28,.05,10),pale);cap.position.y=s*.35;group.add(cap);}
  }
  const halo=new T.Mesh(new T.TorusGeometry(.56,.022,5,36),new T.MeshBasicMaterial({color,toneMapped:false}));group.add(halo);
  const lights=new Glows(2);lights.add(0,0,0,2.6,color,.55);lights.add(0,0,0,.9,'#ffffff',.35);lights.commit();group.add(lights.points);
  group.traverse(o=>{if(o.geometry)o.geometry.userData.shared=true;});
  charmTemplates[kind]=group;
 }
 return charmTemplates[kind].clone();
}
