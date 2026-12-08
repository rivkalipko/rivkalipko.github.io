import * as T from './vendor/three.module.js';
import {paperStock} from './paper-craft.js';

// The coordinates follow the trail: the nose points toward -Z and the brush toward +Z.
const copper='#dd5329', flame='#ed6830', sienna='#c44725', shadow='#ac4026';
const honey='#f4aa65', ivory='#ffe7c0', cream='#f8d6a7', charcoal='#38332f';
const coat=[flame,copper,sienna,shadow,sienna,copper,flame,'#e9602a'];
const bib=[flame,copper,honey,ivory,cream,honey,copper,flame];
const white=['#fff0cf','#ffe7c0','#ffdda9','#eaca99','#efce99','#ffe2b5','#fff1ce','#ffebc6'];
const sock=['#49403b','#403630','#352e2b','#352e2b','#39332f','#423a33','#4f433a','#463a33'];
const crossSection=[[0,1],[.72,.72],[1,.06],[.76,-.66],[0,-.94],[-.76,-.66],[-1,.06],[-.72,.72]];
const section=(x,y,z,width,height)=>crossSection.map(([a,b])=>[x+a*width,y+b*height,z]);
const legRing=(y,rx,rz)=>crossSection.map(([a,b])=>[a*rx,y,b*rz]);
const center=ring=>new T.Vector3(...ring.reduce((sum,p)=>sum.map((n,i)=>n+p[i]/ring.length),[0,0,0]));
let stockMaterial;
function material(){
 if(!stockMaterial){const paper=paperStock();stockMaterial=new T.MeshStandardMaterial({vertexColors:true,map:paper,bumpMap:paper,bumpScale:.008,roughness:.95});}
 return stockMaterial;
}

// Bake a collection of folded sheets into one draw per moving part. Face winding
// is established from an interior point, including both cut ends of each solid.
class Paper {
 constructor(){this.positions=[];this.colors=[];this.uv=[];}
 face(a,b,c,tint,inside){
  const v=new T.Vector3(...a),n=new T.Vector3(...b).sub(v).cross(new T.Vector3(...c).sub(v));
  if(n.dot(v.sub(inside))<0)[b,c]=[c,b];
  const shade=new T.Color(tint);
  for(const p of [a,b,c]){this.positions.push(...p);this.colors.push(shade.r,shade.g,shade.b);this.uv.push(p[0]*1.10+p[2]*.68,p[1]*1.23+p[2]*.36);}
 }
 loft(rings,bands){
  const centers=rings.map(center),n=rings[0].length;
  for(let j=0;j<rings.length-1;j++){
   const p=rings[j],q=rings[j+1],inside=centers[j].clone().lerp(centers[j+1],.5),palette=bands[j];
   for(let i=0;i<n;i++){const k=(i+1)%n,col=palette[i%palette.length];this.face(p[i],q[i],p[k],col,inside);this.face(p[k],q[i],q[k],col,inside);}
  }
  for(const j of [0,rings.length-1]){const last=j===0?1:j-1,r=rings[j],tint=bands[j===0?0:j-1];for(let i=1;i<n-1;i++)this.face(r[0],r[i],r[i+1],tint[i%tint.length],centers[last]);}
  return this;
 }
 mesh(parent){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.computeVertexNormals();
  const m=new T.Mesh(g,material());m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
 }
}

function headModel(parent){
 const h=new Paper();
 h.loft([section(0,-.014,.24,.19,.17),section(0,.013,.105,.34,.275),section(0,0,-.085,.39,.264),section(0,-.025,-.25,.282,.18),section(0,-.058,-.42,.126,.095),section(0,-.052,-.54,.054,.047)],[coat,coat,bib,[copper,flame,honey,ivory,cream,honey,flame,copper],bib]);
 h.loft([section(0,-.05,-.516,.068,.051),section(0,-.044,-.576,.034,.028)],[[charcoal]]);
 for(const s of [-1,1]){
  // The cheek is one envelope fold, ivory underneath and vermilion above.
  const inside=new T.Vector3(s*.23,-.07,0),ridge=[s*.377,-.045,-.047],tip=[s*.444,-.156,.19],root=[s*.225,-.185,-.21],top=[s*.238,.113,.083],back=[s*.215,-.164,.16];
  h.face(ridge,tip,top,flame,inside);h.face(ridge,root,tip,ivory,inside);h.face(root,back,tip,cream,inside);h.face(tip,back,top,honey,inside);
  // Inset almond-shaped eyes follow the cheek plane, with a little catchlight.
  const eyePoint=(y,z,offset=.003)=>{
   const t=(z+.085)/-.165,halfWidth=.39+(.282-.39)*t,halfHeight=.264+(.18-.264)*t,centerY=-.025*t;
   const x=halfWidth*(1-.28*clamp(((y-centerY)/halfHeight-.06)/.66,0,1));
   return [s*(x+offset),y,z];
  };
  const eye=[eyePoint(.053,-.237),eyePoint(.092,-.178),eyePoint(.065,-.132),eyePoint(.031,-.178)];
  h.face(eye[0],eye[1],eye[3],charcoal,inside);h.face(eye[1],eye[2],eye[3],charcoal,inside);
  h.face(eyePoint(.065,-.187,.005),eyePoint(.078,-.181,.005),eyePoint(.061,-.174,.005),'#fff4d2',inside);
 }
 return h.mesh(parent);
}
function earModel(parent,s){
 const e=new Paper(),inside=new T.Vector3(0,.09,0);
 const outer=[s*.163,-.057,.083],inner=[-s*.14,-.053,.064],root=[0,-.078,-.112];
 const tip=[s*.099,.38,.004],crest=[s*.044,.125,.102],ridge=[s*.027,.116,-.067];
 const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 const left=blend(outer,tip,.74),right=blend(inner,tip,.75),top=blend(crest,tip,.70);
 e.face(outer,inner,crest,sienna,inside);e.face(outer,crest,left,copper,inside);e.face(left,crest,top,flame,inside);
 e.face(crest,inner,right,sienna,inside);e.face(crest,right,top,copper,inside);
 e.face(left,top,tip,charcoal,inside);e.face(top,right,tip,'#49352d',inside);
 e.face(outer,root,left,flame,inside);e.face(root,ridge,left,'#f9cd9c',inside);e.face(ridge,left,tip,ivory,inside);
 e.face(tip,ridge,right,cream,inside);e.face(right,ridge,root,'#db966c',inside);e.face(inner,root,right,copper,inside);e.face(root,inner,outer,sienna,inside);
 const m=e.mesh(parent);m.position.set(s*.207,.17,.042);return m;
}
function tailModel(parent){
 const p=new Paper(),tip=section(.103,.254,.86,.230,.223);
 // The jagged color break follows a real crease around the brush instead of a straight band.
 tip.forEach((v,i)=>v[2]+=[-.09,-.035,.065,-.012,.039,-.035,.065,-.035][i]);
 p.loft([section(0,0,0,.087,.096),section(.008,-.031,.24,.166,.158),section(.035,.036,.49,.284,.246),section(.062,.12,.64,.317,.285),tip,section(.139,.387,1.12,.128,.126),section(.178,.468,1.30,.009,.009)],[coat,coat,coat,coat,white,white]);
 const model=p.mesh(parent),geometry=model.geometry,positions=geometry.getAttribute('position'),weights=[],indices=[];
 for(let i=0;i<positions.count;i++){
  const along=T.MathUtils.clamp(positions.getZ(i)/.52,0,2),bone=Math.min(1,Math.floor(along));
  indices.push(bone,bone+1,0,0);weights.push(1-(along-bone),along-bone,0,0);
 }
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 const mesh=new T.SkinnedMesh(geometry,material());parent.remove(model);parent.add(mesh);
 const bones=[new T.Bone(),new T.Bone(),new T.Bone()];mesh.add(bones[0]);
 for(let i=1;i<3;i++){bones[i-1].add(bones[i]);bones[i].position.z=.52;}
 mesh.bind(new T.Skeleton(bones));mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;return bones;
}
const clamp=T.MathUtils.clamp;
const up=new T.Vector3(0,1,0);
function torsoModel(parent){
 const stock=new Paper(),body=new T.Group();parent.add(body);
 const ring=(y,x,z,offset=0)=>legRing(y,x,z).map(p=>[p[0],p[1],p[2]+offset]);
 const back=['#c94727',flame,honey,ivory,cream,honey,copper,sienna];
 stock.loft([ring(-.145,.137,.13,.015),ring(.018,.249,.183,.026),ring(.162,.205,.159,0),ring(.366,.261,.198,-.014),ring(.515,.317,.213,-.018),ring(.616,.264,.187,-.014),ring(.67,.157,.142,-.007)],[coat,coat,back,back,back,bib]);
 // A band of overlapping cut-paper tufts gives the shoulder mantle a vandyke
 // edge. The changing cream edges describe the neck even in the rear silhouette.
 const upper=ring(.676,.176,.142,-.004),ridge=ring(.568,.346,.243,-.013),lower=ring(.453,.279,.209,-.008);
 lower.forEach((v,i)=>{v[1]+=[-.067,.025,-.031,.029,-.059,.029,-.031,.025][i];});
 stock.loft([lower,ridge,upper],[['#f5c38d','#ffe0ae','#f6c697','#ffdfab','#ffe3b8','#f4c28e','#ffe0b3','#e9b27f'],white]);
 stock.mesh(body);return body;
}
function limbModel(group,arm,side){
 // The origins are the joints. Overlapping tips close the fold at the knee and
 // elbow while the actual endpoints continue to follow the current pose.
 const upper=new Paper().loft([
  legRing(-.10,arm?.076:.121,arm?.09:.135),legRing(.17,arm?.116:.160,arm?.133:.176),
  legRing(.70,arm?.093:.111,arm?.096:.131),legRing(1.09,arm?.075:.080,arm?.074:.085)
 ],[coat,coat,coat]).mesh(group);
 const lower=new Paper().loft([
  legRing(-.12,arm?.078:.082,arm?.078:.089),legRing(.22,arm?.09:.099,arm?.089:.098),
  legRing(arm?.65:.52,arm?.070:.071,arm?.078:.078),legRing(1.06,.052,.052)
 ],[coat,coat,sock]).mesh(group);
 let paw;
 if(arm){
  // The mitt extends from wrist to the tracked index knuckle. Its dark folded
  // thumb is part of the same mesh so it cannot drift on a reaching gesture.
  const hand=new Paper();
  hand.loft([legRing(-.18,.046,.055),legRing(.23,.080,.071),legRing(.70,.085,.068),legRing(1.12,.044,.046)],[sock,sock,sock]);
  const thumb=[legRing(.05,.033,.034),legRing(.39,.045,.045),legRing(.63,.024,.028)];
  thumb.forEach((ring,i)=>ring.forEach(p=>{p[0]+=side*(.044+.027*i);p[2]-=.018;}));hand.loft(thumb,[sock,sock]);
  paw=hand.mesh(group);
 }else{
  const foot=new Paper();
  foot.loft([section(0,.027,.061,.051,.060),section(0,-.012,.008,.083,.064),section(0,-.027,-.115,.104,.059),section(0,-.039,-.232,.041,.029)],[sock,sock,sock]);
  paw=foot.mesh(group);
 }
 const ids=arm?(side>0?[11,13,15,19]:[12,14,16,20]):(side>0?[23,25,27,31]:[24,26,28,32]);
 return {ids,arm,upper,lower,paw};
}
export class PaperFox{
 constructor(group){
  this.root=torsoModel(group);
  this.neck=new Paper().loft([legRing(-.10,.147,.15),legRing(.43,.166,.146),legRing(1.06,.13,.14)],[bib,bib]).mesh(group);
  this.head=new T.Group();group.add(this.head);headModel(this.head);
  this.ears=[-1,1].map(side=>earModel(this.head,side));
  this.brush=new T.Group();group.add(this.brush);this.bones=tailModel(this.brush);
  this.limbs=[limbModel(group,true,1),limbModel(group,true,-1),limbModel(group,false,1),limbModel(group,false,-1)];
  this.shadowPaws=this.limbs.filter(limb=>!limb.arm).map(limb=>limb.paw);
  this.shoulders=new T.Vector3();this.across=new T.Vector3();this.rise=new T.Vector3();this.behind=new T.Vector3();
  this.axis=new T.Vector3();this.basis=new T.Matrix4();this.reset();
 }
 reset(){this.lastX=null;this.lag=0;this.tipLag=0;this.earFold=0;}
 segment(mesh,a,b){
  mesh.position.copy(a);this.axis.subVectors(b,a);
  const length=this.axis.length();mesh.scale.y=Math.max(length,.001);
  mesh.quaternion.setFromUnitVectors(up,this.axis.multiplyScalar(1/(length||1)));
 }
 update(pose,dt){
  const j=pose.joints,frame=clamp(dt,0,.05);
  this.root.position.copy(j[23]).lerp(j[24],.5);
  this.shoulders.copy(j[11]).lerp(j[12],.5);this.rise.subVectors(this.shoulders,this.root.position);
  const torsoLength=this.rise.length(),shoulderWidth=this.across.subVectors(j[11],j[12]).length();
  this.rise.normalize();this.across.normalize();this.behind.crossVectors(this.across,this.rise);
  if(this.behind.lengthSq()>.001){
   this.behind.normalize();this.across.crossVectors(this.rise,this.behind).normalize();
   this.root.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.across,this.rise,this.behind));
  }
  this.root.scale.set(clamp(shoulderWidth/.58,.75,1.25),clamp(torsoLength/.59,.48,1.52),1);
  this.head.position.copy(j.head);this.head.position.y-=.037;
  this.segment(this.neck,this.shoulders,this.head.position);
  const step=clamp((j[27].z-j[28].z)/.76,-1,1),lift=pose.lift||0,hx=this.root.position.x;
  const tall=clamp((j.head.y-Math.min(j[27].y,j[28].y)-.86)/.93,0,1);
  const vx=frame&&this.lastX!==null?clamp((hx-this.lastX)/frame,-6,6):0;this.lastX=hx;
  // Only the ears and brush have momentum. All four limbs retarget immediately.
  this.lag+=(step*.22-vx*.090-this.lag)*(1-Math.exp(-frame*8.4));
  this.tipLag+=(this.lag-this.tipLag)*(1-Math.exp(-frame*5.2));
  this.earFold+=((1-tall)*.6+lift*.11-this.earFold)*(1-Math.exp(-frame*12));
  this.head.quaternion.copy(this.root.quaternion);
  if(Number.isFinite(pose.timestamp)&&j[0]&&j[7]&&j[8]){
   const dx=j[7].x-j[8].x,dz=j[7].z-j[8].z;
   if(Math.hypot(dx,dz)>.025){
    const yaw=Math.atan2(-dz,dx),torsoYaw=Math.atan2(this.behind.x,this.behind.z);
    this.head.rotateY(clamp(Math.atan2(Math.sin(yaw-torsoYaw),Math.cos(yaw-torsoYaw)),-1.05,1.05));
    this.head.rotateZ(clamp(Math.atan2(j[7].y-j[8].y,Math.hypot(dx,dz))-.85*Math.asin(clamp(this.across.y,-1,1)),-.48,.48));
   }
  }else if(!Number.isFinite(pose.timestamp))this.head.rotateY(.52+step*.045);
  this.head.rotateX(.04+(1-tall)*.06);
  this.ears.forEach((ear,i)=>{ear.rotation.x=.025+this.earFold+(i?1:-1)*step*.043;ear.rotation.z=(i?-1:1)*(.11+step*.023);});
  this.brush.position.set(.055,.007,.152).applyQuaternion(this.root.quaternion).add(this.root.position);
  this.brush.quaternion.copy(this.root.quaternion);this.brush.rotateY(.86+this.lag*.75);
  this.brush.rotateX(-.14-lift*.13+(1-tall)*.22);this.brush.scale.setScalar(.88);
  this.bones[1].rotation.y=this.lag*.65;this.bones[2].rotation.y=this.tipLag*.71;this.bones[2].rotation.x=step*.092-.06;
  for(const {ids,upper,lower,paw,arm} of this.limbs){
   const [start,hinge,end,tip]=ids;
   this.segment(upper,j[start],j[hinge]);this.segment(lower,j[hinge],j[end]);
   if(arm){this.segment(paw,j[end],j[tip]);continue;}
   paw.position.copy(j[end]);this.axis.subVectors(j[tip],j[end]);
   const planar=Math.hypot(this.axis.x,this.axis.z);
   paw.rotation.set(Math.atan2(this.axis.y,planar||.001),Math.atan2(-this.axis.x,-this.axis.z),0,'YXZ');
   paw.scale.z=clamp(this.axis.length()/.21,.62,1.6);
  }
 }
}
