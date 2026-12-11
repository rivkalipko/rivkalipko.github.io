import * as T from './vendor/three.module.js';
import {Builder,random} from './look.js';

const tau=Math.PI*2;
const rock=0,roof=1,stucco=2;
const white='#fff2ca',sand='#edc78d',ocean='#215476',russet='#cf4824';
const trim=['#fff2d6','#fff0bf','#ffd9ab','#ffebc7'];
const leaves=[[2,16,663,621],[822,16,1060,630],[1,656,626,1249],[630,638,1253,1237]];

// Bake every stone, roof and window on a headland into a single buffer.
// Four tiles share one atlas. UVs below zero select solid painted trim.
class Surface extends Builder{
 constructor(){super();this.uv=[];}
 put(...args){
  super.put(...args);
  while(this.uv.length<this.positions.length/3*2)this.uv.push(-1,-1);
 }
 face(tile,a,b,c,d,tint='#ffffff',uv=[0,0,1,1]){
  const corner=[a,b,c,d],col=this.c.set(tint);
  const [l,bottom,r,top]=uv;
  const u=[l,r,r,l],v=[bottom,bottom,top,top];
  for(const i of [0,1,2,0,2,3]){
   this.positions.push(...corner[i]);this.colors.push(col.r,col.g,col.b);
   this.uv.push((tile%2+.014+.972*u[i])/2,(1-(tile>>1)+.014+.972*v[i])/2);
  }
 }
 geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
 }
}

function atlas(loader,name){
 const tex=loader.load(new URL('./assets/'+name+'.webp',import.meta.url).href);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;
 return tex;
}
// Give the near villages the blue of the sky in the distance, and fade
// them into it gradually instead of letting a white silhouette pop into view.
function atmosphere(s){
 s.fragmentShader=s.fragmentShader.replace('#include <fog_fragment>',`
  float haze=smoothstep(26.,111.,vFogDepth);
  vec3 sky=mix(vec3(.11,.55,.84),vec3(.25,.78,.87),smoothstep(62.,119.,vFogDepth));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,sky,haze*.92);
  gl_FragColor.a*=1.-smoothstep(71.,113.,vFogDepth);
  if(gl_FragColor.a<.005)discard;
 `);
}
function masonry(loader){
 const m=new T.MeshBasicMaterial({map:atlas(loader,'hillside'),vertexColors:true,side:T.DoubleSide,transparent:true,forceSinglePass:true});
 m.onBeforeCompile=s=>{
  atmosphere(s);
  s.vertexShader='varying vec3 facing;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   facing=mat3(modelMatrix)*normal;
   #include <begin_vertex>`);
  s.fragmentShader='varying vec3 facing;\n'+s.fragmentShader.replace('#include <map_fragment>',`
   vec3 n=normalize(facing)*(gl_FrontFacing?1.:-1.);
   if(vMapUv.x>=0.)diffuseColor*=texture2D(map,vMapUv);
   float sun=dot(n,vec3(-.62,.73,.32));
   diffuseColor.rgb*=mix(vec3(.41,.48,.67),vec3(1.19,1.11,1.02),smoothstep(-.62,.52,sun));
  `);
 };
 return m;
}

// Crossed foliage with independently shaded crowns and trailing blossoms.
// Cutout depth lets a passing roof occlude only the trees behind it.
function foliage(loader,clock){
 const m=new T.MeshBasicMaterial({map:atlas(loader,'groves'),side:T.DoubleSide,alphaTest:.46,vertexColors:true,transparent:true,forceSinglePass:true});
 m.onBeforeCompile=s=>{
  atmosphere(s);
  s.uniforms.breeze=clock;
  s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.x+=.046*sin(breeze*1.85+position.x+position.y*.45)*smoothstep(.1,3.,position.y);`);
 };
 return m;
}
function plant(b,type,x,y,z,size,turn){
 const [l,t,r,d]=leaves[type],h=size,w=h*(r-l)/(d-t);
 const base=y-(type<2?.08:.76)*h;
 for(const angle of [turn,turn+Math.PI/2]){
  const dx=Math.cos(angle)*w*.5,dz=Math.sin(angle)*w*.5;
  const coords=[[x-dx,base,z-dz],[x+dx,base,z+dz],[x+dx,base+h,z+dz],[x-dx,base+h,z-dz]];
  for(const i of [0,1,2,0,2,3]){
   b.positions.push(...coords[i]);
   b.colors.push(...(i>1?[1.08,1.04,1]:[.63,.68,.76]));
   b.uv.push((i===1||i===2?r:l)/1254,1-(i>1?t:d)/1254);
  }
 }
}

function terrace(b,plants,rng,x,y,z,r,h,flora=9){
 const n=24;
 const edges=Array.from({length:n},(_,i)=>{
  const a=tau*i/n,reach=r*(.944+rng()*.105+.04*Math.sin(a*3));
  return [Math.cos(a)*reach,Math.sin(a)*reach*.92];
 });
 const rings=[[0,1],[.04,1.014],[.21,.96],[.56,.74],[.93,.23],[1,0]].map(([drop,w],k)=>
  edges.map(([dx,dz])=>{
   const extent=w*(1+(k<2?0:(rng()-.5)*.23));
   return [x+dx*extent+r*.22*drop,y-h*drop,z+dz*extent];
  }));
 for(let i=0;i<n;i++){
  const j=(i+1)%n,u=i%6/6,v=u+1/6;
  const uv=([dx,dz])=>[.5+dx/(r*2.25),.5+dz/(r*2.25)];
  for(const k of [-1,j,i]){
   b.positions.push(...(k<0?[x,y,z]:rings[0][k]));
   b.colors.push(...(k<0?[.36,.41,.46]:[1,1,.97]));
   const [s,t]=uv(edges[k]??[0,0]);b.uv.push(.5+s*.5,t*.5);
  }
  for(let k=0;k<rings.length-1;k++){
   const a=rings[k],c=rings[k+1],shade=['#fff6d5','#ffffed','#eee2df','#c7c4d4','#979bb3'][k];
   const top=[1,.96,.79,.44,.07,0];
   b.face(rock,c[j],c[i],a[i],a[j],shade,[u,top[k+1],v,top[k]]);
  }
 }
 // Small outcrops break up the continuous stone profile.
 for(let i=0;i<5;i++){
  const n1=(i*5+3)%n;
  const [ax,ay,az]=rings[1][n1],bx=x+(ax-x)*.79,bz=z+(az-z)*.79;
  const bottom=[bx,ay-h*(.39+rng()*.19),bz];
  const point=[x+(ax-x)*1.06,ay-h*.15,z+(az-z)*1.06];
  const left=rings[1][(n1+n-1)%n],right=rings[1][(n1+1)%n];
  b.face(rock,bottom,bottom,left,point,'#ece0da',[.19,.07,.57,.91]);
  b.face(rock,bottom,bottom,point,right,'#dbc9bb',[.52,.16,.96,.84]);
  b.face(rock,point,point,left,right,'#efdec3',[.12,.5,.62,.96]);
  if(i%2)plant(plants,3,...point,r*.32,.41+i);
 }
 for(let i=0;i<flora;i++){
  const point=rings[0][Math.floor((i+.45*rng())*n/flora)];
  plant(plants,rng()<.39?2:3,point[0],y+.1,point[2],r*(.32+rng()*.33),rng()*2);
 }
}

function house(b,x,y,z,w,h,angle,index){
 const dx=w*.5,dz=w*.41,peak=h+w*.25;
 const at=(u,v,k)=>[x+u*Math.cos(angle)+k*Math.sin(angle),y+v,z+k*Math.cos(angle)-u*Math.sin(angle)];
 const tint=trim[index%4];
 for(const s of [-1,1]){
  const edge=dz*s;
  b.face(stucco,at(-dx*s,0,edge),at(dx*s,0,edge),at(dx*s,h,edge),at(-dx*s,h,edge),tint);
  b.face(stucco,at(dx*s,0,edge),at(dx*s,0,-edge),at(dx*s,h,-edge),at(dx*s,h,edge),'#eedfc9',[.506,.48,.995,.98]);
  b.face(roof,at(-(dx+.16)*s,h-.03,edge*1.12),at((dx+.16)*s,h-.03,edge*1.12),at(dx*.66*s,peak,0),at(-dx*.66*s,peak,0),'#ffdfc2',[0,.1,1,.68]);
  b.face(roof,at((dx+.16)*s,h-.03,edge*1.12),at((dx+.16)*s,h-.03,-edge*1.12),at(dx*.66*s,peak,0),at(dx*.66*s,peak,0));
 }
 b.put('box',sand,x,y+h-.05,z,w+.21,.125,2*dz+.22,0,angle);
 b.put('box',russet,x,y+peak,z,w*.71,.108,.115,0,angle);
 // Projecting sills, corbels and a recessed shadow below the tile eave.
 for(const s of [-1,1]){
  b.put('box','#8a5335',...at(0,h-.135,s*(dz+.016)),w,.065,.043,0,angle);
  for(const side of [-1,1]){
   b.put('box',sand,...at(dx*side*.45,h*.626,s*(dz+.03)),w*.245,.075,.18,0,angle);
  }
 }
 const chimney=at(dx*.68,h+w*.22,.18);
 b.put('box',white,...chimney,.29,.64,.33,0,angle);
 b.put('box',russet,chimney[0],chimney[1]+.3,chimney[2],.36,.13,.4,0,angle);
}

function tower(b,x,y,z,h,beacon){
 const tube=(t,r,height,tint)=>b.put('disc',tint,x,y+t,z,r,height,r);
 const width=beacon?1.78:2.24;
 tube(h*.5,width,h,white);
 if(beacon)for(const t of [.27,.68])tube(t*h,width+.025,h*.185,russet);
 tube(.08,width+.28,.25,sand);
 tube(h-.18,width+.23,.18,sand);
 tube(h-.04,width+.43,.18,beacon?ocean:russet);
 const crown=h+(beacon?.84:0);
 if(beacon){
  tube(h+.4,1.22,.85,'#ffcc43');
  for(let j=0;j<8;j++){
   const a=j*tau/8;
   b.put('box',ocean,x+.62*Math.cos(a),y+h+.42,z+.62*Math.sin(a),.067,.88,.064);
  }
  tube(crown,1.58,.14,ocean);
 }
 // Clay shingles wrap around the roof. Brass posts support a gallery
 // around the lantern, with projecting stone sills below the windows.
 const at=(a,r,t)=>[x+Math.sin(a)*r,y+t,z+Math.cos(a)*r];
 for(let j=0;j<16;j++){
  const a=j*tau/16,next=(j+1)*tau/16,r=width*.5+.26,u=j%4*.25;
  const peak=[x,y+crown+1.35,z];
  b.face(roof,at(a,r,crown),at(next,r,crown),peak,peak,'#ffdec1',[u,.08,u+.25,.86]);
  if(beacon){
   b.put('box',ocean,...at(a,1.04,h+.19),.038,.43,.038,0,a);
   b.put('box',sand,...at(a+tau/32,1.02,h+.39),.426,.058,.058,0,a+tau/32);
  }
 }
 tube(crown-.025,width+.53,.09,'#954229');
 tube(crown+1.36,.085,.64,ocean);
 b.put('ball','#ffc345',x,y+crown+1.67,z,.24,.24,.24);
 for(let i=0;i<6;i++){
  const a=i*tau/6;
  b.put('box',ocean,...at(a,width*.5,h*.57),.32,.58,.078,0,a);
  b.put('box',sand,...at(a,width*.51,h*.57-.31),.43,.085,.156,0,a);
  b.put('box','#ae683b',...at(a,width*.51,h*.57+.31),.44,.09,.134,0,a);
 }
}

// A sheet of water curls over the lip and breaks into streaks in the wind.
function cascade(clock){
 const g=new T.PlaneGeometry(1.16,9.8,12,32),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const t=1-g.attributes.uv.getY(i);
  const fall=Math.max(0,(t-.27)/.73);
  p.setXYZ(i,p.getX(i)*(1+fall*fall*.6+.088*Math.sin(34*t)),.08-10*fall*fall,Math.sin(fall*2.1)*2.4-.35+Math.min(0,t/.27-1)*3.64);
 }
 g.computeVertexNormals();
 const m=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false});
 m.onBeforeCompile=s=>{
  atmosphere(s);
  s.uniforms.flowTime=clock;
  s.vertexShader='varying vec2 stream;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   stream=uv;
   #include <begin_vertex>`);
  s.fragmentShader='varying vec2 stream;uniform float flowTime;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   float t=1.-stream.y;
   float u=stream.x+.02*sin(22.*t+flowTime*3.)*t;
   float spray=sin(31.*u+sin(21.*u)+t*2.);
   float glint=sin(42.*t-15.*flowTime+sin(22.*u)*4.+u*25.);
   float foam=smoothstep(.27,1.36,.6*spray+.48*glint)+.6*smoothstep(.35,.5,abs(u-.5));
   vec3 water=mix(vec3(.04,.47,.56),vec3(.36,.8,.94),t);
   outgoingLight=mix(water,vec3(1.,1.,.98),min(1.,foam+.34*t));
   diffuseColor.a=.9*(1.-smoothstep(.74,1.,t+.06*glint))*smoothstep(0.,.1,min(u,1.-u)+.04*spray);
   #include <opaque_fragment>`);
 };
 return new T.Mesh(g,m);
}

function village(index,rng,materials,rotor,falls){
 const group=new T.Group(),b=new Surface(),plants=new Surface();
 const water=index===1||index===3;
 const mill=index===0||index===3;
 const light=index===2;
 const r=index===4?4.3:5.7;
 terrace(b,plants,rng,0,0,0,r,8+rng()*3,17);
 if(index!==4){
  terrace(b,plants,rng,-.54,1.34,-1.65,3.45,2.2,9);
  if(mill||light){
   tower(b,-.83,1.34,-.74,4.03,light);
   if(mill){
    const sail=rotor.clone();
    sail.material=rotor.material.clone();sail.material.onBeforeCompile=atmosphere;sail.material.forceSinglePass=true;sail.material.depthWrite=true;
    sail.scale.setScalar(.78);sail.position.set(-.83,4.93,.52);
    group.add(sail);group.userData.sail=sail;
   }
  }else{
   house(b,-.74,1.34,-1.47,3.8,3.45,-.24,index);
  }
  house(b,2.98,0,-.63,2.75,2.44+.48*rng(),-.56,index+2);
  if(!water)house(b,-1.64,0,2.3,2.87,2.25,.24,index+1);
  for(let i=0;i<4;i++){
   plant(plants,1,-3.45+i*.44,1.25,-1.47-i*.63,3+rng()*2,rng()*3);
  }
  plant(plants,0,-3.82,0,1.3,2.83,.5);
  plant(plants,1,3.47,0,1.69,3.6,-.2);
  if(water){
   const stream=falls.clone();stream.position.set(-.28,0,r*.91);
   group.add(stream);
   // A small spring feeds the falls through a channel in the meadow.
   plant(plants,2,-.32,.29,1.25,2.28,.4);
   for(const side of [-1,1])for(let k=0;k<5;k++){
    plant(plants,k%3===0?2:3,-.28+side*(1+.33*rng()),.08,1.39+k*.82,1.24+.47*rng(),rng());
   }
  }else{
   for(let j=0;j<7;j++){
    b.put('box','#ae805b',1.05,.06+j*.082,3.86-j*.5,1.44,.18+j*.164,.54);
    b.put('box','#f5d19d',1.05,.16+j*.164,3.86-j*.5,1.5,.06,.55);
   }
   plant(plants,2,-1.2,.34,3.75,1.44,.08);
   for(let i=0;i<5;i++)plant(plants,3,2.09,.08+i*.123,3.75-i*.53,1.5,rng());
   // A white stone parapet facing the cliff.
   for(let j=0;j<7;j++){
    const a=j*.11+1.6;
    b.put('box',white,4.58*Math.cos(a),.27,4.58*Math.sin(a),.22,.57,.23,0,-a);
    b.put('box',sand,4.58*Math.cos(a),.57,4.58*Math.sin(a),.3,.14,.52,0,-a);
   }
  }
 }else{
  plant(plants,0,-.4,-.04,0,4.67,.29);
  for(let i=0;i<3;i++)plant(plants,1,1.27+.77*i,0,-1.2+i*.4,1.93+rng()*1.76,rng());
  for(let i=0;i<9;i++)plant(plants,i%2+2,rng()*4-2,.07,1.1+rng()*1.9,1+rng(),rng());
 }
 const ground=b.mesh(materials.stone,{cast:false,receive:false});
 const trees=plants.mesh(materials.trees,{cast:false,receive:false});
 group.add(ground,trees);
 return group;
}

// The foreground passes at track speed. The painted skyline slips by more
// slowly behind it. Reuse the five meshes with a different heading each lap.
export class Headlands{
 constructor(scene,loader,rotor,wisps){
  this.clock={value:0};
  this.materials={stone:masonry(loader),trees:foliage(loader,this.clock)};
  const rng=random(32861),falls=cascade(this.clock);
  this.shores=Array.from({length:5},(_,index)=>{
   const group=village(index,rng,this.materials,rotor,falls);
   const mist=wisps[index%2].clone();
   mist.material=mist.material.clone();
   mist.scale.setScalar(.68);
   group.add(mist);
   scene.add(group);
   return {group,mist,offset:index*36+16,phase:rng()*tau};
  });
 }
 update(travel,time,aspect,fast){
  this.clock.value=time;
  const visible=!!this.materials.stone.map.image&&!!this.materials.trees.map.image;
  const lateral=T.MathUtils.clamp((aspect-.5)*.94,0,1);
  for(const {group,mist,offset,phase} of this.shores){
   const t=travel-offset,pass=Math.floor((t+145)/180),depth=t-pass*180;
   group.visible=visible&&depth> -118&&depth<25;
   if(!group.visible)continue;
   const side=(Math.floor(offset/36)+pass)%2?1:-1;
   const k=phase+pass*3.6;
   group.scale.setScalar(.96+.09*Math.cos(k));
   group.position.set(side*(12.0+1.76*lateral+.92*Math.cos(k)), -2.82+1.65*Math.sin(k)+.18*Math.sin(.62*time+k),depth);
   group.rotation.y=-side*(.72+.24*Math.sin(k));
   mist.visible=!fast&&!!mist.material.map.image&&depth> -83;
   if(mist.visible){
    mist.rotation.y=-group.rotation.y;
    mist.position.set(side*1.26+Math.sin(time*.37+phase)*1.86,-7.65+.62*Math.sin(k),3.16);
    mist.material.opacity=.78*T.MathUtils.smoothstep(depth,-83,-55);
   }
   const sail=group.userData.sail;
   if(sail){
    sail.rotation.z=time*.87+k;
    sail.visible=depth> -96;
   }
  }
 }
}
