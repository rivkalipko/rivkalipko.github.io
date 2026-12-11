import * as T from './vendor/three.module.js';

// Shared look for every object in Updraft: flat-shaded toon surfaces with a
// soft rim, unlit emissive parts, and additive glow points for anything that
// gives off light. Keeping them in one place keeps the whole world coherent.

export function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

export const shapes={
 box:new T.BoxGeometry(1,1,1),
 cone:new T.ConeGeometry(.5,1,7),
 cone5:new T.ConeGeometry(.5,1,5),
 peak:new T.ConeGeometry(.5,1,4),
 tube:new T.CylinderGeometry(.5,.5,1,7),
 tube10:new T.CylinderGeometry(.5,.5,1,10),
 taper:new T.CylinderGeometry(.36,.5,1,7),
 rock:new T.IcosahedronGeometry(.5,0),
 boulder:new T.IcosahedronGeometry(.5,1),
 ball:new T.SphereGeometry(.5,10,7),
 dome:new T.SphereGeometry(.5,10,5,0,Math.PI*2,0,Math.PI/2),
 disc:new T.CylinderGeometry(.5,.5,1,12),
 ring:new T.TorusGeometry(.5,.06,5,16),
 shard:new T.OctahedronGeometry(.5)
};
for(const g of Object.values(shapes))g.userData.shared=true;

const ramps=new Map();
function toonRamp(bands=[92,170,255]){
 const key=bands.join();
 if(ramps.has(key))return ramps.get(key);
 // Three bands: shade, half-light and light. Nearest filtering keeps the steps crisp.
 const data=new Uint8Array(bands.flatMap(v=>[v,v,v,255]));
 const ramp=new T.DataTexture(data,bands.length,1,T.RGBAFormat);
 ramp.minFilter=ramp.magFilter=T.NearestFilter;ramp.generateMipmaps=false;ramp.needsUpdate=true;
 ramps.set(key,ramp);return ramp;
}

// A toon material with a view-dependent rim. The rim catches the sun on
// silhouettes so the courier and the obstacles separate from the dusk.
export function toon({color=0xffffff,vertexColors=true,rim=.22,rimColor='#ffb98c',flat=true,side=T.FrontSide,bands}={}){
 const m=new T.MeshToonMaterial({color,vertexColors,gradientMap:toonRamp(bands),side});
 m.flatShading=flat;
 const rimValue={value:new T.Color(rimColor).multiplyScalar(rim)};
 m.userData.rim=rimValue;
 m.onBeforeCompile=shader=>{
  shader.uniforms.rimColor=rimValue;
  shader.fragmentShader='uniform vec3 rimColor;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
   'float rimFacing=1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);\n'+
   'outgoingLight+=rimColor*smoothstep(0.52,0.9,rimFacing);\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>'updraft-toon';
 return m;
}

// Emissive parts (runway lights and markers) ignore lighting.
export function unlit(options={}){return new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,...options});}

// Bake many small parts into one colored, non-indexed mesh.
export class Builder{
 constructor(){this.positions=[];this.normals=[];this.colors=[];this.o=new T.Object3D();this.v=new T.Vector3();this.n=new T.Matrix3();this.c=new T.Color();}
 get empty(){return this.positions.length===0;}
 put(shape,color,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
  const g=typeof shape==='string'?shapes[shape]:shape,o=this.o;
  o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.scale.set(w,h,d);o.updateMatrix();this.n.getNormalMatrix(o.matrix);
  const a=g.attributes,c=this.c.set(color),count=g.index?g.index.count:a.position.count;
  for(let i=0;i<count;i++){
   const j=g.index?g.index.getX(i):i;
   this.v.fromBufferAttribute(a.position,j).applyMatrix4(o.matrix);this.positions.push(this.v.x,this.v.y,this.v.z);
   this.v.fromBufferAttribute(a.normal,j).applyNormalMatrix(this.n);this.normals.push(this.v.x,this.v.y,this.v.z);
   this.colors.push(c.r,c.g,c.b);
  }
 }
 // A triangle is visible from both sides; its normal faces the camera's side (+Z / up).
 tri(color,a,b,c){
  const ab=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),ac=new T.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
  const n=ab.cross(ac).normalize();
  if(n.y<0||(Math.abs(n.y)<.2&&n.z<0)){[b,c]=[c,b];n.negate();}
  const col=this.c.set(color);
  for(const p of [a,b,c]){this.positions.push(p[0],p[1],p[2]);this.normals.push(n.x,n.y,n.z);this.colors.push(col.r,col.g,col.b);}
 }
 quad(color,a,b,c,d){this.tri(color,a,b,c);this.tri(color,a,c,d);}
 geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  g.computeBoundingSphere();return g;
 }
 mesh(material,{cast=true,receive=true}={}){const m=new T.Mesh(this.geometry(),material);m.castShadow=cast;m.receiveShadow=receive;return m;}
}

// Glow points: every light source is a soft additive disc sized in metres.
const glowVertex=`
attribute float size;
attribute vec4 tint;
uniform float scale;
varying vec4 vTint;
#include <fog_pars_vertex>
void main(){
 vTint=tint;
 vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
 gl_PointSize=min(480.0,size*scale/max(.2,-mvPosition.z));
 gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
}`;
const glowFragment=`
varying vec4 vTint;
uniform float hot;
#include <fog_pars_fragment>
void main(){
 vec2 p=gl_PointCoord*2.0-1.0;float d=dot(p,p);
 if(d>1.0)discard;
 float halo=exp(-d*4.2)*(1.0-d);
 float core=exp(-d*28.0);
 float a=(halo*.85+core*hot)*vTint.a;
 #ifdef USE_FOG
  a*=(1.0-smoothstep(fogNear,fogFar,vFogDepth))*smoothstep(1.2,5.5,vFogDepth);
 #endif
 vec3 color=mix(vTint.rgb,vec3(1.0),core*hot*.75);
 #ifdef SOFT_BLEND
  gl_FragColor=vec4(vTint.rgb,(halo*1.1)*vTint.a);
 #else
  gl_FragColor=vec4(color,clamp(a,0.,1.));
 #endif
 #include <colorspace_fragment>
}`;
const glowMaterials=[];
let glowScale=800;
export function glowMaterial({soft=false,hot=1}={}){
 const key=soft+':'+hot;
 let m=glowMaterials.find(item=>item.userData.key===key);
 if(m)return m;
 m=new T.ShaderMaterial({
  uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{scale:{value:glowScale},hot:{value:hot}}]),
  vertexShader:glowVertex,fragmentShader:glowFragment,fog:true,transparent:true,depthWrite:false,
  blending:soft?T.NormalBlending:T.AdditiveBlending,defines:soft?{SOFT_BLEND:''}:{}
 });
 m.userData.key=key;glowMaterials.push(m);return m;
}
// Keep a point's world size constant: drawing-buffer height over the frustum height at 1 m.
export function setGlowScale(bufferHeight,fov){
 glowScale=bufferHeight/(2*Math.tan(fov*Math.PI/360));
 for(const m of glowMaterials)m.uniforms.scale.value=glowScale;
}

export class Glows{
 constructor(capacity,options={}){
  this.capacity=capacity;this.count=0;this.c=new T.Color();
  this.position=new Float32Array(capacity*3);this.size=new Float32Array(capacity);this.tint=new Float32Array(capacity*4);
  const g=this.geometry=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(this.position,3));
  g.setAttribute('size',new T.BufferAttribute(this.size,1));
  g.setAttribute('tint',new T.BufferAttribute(this.tint,4));
  g.setDrawRange(0,0);
  this.points=new T.Points(g,glowMaterial(options));this.points.frustumCulled=false;this.points.renderOrder=options.order??2;
  if(options.dynamic)for(const a of Object.values(g.attributes))a.setUsage(T.DynamicDrawUsage);
 }
 set(i,x,y,z,size,color,alpha=1){
  if(i>=this.capacity)return;
  this.position[i*3]=x;this.position[i*3+1]=y;this.position[i*3+2]=z;this.size[i]=size;
  const c=typeof color==='number'||typeof color==='string'?this.c.set(color):color;
  this.tint[i*4]=c.r;this.tint[i*4+1]=c.g;this.tint[i*4+2]=c.b;this.tint[i*4+3]=alpha;
 }
 add(x,y,z,size,color,alpha=1){this.set(this.count,x,y,z,size,color,alpha);this.count=Math.min(this.capacity,this.count+1);}
 alpha(i,value){this.tint[i*4+3]=value;}
 commit(count=this.count){
  this.count=count;this.geometry.setDrawRange(0,count);
  for(const a of Object.values(this.geometry.attributes))a.needsUpdate=true;
  if(count)this.geometry.computeBoundingSphere();
 }
}

// A circular fade used for soft contact shadows under the courier and props.
let contact;
export function contactTexture(){
 if(contact)return contact;
 const size=64,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,r2=((x+.5-size/2)/(size/2))**2+((y+.5-size/2)/(size/2))**2;
  pixels[i]=pixels[i+1]=pixels[i+2]=255;pixels[i+3]=Math.round(255*Math.max(0,1-r2)**2.2);
 }
 contact=new T.DataTexture(pixels,size,size);contact.magFilter=contact.minFilter=T.LinearFilter;contact.needsUpdate=true;return contact;
}
