import * as T from './vendor/three.module.js';
import {Glows,toon,Builder,unlit} from './look.js';

// Air mail is drawn in one instanced pass, with a red seal visible from the chase camera.
export const MAIL_COLOR='#ffc542';
export class Letters{
 constructor(scene,capacity=256){
  const b=new Builder();
  b.put('box','#713322',0,0,0,.59,.402,.06);
  b.put('box','#ffe39e',0,0,.04,.552,.355,.03);
  b.tri('#fffbed',[-.273,.174,.06],[0,-.035,.06],[.273,.174,.06]);
  for(const side of [-1,1]){
   b.put('box','#ad5b30',side*.133,.07,.063,.34,.022,.01,0,0,side*.63);
   b.put('box','#df4321',side*.186,-.148,.061,.116,.037,.012);
  }
  b.put('disc','#ec4926',0,-.022,.075,.135,.027,.135,Math.PI/2);
  this.core=new T.InstancedMesh(b.geometry(),unlit({side:T.DoubleSide}),capacity);
  this.core.instanceMatrix.setUsage(T.DynamicDrawUsage);
  this.core.frustumCulled=false;this.core.count=0;scene.add(this.core);
  this.capacity=capacity;this.matrix=new T.Matrix4();
  this.rotation=new T.Quaternion();this.scale=new T.Vector3();this.euler=new T.Euler();this.at=new T.Vector3();
 }
 draw(entities,time){
  let n=0;
  for(const e of entities){
   if(e.kind!=='coin'||n>=this.capacity)continue;
   const p=e.mesh.position;
   if(p.z< -95||p.z>10)continue;
   const phase=p.z*.12+e.lane*1.7+time*2;
   this.euler.set(-.19,.32*Math.sin(phase),.15*Math.cos(phase));
   this.rotation.setFromEuler(this.euler);
   this.scale.setScalar(1+Math.min(.43,Math.max(0,-p.z*.019)));
   this.at.set(p.x,p.y+Math.sin(phase)*.056,p.z);
   this.core.setMatrixAt(n++,this.matrix.compose(this.at,this.rotation,this.scale));
  }
  this.core.count=n;this.core.instanceMatrix.needsUpdate=true;
 }
}

// Bonus rings: a ring of light with a glyph that names the move.
export const SIGNAL_COLORS={jump:'#ffbb22',duck:'#69f6ff',thread:'#ffbb22'};
const ringGeometry=new T.TorusGeometry(.72,.068,7,44);ringGeometry.userData.shared=true;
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
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2;lights.add(Math.cos(a)*.72,Math.sin(a)*.72,0,.55,color,.75);}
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
