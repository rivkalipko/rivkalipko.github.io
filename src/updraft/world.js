import * as T from './vendor/three.module.js';
import {Archipelago} from './skyports.js';
import {Builder,contactTexture} from './look.js';
import {PLAYER_Z,SKY_PORTS} from './rules.js';

const ivory = '#fff1cd', ink = '#203858', red = '#ed4636', teal = '#087e90', gold = '#ffb22c';
const deckLength = 24;
const material = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
let markers,stoneMap;

function post(b,x,y,z,height){
 b.put('tube10',ink,x,y+height/2,z,.105,height,.105);
 b.put('tube10',gold,x,y+height,z,.16,.1,.16);
}

function texture(name){
 const map=new T.TextureLoader().load(new URL('./assets/'+name+'.webp',import.meta.url).href);
 map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return map;
}

// One continuous painting across the paving, paint and kerbs. Keeping UVs
// in the tile's local space makes the brush marks travel with the slabs.
function runway(){
 const b=new Builder();
 for(let section=0;section<8;section++){
  const z=-10.5+section*3;
  // Short sections keep the deck underside from spanning the camera's
  // near plane and drawing across the runner at long view distances.
  b.put('box','#784f46',0,-.31,z,8.88,.48,3);
  for(let lane=-1;lane<=1;lane++){
   const x=lane*2.55;
   const paint=['#e9e5e7','#e3e0df','#e9e6e2','#e9e1da'][(section+lane+1)%4];
   b.put('box',paint,x,-.05,z,2.54,.1,2.986);
   b.put('box','#f8f6f3',x,.001,z-1.473,2.54,.002,.032);
  }
  for(const side of [-1,1]){
   b.put('box','#477da9',side*1.275,.007,z,.064,.012,1.53);
   b.put('box','#255282',side*3.78,.01,z,.093,.02,3);
   b.put('box','#a57056',side*3.666,.006,z,.024,.012,3);
   b.put('box','#fff8f4',side*4.126,-.05,z,.61,.16,3);
   b.put('box','#cd9356',side*4.43,-.02,z,.033,.13,3);
   const point=(edge,dz)=>[side*(3.84+edge*.564),.037,z+dz];
   for(const [at,color] of [[-1.48,'#db4838'],[.02,'#346497']]){
    b.quad(color,point(0,at),point(1,at+.52),point(1,at+1.18),point(0,at+.66));
   }
  }
 }
 stoneMap??=texture('stone');
 const stone=new T.MeshLambertMaterial({map:stoneMap,vertexColors:true,side:T.DoubleSide});
 // Slow pools of cool shade with warm edges, like passing under cloud banks.
 stone.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 pave;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\npave = position.xz;');
  shader.fragmentShader='varying vec2 pave;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   float phase=pave.y*.2617994+pave.x*.46;
   float shade=smoothstep(.59,1.22,sin(phase)+.26*sin(phase*3.+pave.x*.55)+.28*cos(phase*2.-pave.x));
   outgoingLight*=mix(vec3(1.0),vec3(.59,.69,.91),shade);
   #include <opaque_fragment>`);
 };
 const mesh=b.mesh(stone,{cast:false});
 const pos=mesh.geometry.attributes.position,uv=new Float32Array(pos.count*2);
 for(let i=0;i<pos.count;i++){
  uv[2*i]=(pos.getX(i)+4.5)/6;
  uv[2*i+1]=(pos.getZ(i)+12)/6;
 }
 mesh.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
 return mesh;
}

function finishGate(){
 const g=new T.Group(),b=new Builder();
 for(const s of [-1,1]){
  post(b,s*4,0,0,5.75);
  b.put('ball',gold,s*4,5.85,0,.42,.42,.42);
 }
 for(let k=0;k<24;k++){
  const x=(k-11.5)/3;
  for(let j=0;j<3;j++){
   const color=(k+j)%2?ink:ivory;
   b.put('box',color,x,4.55+j/3,0,1/3,.334,.1);
   b.put('box',color,x,.025,j/3,1/3,.032,.334);
  }
 }
 g.add(b.mesh(material));
 return g;
}

// Bake the hardware and timber into one draw per obstacle. Plain faces use
// a negative UV coordinate, so their enamel retains its solid color.
let cargo;
function cargoMaterial(){
 if(cargo)return cargo;
 const m=cargo=new T.MeshLambertMaterial({map:texture('cedar'),vertexColors:true});
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   if(vMapUv.x>=0.)diffuseColor*=texture2D(map,vMapUv);
  `);
 };
 return m;
}

function obstacle(kind){
 const b=new Builder(),paint=new Builder(),g=new T.Group(),woodFaces=[];
 const crate=(x,y,w,h,d)=>{
  const wood=new T.BoxGeometry(w,h,d),uv=wood.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)*(h>.8?1:.5));
  woodFaces.push({start:b.positions.length/3,wood});
  b.put(wood,'#fdb897',x,y+h/2,0);
  for(const s of [-1,1]){
   b.put('box','#693831',x+s*w*.41,y+h/2,0,.135,h+.02,d+.072);
   for(const end of [-1,1]){
    const c=x+s*w*.41,r=y+h/2+end*h*.34;
    b.put('box','#b97738',c,r,0,.153,.145,d+.09);
    b.put('disc','#ffda7c',c,r,d*.5+.053,.065,.022,.065,Math.PI/2);
   }
   // Stand the trim proud of the cedar. A full-width cap used to
   // compete with the wood for the same pixels when viewed from above.
   for(const edge of [-1,1]){
    b.put('box','#e5a055',x,y+h/2+s*(h*.5-.033),edge*(d*.5+.01),w+.025,.08,.026);
   }
  }
 };
 if(kind==='sign'){
  for(const s of [-1,1]){
   post(b,1.23*s,0,0,2.36);
   b.put('box',ink,s*1.23,.14,0,.18,.28,.32);
   b.put('box',gold,s*1.23,.25,0,.185,.08,.33);
  }
  b.put('box','#164776',0,2.1,0,2.46,.81,.4);
  b.put('box',teal,0,2.62,0,2.55,.3,.54);
  for(const s of [-1,1]){
   b.put('box','#175498',s*1.025,2.72,0,.5,.18,.71,0,0,.23*s);
   b.put('box',red,s*1.18,2.82,0,.145,.32,.62,0,0,-.12*s);
  }
  for(const s of [-1,1])b.put('box',ivory,s*1.03,2.25,0,.11,1.1,.55);
  b.put('box',gold,0,1.71,0,2.48,.10,.47);
  for(const s of [-1,1]){
   b.put('box',gold,s*1.03,2.7,0,.14,.09,.6);
   b.put('box',ink,s*1.03,2.36,.301,.125,.225,.05);
   b.put('disc',gold,s*1.03,2.33,.345,.087,.027,.087,Math.PI/2);
   b.put('box',ivory,0,2.095+s*.298,.209,1.91,.022,.01);
  }
  for(let i=0;i<12;i++){
   const x=(i-5.5)*.15;
   b.put('box',[red,ivory,ink,ivory][i%4],x,2.61,.276,.149,.112,.017);
  }
  for(const x of [-.64,0,.64])for(const s of [-1,1])paint.put('box','#fbffff',x+s*.117,2.09,.217,.38,.119,.02,0,0,s*.74);
 }else if(kind==='bramble'){
  crate(0,.02,1.66,1.4,1.06);crate(0,1.45,1.63,1.35,1.04);
  for(const y of [.72,2.12]){
   paint.put('box',ink,0,y,.581,.957,.957,.025,0,0,Math.PI/4);
   paint.put('box',ivory,0,y,.601,.909,.909,.014,0,0,Math.PI/4);
   paint.put('box',red,0,y,.615,.848,.848,.01,0,0,Math.PI/4);
   for(const a of [-1,1])paint.put('box',ivory,0,y,.626,.748,.147,.023,0,0,a*.785);
  }
 }else{
  const wide=kind==='barrier',width=wide?2.12:1.72,height=wide?.59:.55,depth=wide?.66:1.03;
  crate(0,.01,width,height,depth);
  paint.put('box',gold,0,.3,depth/2+.048,width*.69,.447,.045);
  paint.put('box',ink,0,.3,depth/2+.069,width*.67,.402,.02);
  // Repeat the jump symbol on the lid so it stays readable from Wide.
  paint.put('box',ink,0,height+.019,0,width*.66,.016,depth*.69);
  for(const x of [-.4,0,.4])for(const s of [-1,1]){
   paint.put('box','#ffdf50',x+s*.08,.31,depth/2+.087,.26,.09,.024,0,0,-s*.75);
   paint.put('box','#ffdf50',x+s*.08,height+.036,0,.26,.09,.012,-Math.PI/2,0,-s*.75);
  }
 }
 // Use the existing limestone grain for scuffs on the painted warning signs.
 markers??=new T.MeshBasicMaterial({vertexColors:true,map:stoneMap,toneMapped:false});
 const signs=paint.mesh(markers,{cast:false,receive:false});
 const coords=signs.geometry.attributes.position,uv=new T.BufferAttribute(new Float32Array(coords.count*2),2);
 for(let i=0;i<coords.count;i++)uv.setXY(i,coords.getX(i)*.6,coords.getY(i)*.6);
 signs.geometry.setAttribute('uv',uv);
 const frame=b.mesh(woodFaces.length?cargoMaterial():material);
 if(woodFaces.length){
  const mapUV=new T.BufferAttribute(new Float32Array(frame.geometry.attributes.position.count*2).fill(-1),2);
  for(const {start,wood} of woodFaces){
   for(let i=0;i<wood.index.count;i++)mapUV.copyAt(start+i,wood.attributes.uv,wood.index.getX(i));
  }
  frame.geometry.setAttribute('uv',mapUV);
 }
 g.add(frame,signs);
 g.traverse(o=>{if(o.geometry)o.geometry.userData.shared=true;});
 return g;
}

export class SkyWorld{
 constructor(game){
  this.game=game;this.travel=0;this.time=0;
  const {scene,sun,hemi}=game;
  scene.fog=new T.Fog('#c7e7fc',23,142);
  scene.background=new T.Color('#82cff8');
  new T.TextureLoader().load('./assets/sky.webp',texture=>{
   texture.colorSpace=T.SRGBColorSpace;
   scene.background=texture;
   this.fitBackdrop();
  });
  sun.color.set('#fff2d3');sun.intensity=2.25;
  sun.target.position.set(0,0,-10);scene.add(sun.target);
  sun.position.set(-27,39,-22);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:24,bottom:-22,near:1,far:110});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00025;sun.shadow.normalBias=.016;
  hemi.color.set('#e1f4ff');hemi.groundColor.set('#bcc7ff');hemi.intensity=1.95;
  this.sunTint=new T.Color('#fff2d3');
  this.skyTint=new T.Color('#ffffff');
  const section=runway();
  this.deck=Array.from({length:7},()=>{const tile=section.clone();scene.add(tile);return tile;});
  this.finish=finishGate();scene.add(this.finish);this.finish.visible=false;
  this.archipelago=new Archipelago(scene);
  this.obstacles=new Map();
  this.resetTrail();
 }
 fitBackdrop(){
  const texture=this.game.scene.background;
  if(!texture.isTexture)return;
  const aspect=this.game.camera.aspect/(texture.image.width/texture.image.height);
  texture.repeat.set(Math.min(1,aspect),Math.min(1,1/aspect));
  texture.offset.set((1-texture.repeat.x)/2,(1-texture.repeat.y)*.46);
 }
 resetTrail(){
  this.travel=0;this.places=[];this.districtLabel=SKY_PORTS[0];this.finish.visible=false;
  this.sunTint.set('#fff2d3');
  this.port=0;
  this.skyTint.set('#ffffff');
  this.archipelago.reset();
 }
 planPlace(at,place){
  this.places.push({at,place});
 }
 setQuality(value){
  this.low=value==='fast';
  const shadow=this.game.sun.shadow,size=value==='detail'?2048:1024;
  if(shadow.mapSize.x!==size){shadow.map?.dispose();shadow.map=null;shadow.mapSize.set(size,size);}
 }
 groundShadow(){
  const contact=contactTexture();
  this.footShadowPoint=new T.Vector3();
  const patch=new T.PlaneGeometry(.5,.62);patch.rotateX(-Math.PI/2);
  this.footShadows=Array.from({length:2},()=>{
   const mesh=new T.Mesh(patch,new T.MeshBasicMaterial({color:'#122c50',map:contact,transparent:true,depthWrite:false}));
   mesh.visible=false;this.game.scene.add(mesh);return mesh;
  });
  return new T.Mesh(new T.PlaneGeometry(1.5,1.3),new T.MeshBasicMaterial({color:'#142846',map:contact,transparent:true,opacity:.5,depthWrite:false}));
 }
 placeFootShadows(avatar,ground){
  for(const [i,spot] of this.footShadows.entries()){
   const shoe=avatar?.shoes?.[i];
   spot.visible=!!shoe&&avatar.group.visible;
   if(!spot.visible)continue;
   const pos=shoe.getWorldPosition(this.footShadowPoint),height=Math.max(0,pos.y-ground-.08);
   spot.visible=height<.64;
   if(spot.visible){spot.position.set(pos.x,ground+.025,pos.z-.04);spot.material.opacity=.76*(1-height/.64)**2;spot.scale.setScalar(.8+height*.6);}
  }
 }
 update(dt,speed){
  this.time+=dt;this.travel+=dt*speed;
  while(this.places.length&&this.places[0].at<=this.travel){
   this.districtLabel=this.places.shift().place;
   const tint=['#fff2d3','#fffadf','#ffbd8c','#fff4de'][SKY_PORTS.indexOf(this.districtLabel)];
   this.sunTint.set(tint);
   this.port=SKY_PORTS.indexOf(this.districtLabel);
   this.skyTint.set(['#ffffff','#e2fff6','#ffc093','#fff8ef'][this.port]);
  }
  this.game.sun.color.lerp(this.sunTint,1-Math.exp(-dt));
  this.game.hemi.color.lerp(this.skyTint,1-Math.exp(-dt*.75));
  const loop=this.deck.length*deckLength;
  this.deck.forEach((tile,i)=>{tile.position.z=24-((i*deckLength+loop-this.travel%loop)%loop);});
  const remaining=this.game.finishDistance-this.game.distance;
  this.finish.visible=remaining<125&&remaining>=-2;
  if(this.finish.visible)this.finish.position.z=PLAYER_Z-remaining;
  this.archipelago.update(this.travel,this.time,this.port,this.game.camera.aspect,this.low);
 }
 obstacle(group,kind){
  if(!this.obstacles.has(kind))this.obstacles.set(kind,obstacle(kind));
  group.add(this.obstacles.get(kind).clone());
  return {bramble:1.08,case:1.05,sign:.44,barrier:.67}[kind];
 }
}
