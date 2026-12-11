import * as T from './vendor/three.module.js';
import {Headlands} from './headlands.js';
import {Builder,random,unlit} from './look.js';

// Atlas regions in painted pixels. Independent crops keep the spires and vines
// intact. Share each texture and each relief mesh across the entire flight.
const ports=[
 ['ports',12,6,618,623,15.8],
 ['ports',626,5,1249,591,19.8],
 ['ports',22,626,603,1252,15.6],
 ['ports',621,629,1240,1245,17.2],
 ['terraces',28,48,603,565,17.5],
 ['terraces',618,125,1250,469,27.5],
 ['terraces',30,569,553,1230,13.9],
 ['terraces',569,612,1249,1210,18.4]
];
const clouds=[
 ['clouds',4,116,1252,550,19],
 ['clouds',2,760,1252,1140,24]
];
const fleet=[
 ['fleet',78,16,554,622,3.9],
 ['fleet',674,0,1222,623,4.6],
 ['fleet',706,636,1164,1248,3.55],
 ['fleet',4,708,630,1104,13.5]
];

function paintLayer(loader,name){
 const texture=loader.load(new URL('./assets/'+name+'.webp',import.meta.url).href);
 texture.colorSpace=T.SRGBColorSpace;
 texture.anisotropy=2;
 return new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,alphaTest:.044});
}

// The surface slopes back at the peaks, juts out at the promenade, and
// recedes under the cliff. The camera gets a little parallax as it passes.
function relief([name,x0,y0,x1,y1,width],materials,land){
 const height=width*(y1-y0)/(x1-x0);
 const geo=new T.PlaneGeometry(width,height,land?16:10,land?16:10);
 const {uv,position}=geo.attributes;
 for(let i=0;i<position.count;i++){
  const u=uv.getX(i),v=uv.getY(i);
  const dome=Math.max(0,1-(u-.5)**2*3.8-(v-(land?.42:.56))**2*3.6);
  position.setZ(i,(dome-.6)*width*(land?.091:.085));
  uv.setXY(i,(x0+(x1-x0)*u)/1254,1-(y1-(y1-y0)*v)/1254);
 }
 return new T.Mesh(geo,materials[name]);
}

function windmill(){
 const sail=new Builder();
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,x=Math.cos(a),y=Math.sin(a);
  const at=(r,w,z)=>[r*x-w*y,r*y+w*x,z];
  sail.put('box','#67412e',1.6*x,1.6*y,.025,3.2,.041,.04,0,0,a);
  const linen=i%3?'#ffdea9':'#fff6db';
  sail.tri(linen,at(.53,0,0),at(3.04,0,0),at(2.87,.91,0));
  for(const fraction of [.25,.5,.75]){
   const r=3.04-fraction*.17,w=.91*fraction;
   sail.tri('#e2b685',at(.53,0,.012),at(r,w,.012),at(r,w+.026,.012));
  }
  sail.put('box','#af703e',3.06*x-.5*y,3.06*y+.5*x,.024,.021,1.15,.023,0,0,a+.15);
  sail.tri('#d29455',at(.53,0,0),at(2.87,.91,0),at(2.83,.99,0));
  sail.put('box','#965936',2.88*x-.45*y,2.88*y+.45*x,.03,.049,.94,.04,0,0,a+.18);
 }
 sail.put('disc','#573325',0,0,.06,.49,.24,.49,Math.PI/2);
 sail.put('ball','#eeab50',0,0,.22,.29,.23,.29);
 const m=sail.mesh(unlit({side:T.DoubleSide,transparent:true,depthWrite:false}),{cast:false,receive:false});
 m.position.set(2.11,4.9,.14);
 return m;
}

export class Archipelago{
 constructor(scene){
  const loader=new T.TextureLoader(),materials={};
  for(const name of ['ports','terraces','fleet','clouds'])materials[name]=paintLayer(loader,name);
  this.islands=ports.map(spec=>relief(spec,materials,true));
  this.craft=fleet.map(spec=>relief(spec,materials,false));
  this.wisps=clouds.map(spec=>relief(spec,materials,false));
  this.rotor=windmill();
  this.shore=new Headlands(scene,loader,this.rotor,this.wisps);
  this.props=[];
  const rng=random(5726);
  for(const side of [-1,1]){
   const add=(row,z,kind)=>{
    const group=new T.Group();
    this.props.push({group,side,row,z,kind,phase:rng()*Math.PI*2});
    scene.add(group);
   };
   for(let i=0;i<5;i++)add(i,10+i*38+(side>0?22:0),'isle');
   for(let i=0;i<4;i++)add(i,6+i*48+(side>0?19:0),'balloon');
   add(0,side<0?100:19,'ship');
  }
 }
 reset(){for(const prop of this.props)prop.depth=undefined;}
 positionNext(prop,pass,port){
  const {group,side,kind,phase,row}=prop;
  const rng=random(Math.round(phase*1e6)+pass*6481);
  const land=kind==='isle',ship=kind==='ship';
  const variant=land?(row+(side>0?3:0)+pass*5+8)%8:ship?3:(row+pass+3+(side>0?1:0))%3;
  const base=(land?this.islands:this.craft)[variant];
  if(prop.variant!==variant){
   const painted=base.clone();
   painted.material=prop.paint??=base.material.clone();
   painted.material.map=base.material.map;
   group.clear();group.add(painted);
   prop.rotor=null;prop.wisp=null;
   if(land&&variant===4){
    const rotor=this.rotor.clone();
    rotor.material=prop.sails??=this.rotor.material.clone();
    group.add(rotor);prop.rotor=rotor;
   }
   if(land&&[0,2,4,5,7].includes(variant)){
    const wisp=this.wisps[variant%2].clone();
    wisp.material=prop.mist??=wisp.material.clone();
    wisp.position.set(side*2,-base.geometry.parameters.height*.455,2.2);
    group.add(wisp);prop.wisp=wisp;
   }
   prop.variant=variant;
  }
  const size=(land?.88:ship?.82:.83)+rng()*(land?.3:.47);
  group.scale.setScalar(size*(!land&&!ship&&port===3?1.35:1));
  prop.extent=base.geometry.parameters.width*group.scale.x/2;
  prop.gap=land?17+rng()*12:ship?12+rng()*12:4+rng()*15;
  prop.y=land?1.6-rng()*7+(port===1?1.7:0):ship?13.5+rng()*8:5.4+rng()*9;
 }
 update(travel,time,port,aspect,low){
  this.shore.update(travel,time,aspect,low);
  for(const prop of this.props){
   const {group,side,z,kind,phase}=prop;
   const land=kind==='isle',ship=kind==='ship';
   const rate=land?.365:ship?.18:.46;
   const d=travel*rate-z,pass=Math.floor(d/190);
   const depth=d-pass*190-168;
   if(prop.depth===undefined||depth<prop.depth-90)this.positionNext(prop,pass,port);
   prop.depth=depth;
   group.visible=!!prop.paint.map.image&&depth>(low?-100:-123)&&depth<10;
   if(!group.visible)continue;
   prop.paint.opacity=T.MathUtils.smoothstep(depth,low?-100:-123,-58);
   if(land)prop.paint.color.setRGB(.93,.954,1);
   if(land)prop.paint.opacity*=1-T.MathUtils.smoothstep(depth,-15,-3);
   const sway=Math.sin(time*.55+phase);
   const space=T.MathUtils.clamp((aspect-.44)/.92,0,1);
   const gap=prop.gap*(.27+.73*space);
   const drift=sway*(land?.45:ship?4:1.3);
   // Keep the distant layer outside the path of the near cliffs as it passes.
   const separation=land?T.MathUtils.smoothstep(depth,-64,-23)*7:0;
   group.position.set(side*(5.5+prop.extent+gap+drift+separation),prop.y+sway*(land?.23:.7),depth);
   group.rotation.y=land?-side*.07:0;
   group.rotation.z=land?0:sway*(ship?.055:.082);
   if(prop.rotor){
    prop.rotor.rotation.z=phase-time*.78;
    prop.sails.opacity=prop.paint.opacity;
   }
   if(prop.wisp){
    prop.wisp.visible=!low&&!!prop.mist.map.image;
    prop.wisp.position.x=side*2+Math.sin(time*.29+phase)*2.6;
    prop.mist.opacity=prop.paint.opacity*.82;
   }
  }
 }
}
