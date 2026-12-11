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
const clamp=T.MathUtils.clamp,up=new T.Vector3(0,1,0),rightward=new T.Vector3(1,0,0);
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
 for(const name of ['position','normal','color','printUV']){
  const data=new Float32Array(count*3);let offset=0;
  for(const g of list){
   if(g.attributes[name])data.set(g.attributes[name].array,offset);
   offset+=g.attributes.position.count*3;
  }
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
// Project the two painted costume sheets in the local space of each part,
// before posing. Hair, hardware, gloves and shearling keep their vertex paint.
function fabric(g,sheet,project){
 const p=g.attributes.position,uv=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){
  const [u,v]=project(p.getX(i),p.getY(i),p.getZ(i));
  uv.set([u,1-v,sheet],3*i);
 }
 g.setAttribute('printUV',new T.BufferAttribute(uv,3));
 return g;
}
const details=(g,col,row,project)=>fabric(g,2,(x,y,z)=>{
 const [u,v]=project(x,y,z);
 return [(col+.035+.93*clamp(u,0,1))*.5,(row+.035+.93*clamp(v,0,1))*.5];
});

// Individually swept, tapered locks with warm hand-painted edge accents.
function curl(s,i){
 const back=i<5,k=i%5;
 const start=new T.Vector3(s*(back?.017+.04*k:.167),back?-.073:-.062,back?.149:-.072);
 const end=new T.Vector3(s*(back?.065+.057*k:.296),-.223+.03*Math.sin(i*3+s)+.01*k,back?.305-k*.018:.143);
 const mid=start.clone().lerp(end,.56);mid.y-=.04;mid.z+=.025;
 const path=new T.CatmullRomCurve3([start,mid,end]);
 const g=new T.TubeGeometry(path,8,.075,8,false),p=g.attributes.position;
 const v=new T.Vector3(),c=new T.Vector3();
 for(let r=0;r<=8;r++){
  const t=r/8;
  path.getPointAt(t,c);
  for(let j=0;j<9;j++){
   const index=r*9+j;
   v.fromBufferAttribute(p,index).sub(c).multiplyScalar((1-t*t)*.96+.018);
   v.y*=.87;v.x*=.8;v.add(c);v.y+=(i%2?.051:.023)*Math.pow(t,5);
   p.setXYZ(index,v.x,v.y,v.z);
  }
 }
 return paint(weld(g),(v,n)=>mix(C.hair,hex('#a4582b'),(.32+.09*Math.sin(i))*Math.max(0,n.y-n.x*.3)));
}

function headGeometry(){
 const parts=[piece(ball(.212,.222,.202,0,-.053,-.022,22),C.skin)];
 const helmet=lathe([[.001,-.115],[.237,-.113],[.268,-.079],[.277,.034],
  [.272,.108],[.258,.167],[.235,.213],[.191,.259],[.138,.29],[.083,.307],[.024,.318],[.001,.319]],40);
 helmet.scale(1,1,.995);
 parts.push(fabric(piece(helmet,C.teal),1,(x,y)=>{
  const t=clamp((.319-y)/.434,0,1);
  // Keep the painted highlights inside the dome near its curved crown.
  return [.2503+x*.68,.048+t*.878];
 }));
 for(const s of [-1,1]){
  parts.push(piece(ball(.065,.136,.115,s*.252,-.009,.001),C.leather));
  parts.push(piece(ball(.042,.107,.099,s*.303,-.011,.001),C.gold));
  parts.push(piece(ball(.021,.085,.082,s*.333,-.012,.001),hex('#a9511a')));
  parts.push(piece(ball(.02,.069,.066,s*.342,-.013,.001),hex('#f4b54c')));
  parts.push(piece(ball(.009,.036,.035,s*.357,-.013,.002),C.cream));
  for(let i=0;i<2;i++){
   parts.push(piece(ball(.013,.014,.012,s*.24,.022+i*.05,.143),C.gold));
  }
  // Bent leather straps and amber lenses sit above the eyes.
  parts.push(piece(ball(.132,.104,.053,s*.113,.123,-.218),C.leather));
  parts.push(piece(ball(.119,.091,.055,s*.113,.123,-.227),C.gold));
  parts.push(piece(ball(.101,.076,.048,s*.113,.123,-.254),hex('#88431d')));
  parts.push(piece(ball(.071,.04,.014,s*.126,.118,-.293),hex('#ffab26')));
  parts.push(piece(ball(.022,.012,.008,s*.115-.034,.157,-.297),C.cream));
  parts.push(piece(ball(.022,.038,.013,s*.076,-.063,-.211),C.hair));
  parts.push(piece(ball(.008,.01,.006,s*.076-.006,-.054,-.222),C.cream));
  for(let i=0;i<6;i++)parts.push(curl(s,i));
 }
 parts.push(piece(ball(.018,.02,.026,0,-.106,-.211),C.skin));
 return merge(parts);
}

function torsoGeometry(){
 const jacket=lathe([[.001,.02],[.246,.022],[.258,.046],[.252,.09],[.282,.108],[.298,.143],
  [.278,.168],[.273,.208],[.281,.225],[.266,.278],[.284,.33],[.318,.49],[.307,.546],
  [.27,.594],[.192,.638],[.001,.654]],28);
 jacket.scale(1,1,.79);
 const parts=[fabric(piece(jacket,C.jacket),1,(x,y)=>[.75+x*.675,.942-y*1.293])];
 parts.push(details(piece(ball(.248,.183,.194,0,-.025,0),C.navy),0,1,(x,y)=>[x*1.8+.5,.33-y*2]));
 const belt=lathe([[.234,-.035],[.25,-.029],[.252,.032],[.23,.039]],26);
 belt.scale(1,1,.83);parts.push(piece(belt,C.leather));
 // Rolled shearling and double folds of the yellow silk collar.
 for(let i=0;i<3;i++){
  const ring=new T.TorusGeometry(i===0?.208:.19,i===0?.065:.052,10,32);
  ring.rotateX(Math.PI/2);ring.scale(1,1,.94);
  ring.rotateZ(i===1?.12:-.07);ring.translate(0,.582+i*.043,0);
  parts.push(piece(ring,[C.cream,C.scarfDeep,C.scarf][i]));
 }
 parts.push(piece(ball(.087,.07,.082,.145,.66,.165),C.scarf));
 // The crossing strap tucks behind the satchel as the courier leans forward.
 parts.push(box(C.leather,-.025,.36,.232,.062,.684,.038,.732));
 for(const side of [-1,1])parts.push(box(hex('#d79c62'),-.025+.017*side,.36+.016*side,.254,.004,.65,.003,.732));
 parts.push(box(C.gold,-.132,.478,.26,.08,.052,.023,.732));
 parts.push(box(C.leather,-.132,.478,.28,.055,.025,.01,.732));
 return merge(parts);
}
function satchelGeometry(){
 // A rounded leather gusset, with a curved face to catch the light.
 const g=new T.BoxGeometry(.407,.314,.164,12,10,6);
 const p=g.attributes.position;
 const v=new T.Vector3(),c=new T.Vector3();
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);
  c.set(clamp(v.x,-.166,.166),clamp(v.y,-.118,.118),clamp(v.z,-.044,.044));
  v.sub(c).setLength(.038).add(c);
  v.z+=.029*(1-(v.x/.205)**2);
  p.setXYZ(i,v.x,v.y,v.z);
 }
 return details(piece(g,C.leather),0,0,(x,y)=>[.5+x*2.48,.5-y*3.19]);
}
function limbGeometry(profile,color){
 return piece(lathe(profile,18),color);
}
function sleeve(){
 const coat=limbGeometry([[.098,-.09],[.136,.12],[.145,.26],[.127,.44],[.141,.5],[.14,.58],[.12,.67],[.134,.73],[.12,.83]],C.jacket);
 const cuff=limbGeometry([[.117,.75],[.135,.78],[.142,.9],[.117,.984],[.084,1]],C.cream);
 return merge([details(coat,1,0,(x,y)=>[.5+x*3.32,y]),cuff]);
}
function trousers(profile){
 const g=limbGeometry(profile,C.navy);
 return details(g,0,1,(x,y)=>[.49+x*3.46,y]);
}
function shoeGeometry(){
 const canvas=g=>details(piece(g,C.red),1,1,(x,y,z)=>[.53+x*4+z,.78-y*4.6]);
 const parts=[
  canvas(ball(.112,.088,.194,0,.002,-.073,18)),
  canvas(ball(.098,.115,.11,0,.055,0,16)),
  piece(ball(.117,.04,.199,0,-.061,-.076,22),C.cream),
  piece(ball(.115,.021,.193,0,-.089,-.074,20),hex('#ba754b')),
  piece(ball(.107,.052,.079,0,-.016,-.2,16),C.cream),
  box(C.cream,0,.05,.109,.119,.035,.01)
 ];
 for(let i=0;i<4;i++)parts.push(box(C.cream,0,.08+i*.011,-.143+i*.027,.128,.012,.012,.1*(i%2?1:-1)));
 for(let i=0;i<7;i++)parts.push(box(C.leather,0,-.11,-.18+i*.037,.104,.004,.008));
 return merge(parts);
}
function glove(){
 const parts=[piece(ball(.084,.61,.076,0,.345,0),C.leather),
  piece(ball(.042,.32,.04,.064,.35,.022,10),hex('#8c462a'))];
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.037,y=.74-.045*Math.abs(i-1);
  parts.push(piece(ball(.024,.25,.052,x,y,0,8),hex('#6b3726')));
  parts.push(piece(ball(.021,.14,.046,x,y+.16,0,8),C.skin));
 }
 return merge(parts);
}
let cache;
function geometries(){
 return cache??={
  head:headGeometry(),torso:torsoGeometry(),bag:satchelGeometry(),
  neck:limbGeometry([[.108,0],[.111,1]],C.skin),
  upperArm:sleeve(),
  lowerArm:merge([limbGeometry([[.083,-.06],[.09,.28],[.07,.8],[.067,1.05]],C.skin),
   limbGeometry([[.077,.64],[.088,.68],[.072,.76],[.083,.81],[.081,1.04]],C.leather),
   limbGeometry([[.086,.665],[.089,.694],[.082,.716]],hex('#bc7d41'))]),
  thigh:trousers([[.125,-.14],[.15,.15],[.151,.38],[.142,.56],[.129,.75],[.14,.8],[.113,.95],[.109,1.06]]),
  shin:merge([trousers([[.103,-.04],[.12,.22],[.107,.4],[.092,.58],[.114,.64],[.096,.72],[.103,.78],[.079,.87]]),
    limbGeometry([[.069,.79],[.062,1.03]],C.cream)]),
  hand:glove(),
  foot:shoeGeometry(),elbow:piece(ball(.089,.086,.086),C.skin),
  shoulder:details(piece(ball(.137,.131,.136),C.jacket),1,0,(x,y)=>[.5+x*3,.5-y*3]),
  knee:details(piece(ball(.11,.11,.11),C.navy),0,1,(x,y)=>[.5+x*4,.5-y*4])
 };
}

// Painted local colors carry most of the light. Soft cel bands, bounced
// skylight and a narrow warm rim follow the moving surfaces in camera space.
let suitMaterial,inkMaterial,ribbonMaterial;
function suit(){
 if(suitMaterial)return suitMaterial;
 const material=new T.MeshBasicMaterial({vertexColors:true});
 const sheets=['flight-kit','details'].map(name=>{
  const ready={value:0};
  const texture=new T.TextureLoader().load(new URL('./assets/'+name+'.webp',import.meta.url).href,()=>{ready.value=1;});
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=2;
  return {map:{value:texture},ready};
 });
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   kit:sheets[0].map,cloth:sheets[1].map,kitReady:sheets[0].ready,clothReady:sheets[1].ready
  });
  shader.vertexShader='attribute vec3 printUV;varying vec3 garment;varying vec3 nView;\n'+
   shader.vertexShader.replace('#include <begin_vertex>',`
    garment=printUV;
    nView=normalize(normalMatrix*normal);
    #include <begin_vertex>`);
  shader.fragmentShader=`
   uniform sampler2D kit,cloth;
   uniform float kitReady,clothReady;
   varying vec3 garment,nView;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 n=normalize(nView);
   vec3 base=outgoingLight;
   if(garment.z>1.5)base=mix(base,texture2D(cloth,garment.xy).rgb,clothReady);
   else if(garment.z>.5)base=mix(base,texture2D(kit,garment.xy).rgb,kitReady);
   float facing=dot(n,vec3(-.68,.71,.18));
   vec3 sunlight=mix(vec3(.49,.47,.61),vec3(1.02,.96,.94),smoothstep(-.38,-.24,facing));
   sunlight+=vec3(.27,.22,.14)*smoothstep(.39,.56,facing);
   float rim=pow(1.-clamp(n.z,0.,1.),3.);
   outgoingLight=base*sunlight+vec3(.56,.34,.116)*rim*smoothstep(-.1,.57,facing);
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'updraft-gouache-v1';
 return suitMaterial=material;
}

// Inverted-hull outline: back faces pushed out along the normal by a fixed
// number of pixels, whatever the distance.
function ink(){
 if(inkMaterial)return inkMaterial;
 const m=new T.MeshBasicMaterial({color:'#412633',side:T.BackSide});
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
   #ifdef USE_SKINNING
    vec3 inkNormal=objectNormal;
   #else
    vec3 inkNormal=normal;
   #endif
   vec4 mvPosition=modelViewMatrix*vec4(transformed,1.0);
   mvPosition.xyz+=normalize(normalMatrix*inkNormal)*.00156*clamp(-mvPosition.z,1.5,26.0);
   gl_Position=projectionMatrix*mvPosition;`);
 };
 m.customProgramCacheKey=()=>'updraft-ink';
 return inkMaterial=m;
}
function part(parent,geometry){
 // Every part needs the attribute, including solid metal and leather, so
 // drawing a textured mesh before a plain one cannot leak attribute state.
 if(!geometry.attributes.printUV)geometry.setAttribute('printUV',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3));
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
  this.points=Array.from({length:this.n},()=>new T.Vector3());this.velocity=this.points.map(()=>new T.Vector3());
  this.d=new T.Vector3();this.side=new T.Vector3();this.q=new T.Quaternion();this.goal=new T.Vector3();
  // Pleat the silk across its width, with a narrow ochre hem and forked tip.
  this.fold=[-1,-.86,-.43,.01,.36,.88,1];
  this.lift=[0,.01,.09,-.08,.11,.015,0];
  this.crease=new T.Vector3();
  const columns=this.fold.length;
  const g=new T.BufferGeometry(),colors=new Float32Array(this.n*columns*3),index=[];
  for(let i=0;i<this.n;i++){
   const k=i/(this.n-1),c=mix(C.scarf,C.scarfDeep,k*.44);
   for(let j=0;j<columns;j++){
    const at=i*columns+j;
    const tint=[.36,.78,.93,.61,1.1,1,.49][j];
    colors.set([c.r*tint,c.g*tint*tint,c.b*tint],at*3);
    if(i<this.n-1&&j<columns-1)index.push(at,at+1,at+columns,at+1,at+1+columns,at+columns);
   }
  }
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('color',new T.BufferAttribute(colors,3));g.setIndex(index);
  this.geometry=g;
  this.mesh=new T.Mesh(g,ribbonMaterial??=toon({rim:.19,rimColor:'#ffe290',flat:false,side:T.DoubleSide,bands:[92,171,236]}));
  this.mesh.castShadow=true;this.mesh.frustumCulled=false;parent.add(this.mesh);
  this.ready=false;
 }
 reset(){this.ready=false;}
 place(anchor){
  for(let i=0;i<this.n;i++){this.points[i].set(anchor.x+i*this.segment*.76,anchor.y,anchor.z+i*this.segment*.65);this.velocity[i].set(0,0,0);}
  this.ready=true;
 }
 step(anchor,dt,time,wind,behind){
  if(!this.ready||this.points[0].distanceToSquared(anchor)>1.75)this.place(anchor);
  if(!dt){this.d.subVectors(anchor,this.points[0]);for(const point of this.points)point.add(this.d);}
  const h=Math.min(dt,1/30);
  this.points[0].copy(anchor);
  if(h>0){
   const angle=this.drift*.039+.09*Math.sin(time*3.3+this.phase);
   const breeze=Math.min(1,wind/18);
   // A spring toward the wake models bending stiffness. Restore the length of
   // each link from the collar out so the silk never stretches on a sidestep.
   for(let i=1;i<this.n;i++){
    const p=this.points[i],v=this.velocity[i],k=i/(this.n-1),wave=time*7.7+this.phase-k*6;
    // When the courier tumbles, the train of silk follows the turning
    // shoulders and falls to the ground instead of blowing through the face.
    if(behind){
     const d=i*this.segment,reach=d*(.88-.37*k);
     this.goal.set(anchor.x+behind.x*reach+.07*k*Math.sin(wave),
      Math.max(.05,anchor.y-d*(.42+.45*k)),anchor.z+behind.z*reach+.25*k);
     p.lerp(this.goal,1-Math.exp(-dt*15));
     v.set(0,0,0);
     continue;
    }
    this.goal.set(Math.sin(angle)+.1*Math.sin(wave),.14+.42*breeze-.58*(1-breeze)+.15*Math.sin(time*4)+Math.sin(wave)*.48+this.phase*.085,Math.cos(angle));
    this.goal.setLength(this.segment).add(this.points[i-1]);
    this.d.subVectors(this.goal,p);
    v.addScaledVector(this.d,460*h).multiplyScalar(Math.exp(-h*21));
    p.addScaledVector(v,h);
    const prev=this.points[i-1];
    this.d.subVectors(p,prev);
    this.d.x=Math.max(.012,this.d.x);
    this.d.z=Math.max(.023,this.d.z);
    this.d.setLength(this.segment);
    p.copy(prev).add(this.d);
    v.addScaledVector(this.d,-v.dot(this.d)/(this.segment*this.segment));
   }
  }
  const pos=this.geometry.attributes.position.array;
  for(let i=0;i<this.n;i++){
   const k=i/(this.n-1),a=this.points[Math.max(0,i-1)],b=this.points[Math.min(this.n-1,i+1)];
   this.d.subVectors(b,a).normalize();this.side.crossVectors(this.d,up);
   if(this.side.lengthSq()<1e-4)this.side.set(1,0,0);this.side.normalize();
   this.side.applyQuaternion(this.q.setFromAxisAngle(this.d,1.04+.42*k*Math.sin(time*7+this.phase-i*.31)));
   const w=this.width*(1-.3*k)*.5,p=this.points[i];
   this.crease.crossVectors(this.side,this.d);
   for(let j=0;j<this.fold.length;j++){
    const at=(i*this.fold.length+j)*3;
    const cross=w*this.fold[j],fold=w*this.lift[j];
    const notch=i===this.n-1?(1-Math.abs(this.fold[j]))*this.segment*.85:0;
    pos[at]=p.x+this.side.x*cross+this.crease.x*fold-this.d.x*notch;
    pos[at+1]=p.y+this.side.y*cross+this.crease.y*fold-this.d.y*notch;
    pos[at+2]=p.z+this.side.z*cross+this.crease.z*fold-this.d.z*notch;
   }
  }
  this.geometry.attributes.position.needsUpdate=true;this.geometry.computeVertexNormals();
 }
}

// ---------------------------------------------------------------- the courier
export class Courier{
 constructor(group){
  const G=geometries();
  this.root=new T.Group();group.add(this.root);outline(part(this.root,G.torso));
  this.bag=outline(part(this.root,G.bag));
  this.neck=outline(part(group,G.neck));
  this.head=new T.Group();group.add(this.head);outline(part(this.head,G.head));
  this.limbs=[[true,1],[true,-1],[false,1],[false,-1]].map(([arm,side])=>{
   const upper=outline(part(group,arm?G.upperArm:G.thigh)),lower=outline(part(group,arm?G.lowerArm:G.shin));
   const endMesh=outline(part(group,arm?G.hand:G.foot)),joint=outline(part(group,arm?G.elbow:G.knee)),cap=arm?outline(part(group,G.shoulder)):null;
   const ids=arm?(side>0?[11,13,15,19]:[12,14,16,20]):(side>0?[23,25,27,31]:[24,26,28,32]);
   return {ids,arm,upper,lower,endMesh,joint,cap};
  });
  this.shoes=this.limbs.filter(limb=>!limb.arm).map(limb=>limb.endMesh);
  this.scarf=[new ScarfTail(group,1.42,.209,0,24,19),new ScarfTail(group,1.05,.142,2.1,19,16)];
  this.anchors=[new T.Vector3(.14,.61,.2),new T.Vector3(.12,.6,.2)];this.anchor=new T.Vector3();
  this.shoulders=new T.Vector3();this.across=new T.Vector3();this.rise=new T.Vector3();this.behind=new T.Vector3();
  this.axis=new T.Vector3();this.normal=new T.Vector3();this.tangent=new T.Vector3();this.basis=new T.Matrix4();this.reset();
 }
 reset(){this.scarf.forEach(tail=>tail.reset());}
 segment(mesh,a,b){
  mesh.position.copy(a);this.axis.subVectors(b,a);
  const length=this.axis.length();mesh.scale.y=Math.max(length,.001);
  if(length<.001)return;
  // Give the seams a stable orientation through a fully vertical stride.
  this.axis.divideScalar(length);
  this.normal.crossVectors(Math.abs(this.axis.x)>.985?up:rightward,this.axis).normalize();
  this.tangent.crossVectors(this.axis,this.normal);
  mesh.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.tangent,this.axis,this.normal));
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
  this.bag.position.set(.145+.021*step,.109+.022*step*step,.296);
  this.bag.rotation.set(-.07+.093*step,.24,-.16-.1*step);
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
   if(arm){
    this.segment(endMesh,j[end],j[tip]);
    endMesh.scale.y=clamp(endMesh.scale.y,.124,.17);
    // Both gloves share one mesh. Keep the thumbs facing inward.
    endMesh.scale.x=(tracked?1:-1)*(end===15?1:-1);
    continue;
   }
   endMesh.position.copy(j[end]);this.axis.subVectors(j[tip],j[end]);
   // The webcam sometimes puts toes and heels in the same depth plane.
   // Stabilize the boot orientation only, never the tracked collision pose.
   if(tracked){
    this.axis.z=Math.min(-.18,this.axis.z);
    this.axis.x=clamp(this.axis.x,-.07,.07);
    this.axis.y=clamp(this.axis.y,-.135,.085);
   }
   const planar=Math.hypot(this.axis.x,this.axis.z);
   endMesh.rotation.set(Math.atan2(this.axis.y,planar||.001),Math.atan2(-this.axis.x,-this.axis.z),0,'YXZ');
   endMesh.scale.z=clamp(this.axis.length()/.21,.9,1.26);
  }
 }
 // Runs after the courier's world matrices are current.
 updateScarf(dt,time,wind,fall){
  this.scarf.forEach((tail,i)=>tail.step(this.root.localToWorld(this.anchor.copy(this.anchors[i])),dt,time,wind,fall?this.behind:null));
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
  this.lastPose=pose;
  this.courier.update(pose);this.time+=dt;
  this.group.updateMatrixWorld(true);
  this.courier.updateScarf(dt,this.time,this.wind,pose.fall);
  const boxes=bodyBoxes(collisionPose);
  if(this.hitboxes.visible)boxes.forEach((b,i)=>{const m=this.outlines[i];m.position.copy(b.min).add(b.max).multiplyScalar(.5);m.scale.copy(b.max).sub(b.min);});
  return boxes;
 }
}
