import * as T from './vendor/three.module.js';
import {Builder,Glows,unlit} from './look.js';
import {CHARM_COLORS} from './pickups.js';

// Folded airmail escorts fly outside the runway. One shared geometry keeps
// the animation cheap even when the motion tracker is running.
function foldPlane(){
 const paper=new Builder(),nose=[0,0,-1.24],keel=[0,-.29,.9];
 for(const side of [-1,1]){
  const fold=[side*.15,.08,.6],tip=[side*.98,.3,.94];
  const edge=t=>[tip[0]*t,tip[1]*t,nose[2]+(tip[2]-nose[2])*t];
  paper.tri(side<0?'#bcd1ed':'#5579ad',nose,keel,fold);
  paper.tri(side<0?'#fff8d8':'#ffedb5',nose,fold,edge(.8));
  paper.tri('#e84c32',fold,edge(.8),edge(.89));
  paper.tri('#fff5d7',fold,edge(.89),edge(.94));
  paper.tri('#1765aa',fold,edge(.94),tip);
 }
 return paper.mesh(unlit({side:T.DoubleSide}),{cast:false,receive:false});
}

export class RunEffects{
 constructor(scene){
  this.reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
  const plane=foldPlane();
  this.escorts=Array.from({length:4},()=>{
   const mesh=plane.clone();mesh.visible=false;scene.add(mesh);return mesh;
  });
  this.sparks=new Glows(220,{dynamic:true});scene.add(this.sparks.points);
  this.dust=new Glows(80,{dynamic:true,soft:true,order:1});scene.add(this.dust.points);
  this.trail=new Glows(70,{dynamic:true});scene.add(this.trail.points);
  this.aura=new Glows(16,{dynamic:true});scene.add(this.aura.points);
  this.particles=Array.from({length:220},()=>({life:0}));this.cursor=0;
  this.puffs=Array.from({length:80},()=>({life:0}));this.puffCursor=0;
  this.tail=[];this.tailColor=new T.Color('#ffd540');this.hot=new T.Color('#fff4d8');this.color=new T.Color();
  // Keep the center clear over the painted courier. Use a mint rim and
  // two sun glints instead of adding white light across the whole body.
  this.bubble=new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{color:{value:new T.Color(CHARM_COLORS.shield)},strength:{value:1}},
   vertexShader:`
    varying vec3 vN,vV;
    void main(){
     vec4 mv=modelViewMatrix*vec4(position,1.);
     vN=normalMatrix*normal;
     vV=-mv.xyz;
     gl_Position=projectionMatrix*mv;
    }`,
   fragmentShader:`
    varying vec3 vN,vV;
    uniform vec3 color;
    uniform float strength;
    void main(){
     vec3 n=normalize(vN);
     float f=1.-clamp(dot(n,normalize(vV)),0.,1.);
     float edge=smoothstep(.52,.85,f);
     float glint=pow(max(0.,dot(n,normalize(vec3(-.56,.60,.48)))),80.);
     glint+=pow(max(0.,dot(n,normalize(vec3(.80,-.43,.42)))),175.);
     vec3 hue=mix(vec3(.014,.45,.47),color,smoothstep(.20,.61,f));
     gl_FragColor=vec4(mix(hue,vec3(1.),max(edge,glint)),strength*clamp(glint+.47*f*f+.67*edge,0.,1.));
     #include <colorspace_fragment>
    }`
  }));
  this.bubble.visible=false;scene.add(this.bubble);
  const streaks=new Float32Array(48*6);
  this.streakGeometry=new T.BufferGeometry();this.streakGeometry.setAttribute('position',new T.BufferAttribute(streaks,3).setUsage(T.DynamicDrawUsage));
  // Each streak is bright at its head and fades to nothing at its tail.
  this.streakGeometry.setAttribute('color',new T.BufferAttribute(new Float32Array(48*6),3).setUsage(T.DynamicDrawUsage));
  this.streaks=new T.LineSegments(this.streakGeometry,new T.LineBasicMaterial({color:'#bff8ff',vertexColors:true,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}));
  this.streaks.frustumCulled=false;scene.add(this.streaks);
  this.lines=Array.from({length:48},(_,i)=>({x:(i%2?1:-1)*(2.4+Math.random()*6),y:.3+Math.random()*4.2,z:7-Math.random()*65,len:2.5+Math.random()*3.5}));
 }
 burst(position,color='#ffdc72',count=12,force=1){
  if(this.reduced)count=Math.ceil(count/3);
  const c=new T.Color(color);
  for(let i=0;i<count;i++){
   const p=this.particles[this.cursor++%this.particles.length],angle=i/count*Math.PI*2+Math.random()*.4,up=.6+Math.random()*1.6;
   Object.assign(p,{x:position.x,y:position.y,z:position.z,vx:Math.cos(angle)*(.8+Math.random()*1.4)*force,vy:up*force,vz:Math.sin(angle)*(.8+Math.random())*force,life:.5+Math.random()*.35,total:.85,color:c,size:.18+Math.random()*.22});
  }
 }
 puff(position,count=4,spread=.3){
  if(this.reduced)return;
  for(let i=0;i<count;i++){
   const p=this.puffs[this.puffCursor++%this.puffs.length];
   Object.assign(p,{x:position.x+(Math.random()-.5)*spread,y:position.y+.05,z:position.z+(Math.random()-.5)*.2,vx:(Math.random()-.5)*.8,vy:.3+Math.random()*.5,life:.55,total:.55,size:.35+Math.random()*.25});
  }
 }
 reset(){for(const p of this.particles)p.life=0;for(const p of this.puffs)p.life=0;this.tail.length=0;for(const plane of this.escorts)plane.visible=false;this.streaks.visible=false;this.streaks.material.opacity=0;this.sparks.commit(0);this.dust.commit(0);this.trail.commit(0);this.bubble.visible=false;}
 update(dt,x,y,z,powers,time,{speed=0,wind=0,boost=false,tip=null,fire=0}={}){
  let n=0;
  for(const p of this.particles){
   if(p.life<=0)continue;p.life-=dt;if(p.life<=0)continue;
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=(p.vz+speed*.6)*dt;p.vy-=4.2*dt;
   const t=p.life/p.total;
   this.sparks.set(n++,p.x,p.y,p.z,p.size*(.25+t*.37),p.color,Math.min(1,t*1.6));
  }
  this.sparks.commit(n);
  let m=0;
  for(const p of this.puffs){
   if(p.life<=0)continue;p.life-=dt;if(p.life<=0)continue;
   p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=speed*dt*.95;p.vy*=.94;
   const t=p.life/p.total;
   this.dust.set(m++,p.x,p.y,p.z,p.size*(1.6-t*.8),'#b7a9c9',t*.32);
  }
  this.dust.commit(m);
  // The scarf sheds a short sunlit wake.
  if(tip&&dt>0&&!this.reduced&&fire>.3){
   this.tail.unshift({x:tip.x,y:tip.y,z:tip.z,age:0});
   if(this.tail.length>this.trail.capacity)this.tail.length=this.trail.capacity;
  }
  let k=0;
  const length=.2+fire*.45;
  for(const p of this.tail){
   p.age+=dt;p.z+=speed*dt;
   const t=1-p.age/length;if(t<=0)continue;
   this.color.copy(this.tailColor).lerp(this.hot,t*t*.5);
   this.trail.set(k++,p.x,p.y+(1-t)*.12,p.z,(.1+fire*.2)*(.35+t*.75),this.color,t*t*(.3+fire*.45));
  }
  this.tail.length=Math.min(this.tail.length,k+1);
  this.trail.commit(k);
  // Charm auras: the shield bubble, a ring of rose sparks for the magnet,
  // and slow violet motes for slow motion.
  const shield=powers.remaining.shield>0,magnet=powers.remaining.magnet>0,focus=powers.remaining.focus>0;
  this.bubble.visible=shield;
  if(shield){
   const fade=Math.min(1,powers.remaining.shield/2),pulse=this.reduced?1:1+Math.sin(time*4)*.03;
   this.bubble.position.set(x,y+1.08,z);this.bubble.scale.set(.95*pulse,1.22*pulse,.95*pulse);
   this.bubble.material.uniforms.strength.value=(.55+.45*Math.abs(Math.sin(time*3)))*(fade<1?.5+.5*Math.sin(time*20):1);
  }
  let a=0;
  if(magnet)for(let i=0;i<8;i++){const ang=time*3.4+i*Math.PI/4;this.aura.set(a++,x+Math.cos(ang)*.95,y+1+Math.sin(time*2+i)*.35,z+Math.sin(ang)*.6,.38,CHARM_COLORS.magnet,.8);}
  if(focus)for(let i=0;i<6;i++){const ang=time*.9+i*Math.PI/3;this.aura.set(a++,x+Math.cos(ang)*1.1,y+.3+((time*.6+i/6)%1)*2.1,z+Math.sin(ang)*.7,.34,CHARM_COLORS.focus,.75);}
  this.aura.commit(a);
  // Bank in from behind on takeoff, then climb away as the boost ends.
  const launching=boost;
  for(let i=0;i<this.escorts.length;i++){
   const plane=this.escorts[i];
   plane.visible=!this.reduced&&wind>.05;
   if(!plane.visible)continue;
   const s=i%2?1:-1,pair=i>>1,beat=i*1.7+time*2.3;
   const arc=(1-wind)**2;
   plane.position.set(s*(5.7+pair*1.25+arc*3+.35*Math.cos(beat)),2.1+pair*.98+.32*Math.sin(beat)+(launching?0:arc*10),z-2.7-pair*6+(launching?arc*12:-arc*25));
   plane.rotation.set(.2+.13*Math.cos(beat)+(launching?0:arc*.62),-.22*s+.12*Math.sin(beat),s*(.29+.24*Math.sin(beat)+arc));
   plane.scale.setScalar(Math.min(1,wind*3)*(.79+pair*.2));
  }
  // Speed streaks during a Tailwind.
  const target=this.reduced?0:wind*.55;
  this.streaks.material.opacity+=(target-this.streaks.material.opacity)*Math.min(1,dt*4);
  this.streaks.visible=this.streaks.material.opacity>.01;
  if(this.streaks.visible){
   const arr=this.streakGeometry.attributes.position.array,tone=this.streakGeometry.attributes.color.array;
   this.lines.forEach((l,i)=>{
    l.z+=speed*dt*2.2;if(l.z>7){l.z=-55-Math.random()*10;l.x=(Math.random()<.5?-1:1)*(2.4+Math.random()*6);l.y=.3+Math.random()*4.2;}
    // Fade in from the fog and out before a streak reaches the camera.
    const k=Math.min(1,Math.max(0,(l.z+58)/18))*Math.min(1,Math.max(0,(7-l.z)/9));
    arr.set([l.x,l.y,l.z,l.x,l.y,l.z-l.len],i*6);tone.set([k,k,k,0,0,0],i*6);
   });
   this.streakGeometry.attributes.position.needsUpdate=true;this.streakGeometry.attributes.color.needsUpdate=true;
  }
 }
}
