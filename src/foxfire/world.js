import * as T from './vendor/three.module.js';
import {Builder,Glows,toon,unlit,random,contactTexture,shapes} from './look.js';
import {PLAYER_Z} from './rules.js';

// Foxfire's world: a cedar forest at the end of dusk. Cool, hazy layers recede
// toward a coral horizon. The warm fox, the cyan foxfire and the amber lanterns
// are the only saturated things, so whatever matters reads at a glance.

const TAU=Math.PI*2,LOOP=192,CHUNK=16,CHUNKS=12;
export const SKY={zenith:'#10153a',high:'#262a63',mid:'#5d4685',low:'#c1789a',horizon:'#f4a07f',fog:'#6f6597'};
const GLOW={wisp:'#62f2dc',mushroom:'#6cf5dd',lantern:'#ffb35c',firefly:'#eaff9a'};
const PLACES={
 'Cedar Path':{cedar:1,sun:'#ffb58a',sky:'#8e90d8',ground:'#3c2e4f'},
 'Thousand Gates':{cedar:1,gates:1,sun:'#ff9c6e',sky:'#9387d0',ground:'#46304d'},
 'Bamboo Hollow':{bamboo:1,sun:'#ffd29c',sky:'#8fb2d0',ground:'#2f3b48'},
 'Lantern Glade':{cedar:1,lanterns:1,sun:'#ff9466',sky:'#7c74c6',ground:'#3a2a48'}
};
export const PLACE_NAMES=Object.keys(PLACES);
const ATTRACT_PLACE='Thousand Gates';

const wave=(g,k,phase=0)=>Math.sin(TAU*k*g/LOOP+phase);
// Height of the forest floor beside the path. It is periodic along the loop,
// so the twelve recycled sections always meet without a seam.
function floor(x,g){
 const ax=Math.abs(x),side=Math.sign(x)||1;
 if(ax<=4.25)return 0;
 const t=ax-4.25,bumps=.22*wave(g,7,side)+.16*wave(g,13,1.3*side)+.12*wave(g+ax*2.7,5,.7*side);
 return .06+t*.07+Math.max(0,t-7)**1.28*.12+bumps*Math.min(1,t/2.5)*(1+t*.04);
}
const mix=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),t).getStyle();

function cedar(b,x,y,z,h,rng){
 const r=Math.max(.16,h*.026),lean=(rng()-.5)*.05;
 b.put('taper',rng()<.5?'#5d3734':'#6b4038',x,y+h*.2,z,r*2,h*.44,r*2,0,rng()*3,lean);
 const layers=5,greens=['#1c3a47','#234953','#2b5659','#32625f'];
 for(let k=0;k<layers;k++){
  const t=k/(layers-1),radius=h*(.215-t*.15),cy=y+h*(.3+t*.6);
  b.put('cone',greens[Math.min(3,k)],x+lean*h*t*.5+(rng()-.5)*.2,cy,z+(rng()-.5)*.2,radius*2,h*.27,radius*2,0,rng()*3,0);
 }
}
function bamboo(b,x,y,z,h,rng){
 const r=.055+rng()*.05,tone=['#6f9d4f','#7caa58','#66924a'][Math.floor(rng()*3)],bend=(rng()-.5)*.06;
 b.put('tube',tone,x,y+h/2,z,r*2,h,r*2,bend,0,bend);
 for(let k=1;k<h/1.25;k++)b.put('tube','#557f3d',x+bend*k*1.25,y+k*1.25,z-bend*k*1.25,r*2.3,.05,r*2.3,bend,0,bend);
 const leaves=5+Math.floor(rng()*5);
 for(let k=0;k<leaves;k++){
  const ly=y+h*(.5+rng()*.48),a=rng()*TAU,len=.9+rng()*.8;
  b.put('shard',rng()<.5?'#5c8f45':'#78ac53',x+Math.cos(a)*len*.45+bend*ly,ly,z+Math.sin(a)*len*.45,len,.05,.2,0,-a,(rng()-.5)*.5);
 }
}
function fern(b,x,y,z,size,rng,tone='#3f7a5a'){
 const blades=6,turn=rng()*TAU;
 for(let k=0;k<blades;k++){
  const a=turn+k*TAU/blades,len=size*(.75+rng()*.4),rise=size*(.42+rng()*.25);
  const dx=Math.cos(a),dz=Math.sin(a),px=-dz*.09*size,pz=dx*.09*size;
  const mid=[x+dx*len*.5,y+rise,z+dz*len*.5],tip=[x+dx*len,y+rise*.55,z+dz*len];
  b.tri(k%2?tone:'#4c8a62',[x,y,z],[mid[0]+px,mid[1],mid[2]+pz],tip);
  b.tri(k%2?'#356b50':tone,[x,y,z],tip,[mid[0]-px,mid[1],mid[2]-pz]);
 }
}
function mushrooms(b,glow,lights,x,y,z,rng,count=4){
 for(let k=0;k<count;k++){
  const mx=x+(rng()-.5)*.55,mz=z+(rng()-.5)*.45,h=.1+rng()*.22,r=.06+rng()*.09;
  b.put('tube','#d8d2c4',mx,y+h/2,mz,r*.5,h,r*.5);
  glow.put('dome',rng()<.3?'#c5fff4':'#7ff7e3',mx,y+h-.01,mz,r*2,r*1.05,r*2);
 }
 lights.add(x,y+.25,z,2.3,GLOW.mushroom,.42);
}
function rock(b,x,y,z,s,rng){
 b.put('rock',rng()<.5?'#5b5a77':'#666483',x,y+s*.28,z,s*1.25,s*.82,s,rng(),rng()*3,rng()*.3);
 b.put('dome','#47765a',x,y+s*.5,z,s*.95,s*.32,s*.8,0,rng()*3,0);
}
function torii(b,z){
 const red='#e0452e',ink='#211b26';
 for(const s of [-1,1]){
  b.put('tube10',red,s*4.75,3.2,z,.44,6.4,.44);
  b.put('tube10',ink,s*4.75,.32,z,.54,.64,.54);
 }
 b.put('box',red,0,5.3,z,10.4,.3,.26);
 b.put('box',red,0,6.2,z,11.6,.36,.4);
 b.put('box',ink,0,6.47,z,12.1,.2,.52);
 for(const s of [-1,1])b.put('box',ink,s*6.32,6.58,z,.9,.2,.52,0,0,s*.2);
 b.put('box',ink,0,5.75,z,.36,.6,.18);
}
function stoneLantern(b,glow,lights,x,y,z){
 const stone='#7a7690';
 b.put('box',stone,x,y+.12,z,.72,.24,.72);
 b.put('tube',stone,x,y+.72,z,.26,1.0,.26);
 b.put('box',stone,x,y+1.24,z,.62,.08,.62);
 for(const [dx,dz] of [[-1,-1],[1,-1],[-1,1],[1,1]])b.put('box',stone,x+dx*.22,y+1.46,z+dz*.22,.1,.36,.1);
 glow.put('box','#ffd28a',x,y+1.46,z,.38,.32,.38);
 b.put('peak','#67637d',x,y+1.83,z,1.0,.42,1.0,0,Math.PI/4,0);
 b.put('ball','#67637d',x,y+2.08,z,.16,.16,.16);
 lights.add(x,y+1.46,z,3.4,GLOW.lantern,.55);
}

// The sky is a gradient dome with a low sun and a scatter of early stars.
function sky(scene){
 const sunDir=new T.Vector3(-.2,.115,-1).normalize();
 const dome=new T.Mesh(new T.SphereGeometry(280,32,18),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,fog:false,
  uniforms:{zenith:{value:new T.Color(SKY.zenith)},high:{value:new T.Color(SKY.high)},mid:{value:new T.Color(SKY.mid)},low:{value:new T.Color(SKY.low)},horizon:{value:new T.Color(SKY.horizon)},sun:{value:sunDir},time:{value:0}},
  vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 vDir;uniform vec3 zenith,high,mid,low,horizon,sun;uniform float time;
  float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  void main(){
   vec3 d=normalize(vDir);float h=d.y;
   vec3 c=mix(horizon,low,smoothstep(.0,.09,h));
   c=mix(c,mid,smoothstep(.06,.22,h));c=mix(c,high,smoothstep(.18,.45,h));c=mix(c,zenith,smoothstep(.4,.9,h));
   float s=max(dot(d,sun),0.);c+=vec3(1.,.62,.42)*(pow(s,6.)*.32+pow(s,48.)*.45);
   vec3 cell=floor(d*260.);float star=hash(cell);
   float twinkle=.65+.35*sin(time*2.+star*60.);
   c+=vec3(1.,.95,.9)*step(.9975,star)*smoothstep(.2,.55,h)*twinkle*.9;
   c=mix(c,horizon*.92,smoothstep(.0,-.05,h));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`
 }));
 dome.renderOrder=-10;scene.add(dome);
 const sunAt=sunDir.clone().multiplyScalar(250);
 const halo=new T.Mesh(new T.PlaneGeometry(150,150),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false,
  uniforms:{color:{value:new T.Color('#ff9a6a')}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 vUv;uniform vec3 color;void main(){float r=length(vUv-.5)*2.;float a=exp(-r*r*7.)*.55+exp(-r*r*60.)*.6;gl_FragColor=vec4(color*a*(1.-r),1.);\n#include <colorspace_fragment>\n}'
 }));
 halo.position.copy(sunAt);halo.lookAt(0,0,0);halo.renderOrder=-8;scene.add(halo);
 const disc=new T.Mesh(new T.CircleGeometry(10.5,48),new T.MeshBasicMaterial({color:'#ffe4b8',fog:false,toneMapped:false}));
 disc.position.copy(sunAt).multiplyScalar(1.01);disc.lookAt(0,0,0);disc.renderOrder=-9;scene.add(disc);
 return {dome,sunDir};
}

// Mountain ranges as flat layered silhouettes, lighter with distance.
function ridges(scene){
 const layers=[[-262,30,'#d99aa0',.9],[-246,22,'#b98aa3',2.1],[-228,14,'#9479a2',3.7],[-210,6,'#776998',5.3]];
 for(const [z,base,color,seed] of layers){
  const pos=[];let previous=null;
  for(let x=-520;x<=520;x+=6){
   const y=base+9*Math.sin(x*.0105+seed)+15*(1-Math.abs(Math.sin(x*.021+seed*1.7)))**1.6+5*(1-Math.abs(Math.sin(x*.067+seed*3.1)));
   if(previous){const [px,py]=previous;pos.push(px,-40,z,x,-40,z,x,y,z,px,-40,z,x,y,z,px,py,z);}
   previous=[x,y];
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const m=new T.Mesh(g,new T.MeshBasicMaterial({color,fog:false,side:T.DoubleSide}));m.renderOrder=-7;scene.add(m);
 }
}

export class ForestWorld{
 constructor(game){
  this.game=game;this.time=0;this.travel=0;this.low=false;
  const scene=game.scene;
  scene.background=new T.Color(SKY.fog);
  scene.fog=new T.Fog(SKY.fog,26,168);
  game.renderer.toneMapping=T.NoToneMapping;
  this.toon=toon({rim:.16});this.glowSurface=unlit({fog:true});
  // Low, warm key light from the sunset ahead, a cool fill from behind the camera.
  const sun=game.sun;sun.color.set('#ffb58a');sun.intensity=2.35;
  sun.target.position.set(0,0,-14);scene.add(sun.target);
  sun.position.set(-11,26,-62);
  Object.assign(sun.shadow.camera,{left:-15,right:15,top:30,bottom:-48,near:1,far:150});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;
  game.hemi.color.set('#8e90d8');game.hemi.groundColor.set('#3c2e4f');game.hemi.intensity=1.25;
  this.fill=new T.DirectionalLight('#9fb0ff',1.0);this.fill.position.set(4,9,30);scene.add(this.fill);
  this.target={sun:new T.Color('#ffb58a'),sky:new T.Color('#8e90d8'),ground:new T.Color('#3c2e4f')};
  this.sky=sky(scene);ridges(scene);
  const far=new T.Mesh(new T.PlaneGeometry(1400,700),new T.MeshBasicMaterial({color:'#2c2a4a'}));
  far.rotation.x=-Math.PI/2;far.position.set(0,-.6,-200);scene.add(far);
  this.buildChunks();
  this.fireflies=new Glows(90,{dynamic:true});scene.add(this.fireflies.points);
  const rng=random(77);
  this.flies=Array.from({length:90},()=>({x:(rng()<.5?-1:1)*(1.5+rng()*16),y:.5+rng()*5,z:16-rng()*120,phase:rng()*TAU,speed:.5+rng()}));
  this.places=[{at:-Infinity,place:ATTRACT_PLACE}];this.place=ATTRACT_PLACE;this.districtLabel=ATTRACT_PLACE;
  this.applyPlace(ATTRACT_PLACE,true);
  this.obstacles=new Map();
 }
 buildChunks(){
  this.chunks=[];
  for(let i=0;i<CHUNKS;i++){
   const rng=random(1000+i*7919),b=new Builder(),glow=new Builder(),lights=new Glows(64);
   const g0=i*CHUNK;// global distance of this chunk's near edge
   const gAt=zl=>g0+(8-zl);
   // Path: three flagstone lanes with moss between them.
   b.put('box','#2c2536',0,-.12,0,8.5,.24,CHUNK);
   const strips=[[-4.05,-1.34],[-1.21,1.21],[1.34,4.05]];
   for(const [x0,x1] of strips){
    let z=8;
    while(z>-8){
     const depth=Math.min(z+8,.62+rng()*.5),zc=z-depth/2;
     let x=x0;const pieces=1+Math.floor(rng()*2.2);
     for(let k=0;k<pieces;k++){
      const w=k===pieces-1?x1-x:(x1-x0)/pieces*(.75+rng()*.5),cx=x+w/2;
      const tone=rng()<.1?'#6d8577':['#8a85a2','#938dab','#7e7997','#9a94ad','#857f9c'][Math.floor(rng()*5)];
      b.put('box',tone,cx,.012+rng()*.022,zc,w-.075,.11,depth-.075,(rng()-.5)*.04,(rng()-.5)*.05,(rng()-.5)*.03);
      x+=w;
     }
     z-=depth;
    }
   }
   for(const s of [-1,1]){
    b.put('box','#3f6d55',s*1.275,-.005,0,.14,.09,CHUNK);
    for(let z=7.5;z>-8;z-=.55+rng()*.6){
     b.put('rock',rng()<.5?'#6b6784':'#5e5b78',s*(4.18+rng()*.16),.05,z,.42+rng()*.3,.26+rng()*.18,.5+rng()*.3,rng(),rng()*3,0);
    }
   }
   // Forest floor beside the path, as a faceted height field.
   const xs=[4.2,4.7,5.5,6.7,8.3,10.6,13.6,17.6,23,31,42,58,80];
   const tones=x=>{const t=Math.min(1,(Math.abs(x)-4.2)/40);return t<.25?mix('#3e6b57','#2f5550',t/.25):mix('#2f5550','#2b3350',(t-.25)/.75);};
   for(const s of [-1,1])for(let r=0;r<8;r++){
    const za=8-r*2,zb=za-2;
    for(let c=0;c<xs.length-1;c++){
     const xa=s*xs[c],xb=s*xs[c+1];
     const p=(x,z)=>[x,floor(x,gAt(z)),z];
     const shade=rng()*.07;
     const col=new T.Color(tones(xa)).offsetHSL(0,0,shade-.035).getStyle();
     b.quad(col,p(xa,za),p(xb,za),p(xb,zb),p(xa,zb));
    }
   }
   // Common dressing: rocks, ferns, grass and foxfire mushrooms.
   for(const s of [-1,1]){
    for(let k=0;k<3;k++){const x=s*(5.2+rng()*10),z=7-rng()*14;rock(b,x,floor(x,gAt(z))-.05,z,.6+rng()*1.1,rng);}
    for(let k=0;k<9;k++){const x=s*(4.5+rng()*7),z=7.5-rng()*15;fern(b,x,floor(x,gAt(z)),z,.55+rng()*.6,rng);}
    const clusters=1+Math.floor(rng()*2.5);
    for(let k=0;k<clusters;k++){const x=s*(4.55+rng()*1.6),z=7-rng()*14;mushrooms(b,glow,lights,x,floor(x,gAt(z)),z,rng,3+Math.floor(rng()*3));}
    // A far treeline closes the valley in every grove.
    for(let k=0;k<5;k++){const x=s*(30+rng()*30),z=8-k*3.2-rng()*2,h=17+rng()*12;cedar(b,x,floor(x,gAt(z))-.5,z,h,rng);}
   }
   const chunk=new T.Group();
   const base=b.mesh(this.toon,{cast:false});chunk.add(base);
   if(!glow.empty)chunk.add(glow.mesh(this.glowSurface,{cast:false,receive:false}));
   const dress={};
   // Grove variants, toggled as the run moves from place to place.
   const cedars=new Builder(),bamboos=new Builder(),gates=new Builder(),lanterns=new Builder(),lanternGlow=new Builder(),lanternLights=new Glows(8);
   for(const s of [-1,1]){
    const spots=[];
    const tryPlace=(min,max,gap)=>{for(let n=0;n<12;n++){const x=s*(min+rng()*(max-min)),z=7.5-rng()*15;if(spots.every(p=>Math.hypot(p[0]-x,p[1]-z)>gap)){spots.push([x,z]);return [x,z];}}return null;};
    for(let k=0;k<4;k++){const p=tryPlace(6.4,10,3.2);if(p){const h=9+rng()*5;cedar(cedars,p[0],floor(p[0],gAt(p[1])),p[1],h,rng);}}
    for(let k=0;k<6;k++){const p=tryPlace(10,28,4);if(p){const h=12+rng()*8;cedar(cedars,p[0],floor(p[0],gAt(p[1])),p[1],h,rng);}}
    for(let c=0;c<5;c++){
     const cx=s*(5.1+c*3+rng()*2.5),cz=7-rng()*14;
     const stems=5+Math.floor(rng()*6);
     for(let k=0;k<stems;k++){const x=cx+(rng()-.5)*1.6,z=cz+(rng()-.5)*1.6;if(Math.abs(x)<4.8)continue;bamboo(bamboos,x,floor(x,gAt(z)),z,8+rng()*6,rng);}
    }
    for(const z of [-4,4]){const x=s*4.95,lz=z+s*2;stoneLantern(lanterns,lanternGlow,lanternLights,x,0,lz);}
   }
   for(let k=0;k<6;k++)torii(gates,8-(k+.5)*CHUNK/6);
   dress.cedar=cedars.mesh(this.toon);dress.bamboo=bamboos.mesh(this.toon);dress.gates=gates.mesh(this.toon);
   const lanternGroup=new T.Group();lanternGroup.add(lanterns.mesh(this.toon),lanternGlow.mesh(this.glowSurface,{cast:false,receive:false}));
   lanternLights.commit();lanternGroup.add(lanternLights.points);dress.lanterns=lanternGroup;
   for(const part of Object.values(dress)){part.visible=false;chunk.add(part);}
   lights.commit();chunk.add(lights.points);
   chunk.userData={dress,station:null,place:null};
   this.game.scene.add(chunk);this.chunks.push(chunk);
  }
 }
 // Called with the run's own distance. Places are kept on the absolute travel
 // scale so groves already in view never change when a run starts.
 resetTrail(){
  this.runStart=this.travel;
  this.places=[{at:-Infinity,place:this.place}];
 }
 planPlace(start,place){
  const at=(this.runStart??this.travel)+start;
  this.places.push({at,place});
  while(this.places.length>2&&this.places[1].at<this.travel-80)this.places.shift();
 }
 placeAt(station){let place=this.places[0].place;for(const stop of this.places){if(stop.at>station)break;place=stop.place;}return place;}
 dress(chunk,place){
  if(chunk.userData.place===place)return;
  chunk.userData.place=place;const spec=PLACES[place]||PLACES['Cedar Path'];
  for(const [name,part] of Object.entries(chunk.userData.dress))part.visible=!!spec[name];
 }
 // Back on the title screen the trail drifts home to the torii tunnel.
 returnToGates(){this.resetTrail();this.planPlace(110,ATTRACT_PLACE);}
 applyPlace(place,instant=false){
  const spec=PLACES[place];
  this.target.sun.set(spec.sun);this.target.sky.set(spec.sky);this.target.ground.set(spec.ground);
  if(instant){this.game.sun.color.copy(this.target.sun);this.game.hemi.color.copy(this.target.sky);this.game.hemi.groundColor.copy(this.target.ground);}
 }
 setQuality(value){
  this.low=value==='fast';
  const shadow=this.game.sun.shadow,size=value==='detail'?2048:1024;
  if(shadow.mapSize.x!==size){shadow.map?.dispose();shadow.map=null;shadow.mapSize.set(size,size);}
 }
 fitBackdrop(){}
 groundShadow(){
  const contact=contactTexture();
  this.footShadowPoint=new T.Vector3();
  const patch=new T.PlaneGeometry(.5,.62);patch.rotateX(-Math.PI/2);
  this.footShadows=Array.from({length:2},()=>{
   const mesh=new T.Mesh(patch,new T.MeshBasicMaterial({color:'#1b1430',map:contact,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
   mesh.visible=false;this.game.scene.add(mesh);return mesh;
  });
  return new T.Mesh(new T.PlaneGeometry(1.5,1.3),new T.MeshBasicMaterial({color:'#1b1430',map:contact,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
 }
 placeFootShadows(avatar,ground){
  for(const [i,spot] of this.footShadows.entries()){
   const paw=avatar?.shadowPaws?.[i];
   if(!paw||!avatar.group.visible){spot.visible=false;continue;}
   const pos=paw.getWorldPosition(this.footShadowPoint),height=Math.max(0,pos.y-ground-.08);
   spot.visible=height<.64;
   if(spot.visible){spot.position.set(pos.x,ground+.075,pos.z-.04);spot.material.opacity=.55*(1-height/.64)**2;spot.scale.setScalar(.8+height*.6);}
  }
 }
 update(dt,speed,elapsed,wind=0){
  this.time+=dt;this.travel+=dt*speed;
  this.sky.dome.material.uniforms.time.value=this.time;
  const k=1-Math.exp(-dt*.6);
  this.game.sun.color.lerp(this.target.sun,k);this.game.hemi.color.lerp(this.target.sky,k);this.game.hemi.groundColor.lerp(this.target.ground,k);
  const phase=this.travel%LOOP;
  for(let i=0;i<this.chunks.length;i++){
   const c=this.chunks[i];
   c.position.z=24-((CHUNK+i*CHUNK-phase+LOOP)%LOOP);
   c.visible=c.position.z>(this.low?-110:-170);
   const station=Math.round(this.travel+PLAYER_Z-c.position.z);
   // Re-dress a grove only on wrap or while it is still deep in the haze.
   if(c.userData.station===null||Math.abs(station-c.userData.station)>CHUNK||c.position.z<-95){c.userData.station=station;this.dress(c,this.placeAt(station));}
  }
  // The place name and light follow the grove the fox is actually in.
  const here=this.chunks.find(c=>Math.abs(c.position.z-PLAYER_Z)<=CHUNK/2)?.userData.place;
  if(here&&here!==this.place){this.place=here;this.districtLabel=here;this.applyPlace(here);}
  const flies=this.fireflies,glade=this.place==='Lantern Glade'?1.35:1;
  this.flies.forEach((f,i)=>{
   f.z+=speed*dt;if(f.z>18){f.z-=130;}
   const t=this.time*f.speed+f.phase;
   const pulse=Math.max(0,Math.sin(t*1.7))**2;
   flies.set(i,f.x+Math.sin(t*.7)*.6,f.y+Math.sin(t*1.1)*.35,f.z,.32+pulse*.3,GLOW.firefly,(.25+pulse*.75)*glade);
  });
  flies.commit(this.flies.length);
 }
 // Obstacles share the toon material and keep their collision boxes from rules.js.
 obstacle(group,kind){
  const depth=kind==='bramble'?1.08:kind==='case'?1.05:kind==='sign'?.44:.67;
  let model=this.obstacles.get(kind);
  if(!model){model=this.buildObstacle(kind);this.obstacles.set(kind,model);}
  group.add(model.clone());
  return depth;
 }
 buildObstacle(kind){
  const b=new Builder(),glow=new Builder(),lights=new Glows(12),rng=random(kind.length*97+3),root=new T.Group();
  if(kind==='barrier'){
   // A fallen cedar: bark, sawn ends, moss and a few foxfire mushrooms.
   b.put('tube10','#6f4334',0,.31,0,.62,2.3,.62,0,0,Math.PI/2);
   for(const s of [-1,1]){
    b.put('disc','#d7a172',s*1.152,.31,0,.56,.02,.56,0,0,Math.PI/2);
    b.put('disc','#a8714d',s*1.162,.31,0,.34,.02,.34,0,0,Math.PI/2);
   }
   for(let i=0;i<6;i++)b.put('box',i%2?'#5a3529':'#7d4c3a',(i-2.5)*.36,.31+(i%3-1)*.12,.305,.22,.04,.03,0,0,(i%2?.2:-.15));
   b.put('box','#4f8a5b',-.25,.6,0,1.5,.08,.44,0,0,.02);
   b.put('dome','#5b9a63',.55,.58,.02,.55,.14,.42);
   mushrooms(b,glow,lights,.72,.6,.05,rng,3);
   mushrooms(b,glow,lights,-.86,.58,-.02,rng,2);
  }else if(kind==='case'){
   // A low, mossy stone wall.
   for(const [x,w,h] of [[-.6,.62,.5],[.02,.66,.56],[.6,.58,.46]]){
    b.put('rock',rng()<.5?'#77738f':'#6b6886',x,h*.5,0,w,h,.9,rng()*.4,rng()*3,0);
    b.put('dome','#4e875d',x,h*.86,0,w*.82,.16,.66,0,rng()*3,0);
   }
   fern(b,.85,0,.3,.45,rng);fern(b,-.9,0,.28,.4,rng);
   mushrooms(b,glow,lights,.05,.55,.02,rng,2);
  }else if(kind==='sign'){
   // A line of paper lanterns hung across the lane at head height.
   for(const s of [-1,1]){
    b.put('tube','#3d2a2c',s*1.22,1.45,0,.13,2.9,.13);
    b.put('box','#2a1d22',s*1.22,2.93,0,.22,.1,.22);
   }
   b.put('box','#3a272b',0,2.86,0,2.6,.09,.1);
   const xs=[-.88,-.295,.295,.88];
   for(const x of xs){
    b.put('tube','#2b1f25',x,2.74,0,.03,.2,.03);
    b.put('tube10','#231a20',x,2.6,0,.3,.07,.3);
    glow.put('ball',x===xs[1]||x===xs[3]?'#ffc56e':'#ffb04f',x,2.17,0,.52,.8,.52);
    b.put('tube10','#231a20',x,1.74,0,.28,.07,.28);
    for(let r=0;r<3;r++)glow.put('tube10','#ff8f3a',x,1.95+r*.22,.0,.535,.018,.535);
    lights.add(x,2.17,.05,2.6,GLOW.lantern,.6);
   }
  }else if(kind==='bramble'){
   // A sacred standing stone wrapped in a straw rope.
   b.put('boulder','#666482',0,1.42,0,1.78,2.9,1.2,.05,.3,.03);
   b.put('boulder','#5a5876',.55,.48,.12,.9,.95,.85,.2,1.2,0);
   b.put('dome','#4e875d',-.05,2.62,0,1.2,.42,.85,0,.4,.06);
   const rope=new T.TorusGeometry(.5,.07,5,22);
   b.put(rope,'#d8b876',0,1.72,0,1.74,1.16,1,Math.PI/2,0,0);
   for(const x of [-.42,0,.42]){
    const z=.56,y=1.66;
    b.tri('#fff4e2',[x-.07,y,z],[x+.07,y,z],[x+.09,y-.2,z+.01]);
    b.tri('#efe3d0',[x+.09,y-.2,z+.01],[x-.05,y-.2,z+.01],[x-.07,y-.42,z+.02]);
   }
   fern(b,-.8,0,.45,.6,rng);fern(b,.85,0,.5,.55,rng);
   mushrooms(b,glow,lights,-.62,0,.58,rng,4);
  }
  const mesh=b.mesh(this.toon);mesh.geometry.userData.shared=true;root.add(mesh);
  if(!glow.empty){const g=glow.mesh(this.glowSurface,{cast:false,receive:false});g.geometry.userData.shared=true;root.add(g);}
  if(lights.count){lights.commit();lights.geometry.userData.shared=true;root.add(lights.points);}
  return root;
 }
}
export {shapes};
