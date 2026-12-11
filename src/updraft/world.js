import * as T from './vendor/three.module.js';
import {Builder,random,contactTexture,unlit} from './look.js';
import {PLAYER_Z,SKY_PORTS} from './rules.js';

const TAU = 2 * Math.PI;
const ivory = '#fff1cd', ink = '#203858', red = '#ed4636', teal = '#087e90', gold = '#ffb22c';
const deckLength = 24;
const material = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const markers = unlit({side:T.DoubleSide});


function post(b,x,y,z,height){
 b.put('tube10',ink,x,y+height/2,z,.105,height,.105);
 b.put('tube10',gold,x,y+height,z,.16,.1,.16);
}

function runway(){
 const b=new Builder(), lights=new Builder();
 b.put('box',ink,0,-.32,0,8.9,.52,deckLength);
 for(let section=0;section<8;section++){
  const z=-10.5+section*3;
  for(let lane=-1;lane<=1;lane++){
   const x=lane*2.55;
   const paint=['#497487','#4e7c8c','#53818d','#507e8c'][(section+lane+1)%4];
   b.put('box',paint,x,-.05,z,2.543,.1,2.982);
   for(const side of [-1,1]){
    b.put('disc','#345367',x+side*1.16,.003,z+1.34,.045,.009,.045);
    if(Math.abs(lane)===1&&side===lane)b.put('box','#264b62',x+side*1.095,.005,z,.023,.009,3);
   }
  }
  for(const s of [-1,1]){
   b.put('box','#ffefc9',s*1.275,.005,z,.065,.01,1.55);
   b.put('box',ivory,s*3.79,.006,z,.09,.012,3);
   b.put('box','#294f65',s*4.11,-.035,z,.55,.11,3);
   b.put('box',ivory,s*4.24,.04,z,.31,.065,3);
   for(const dz of [-.75,.75]){
    const stripe=(section%2===0)?red:'#1964a7';
    b.put('box',stripe,s*4.24,.078,z+dz,.315,.012,.74,0,0,0);
   }
   if(section%2===0){
    b.put('box',ink,s*4.08,.12,z,.31,.21,.44);
    lights.put('box','#fff5ae',s*4.08,.18,z+.21,.22,.085,.04);
   }
  }
 }
 const g=new T.Group();
 const mesh=b.mesh(material,{cast:false});
 g.add(mesh,lights.mesh(markers,{cast:false,receive:false}));
 return g;
}

function house(b,x,y,z,size,rng){
 const width=size*(.72+rng()*.55),height=size*(.75+rng()*.64),depth=size*.8;
 const wall=['#ffedc7','#fff8df','#f0c899','#eeac78'][Math.floor(rng()*4)];
 b.put('box',wall,x,y+height/2,z,width,height,depth);
 const roof=['#df5432','#ce4931','#e47940'][Math.floor(rng()*3)];
 for(const s of [-1,1]){
  b.put('box',roof,x+s*width*.26,y+height+.12*width,z,width*.64,.15,depth+.33,0,0,-s*.47);
  b.put('box','#265871',x+s*width*.23,y+height*.68,z+depth*.5,width*.15,height*.23,.06);
  b.put('box','#2c7284',x+s*width*.5,y+height*.6,z, .07,height*.25,.42);
 }
 b.tri(wall,[x-width/2,y+height,z+depth/2],[x+width/2,y+height,z+depth/2],[x,y+height+.25*width,z+depth/2]);
 b.put('box','#29445a',x,y+height*.22,z+depth*.5,width*.2,height*.45,.1);
 b.put('box',ivory,x+width*.28,y+height+.34*width,z-.18,.32,.85,.34);
}

function island(seed,mill){
 const rng=random(seed),b=new Builder(),group=new T.Group();
 // Broken basalt cliffs with a grass shelf, staggered seams and hanging vines.
 const n=17;
 const rim=Array.from({length:n},(_,i)=>{
  const angle=i*TAU/n,radius=4.95+rng()*1.65;
  const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius*.86;
  return [[x,.08,z],[x*1.03,-.28-rng()*.49,z*1.03],
   [x*(.91+rng()*.15),-1.8-rng()*2.9,z*.95],
   [x*.55,-4.2-rng()*2.9,z*.55],[x*.24+.4,-6.3-rng()*3,z*.24]];
 });
 const rock=['#996961','#916363','#c8805d','#b7745f','#a36558'];
 for(let i=0;i<n;i++){
  const a=rim[i],c=rim[(i+1)%n];
  b.tri('#96c94f',[0,.08,0],a[0],c[0]);
  b.quad(i%3?'#72b654':'#88c447',a[0],c[0],c[1],a[1]);
  for(let j=1;j<=3;j++){
   const shade=rock[Math.floor(rng()*rock.length)];
   b.tri(shade,a[j],c[j],a[j+1]);
   b.tri(j===3?'#614f64':rock[(i+j)%rock.length],c[j],a[j+1],c[j+1]);
  }
  b.tri('#5e4e62',a[4],c[4],[.45,-9.45,0]);
  if(i%2){
   const [x,y,z]=a[1];
   for(let k=0;k<3;k++)b.put('rock','#398657',x+k*.14,y-rng()*.45,z+.1,.38,1.2+rng()*2,.35,.05,0,.05);
  }
 }
 for(const x of [-3.2,0,3.25])house(b,x,0,-1.1+rng(),2.2,rng);
 if(!mill){
  house(b,1.75,.1,2.1,2.5,rng);
  // Harbor bell tower with an open lantern and a tiled roof.
  b.put('box','#ffe0a0',-1.5,2.6,1.35,1.87,5.15,1.75);
  b.put('box',ivory,-1.5,5.2,1.35,2.15,.26,2.1);
  for(const x of [-2.22,-.78])for(const z of [.7,2])b.put('box',ivory,x,5.9,z,.21,1.5,.22);
  b.put('ball','#be6729',-1.5,5.99,1.35,.8,1.12,.78);
  b.put('peak','#d9512c',-1.5,7.5,1.35,3.15,2,3.1,0,Math.PI/4);
  b.put('box','#236277',-1.5,4,2.23,.53,1.06,.07);
  b.put('tube',ink,-1.5,8.8,1.35,.08,1.5,.08);
  b.tri(red,[-1.5,9.5,1.35],[-1.5,8.8,1.35],[-.25,9.12,1.35]);
 }
 for(let i=0;i<10;i++){
  const x=rng()*5-2.5,z=3.4+rng()*.35;
  b.put('rock',i%2?'#e54a47':'#ffba26',x,.38,z,.63,.46,.65,.2,rng(),.1);
 }
 for(let i=0;i<15;i++){
  const a=rng()*TAU,x=4.55*Math.cos(a),z=4.05*Math.sin(a);
  const h=.95+rng()*2.8;
  b.put('ball',i%2?'#12625c':'#2b8461',x,h/2,z,.55+rng()*.47,h,.74);
 }
 if(mill){
  const tower=new T.CylinderGeometry(.87,1.46,5,14);
  b.put(tower,ivory,0,2.5,2.3);
  b.put('cone',red,0,5.65,2.3,2.5,1.65,2.5);
  b.put('box',teal,0,.7,3.62,.6,1.35,.25);
  const sails=new Builder();
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2,s=Math.sin(a),c=Math.cos(a);
   sails.put('box','#794634',s*2,c*2,0,.1,4,.11,0,0,-a);
   sails.put('box',ivory,s*2.55+c*.32,c*2.55-s*.32,0,.59,2.8,.06,0,0,-a);
   sails.put('box',red,s*3.7+c*.32,c*3.7-s*.32,.04,.6,.28,.05,0,0,-a);
  }
  sails.put('ball','#994129',0,0,.05,.59,.59,.44);
  const rotor=sails.mesh(material,{cast:false,receive:false});
  rotor.position.set(0,4.15,3.85);group.add(rotor);group.userData.rotor=rotor;
 }
 group.add(b.mesh(material,{cast:false,receive:false}));
 return group;
}

function balloon(color){
 const b=new Builder(),sectors=16;
 const profile=[[.4,-2.24],[.7,-1.7],[1.48,-.7],[1.82,.08],[1.87,.82],[1.65,1.56],[1.16,2.06],[.65,2.3],[0,2.38]];
 const point=([radius,y],a)=>[radius*Math.cos(a),y,radius*Math.sin(a)];
 for(let i=0;i<sectors;i++){
  const a=i*TAU/sectors,c=(i+1)*TAU/sectors;
  for(let j=0;j<profile.length-1;j++){
   const lo=profile[j],hi=profile[j+1];
   b.quad(i%2?color:ivory,point(lo,a),point(hi,a),point(hi,c),point(lo,c));
  }
 }
 b.put('tube10',color,0,-2.23,0,.9,.17,.9);
 b.put('box','#9c5732',0,-3.18,0,.87,.58,.82);
 b.put('box','#593637',0,-2.93,0,.96,.09,.9);
 for(const x of [-.34,.34])for(const z of [-.28,.28])b.put('tube',ink,x,-2.56,z,.045,.84,.045);
 return b.mesh(material,{cast:false,receive:false});
}

function airship(){
 const b=new Builder(),group=new T.Group();
 b.put('ball',ivory,0,0,0,4.8,4.7,14);
 b.put('ball',red,0,.1,-5.1,3.3,3.4,4.1);
 for(const z of [-2.75,2.75])b.put('tube10',teal,0,0,z,4.49,.23,4.52,Math.PI/2);
 b.put('box',red,0,1.35,5.1,.24,3.08,2.17,-.36);
 b.put('box',red,0,.12,5.3,6.3,.22,2);
 b.put('box',ink,0,-2.28,0,1.3,1.08,4.45);
 for(const side of [-1,1])for(let i=-2;i<=2;i++)b.put('box','#ffda85',side*.665,-2.2,i*.76,.04,.45,.5);
 group.add(b.mesh(material,{cast:false,receive:false}));
 return group;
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

function obstacle(kind){
 const b=new Builder(),paint=new Builder(),g=new T.Group();
 const crate=(x,y,w,h,d,color)=>{
  b.put('box',color,x,y+h/2,0,w,h,d);
  for(const s of [-1,1]){
   b.put('box','#9c4833',x+s*w*.4,y+h/2,0,w*.078,h+.015,d+.04);
   b.put('box','#f9b747',x,y+h/2+s*h*.414,0,w+.025,.08,d+.055);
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
  for(const x of [-.64,0,.64])for(const s of [-1,1])paint.put('box','#fbffff',x+s*.117,2.09,.217,.38,.119,.02,0,0,s*.74);
 }else if(kind==='bramble'){
  crate(0,.02,1.66,1.4,1.06,'#bd503a');crate(0,1.45,1.63,1.35,1.04,'#dc5635');
  for(const y of [.72,2.12]){
   paint.put('box',red,0,y,.575,.95,.95,.035,0,0,Math.PI/4);
   for(const a of [-1,1])paint.put('box',ivory,0,y,.61,.79,.145,.035,0,0,a*.785);
  }
 }else{
  const wide=kind==='barrier',width=wide?2.12:1.72,height=wide?.59:.55,depth=wide?.66:1.03;
  crate(0,.01,width,height,depth,wide?'#e57e2f':'#bc6932');
  paint.put('box',ink,0,.3,depth/2+.05,width*.67,.43,.05);
  for(const x of [-.4,0,.4])for(const s of [-1,1])paint.put('box','#ffdf50',x+s*.08,.31,depth/2+.087,.26,.09,.024,0,0,-s*.75);
 }
 g.add(b.mesh(material),paint.mesh(markers,{cast:false,receive:false}));
 g.traverse(o=>{if(o.geometry)o.geometry.userData.shared=true;});
 return g;
}

export class SkyWorld{
 constructor(game){
  this.game=game;this.travel=0;this.time=0;
  const {scene,sun,hemi}=game;
  scene.fog=new T.Fog('#b5e5fc',36,142);
  scene.background=new T.Color('#82cff8');
  new T.TextureLoader().load('./assets/sky.webp',texture=>{
   texture.colorSpace=T.SRGBColorSpace;
   scene.background=texture;
   this.fitBackdrop();
  });
  sun.color.set('#fff2d3');sun.intensity=2.25;
  sun.target.position.set(0,0,-10);scene.add(sun.target);
  sun.position.set(-26,39,-25);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:24,bottom:-22,near:1,far:110});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00025;sun.shadow.normalBias=.016;
  hemi.color.set('#e1f4ff');hemi.groundColor.set('#bcc7ff');hemi.intensity=1.95;
  this.sunTint=new T.Color('#fff2d3');
  this.skyTint=new T.Color('#ffffff');
  const section=runway();
  this.deck=Array.from({length:7},()=>{const tile=section.clone();scene.add(tile);return tile;});
  this.finish=finishGate();scene.add(this.finish);this.finish.visible=false;
  this.props=[];
  const rng=random(5726);
  const add=(mesh,x,y,z,scale,kind)=>{
   mesh.scale.setScalar(scale);mesh.rotation.y=kind==='ship'?-.93:(rng()-.5)*.68;
   this.props.push({mesh,x,y,z,kind,phase:rng()*TAU,scale});scene.add(mesh);
  };
  for(const s of [-1,1]){
   for(let i=0;i<5;i++){
    const z=i*34+(s===1?20:4);
    add(island(981+i*37+s,i%2===0),s*(14+rng()*12),-2.8-rng()*6,z,.69+rng()*.69,'island');
    add(balloon([red,teal,'#ff9823','#da4556',ink][i]),s*(8+rng()*14),1.6+rng()*12,z+13,.58+rng()*.76,'balloon');
   }
  }
  add(airship(),-24,13,96,1.15,'ship');
  add(airship(),29,8,23,1.25,'ship');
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
  for(const prop of this.props)prop.depth=undefined;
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
   if(spot.visible){spot.position.set(pos.x,ground+.025,pos.z-.04);spot.material.opacity=.55*(1-height/.64)**2;spot.scale.setScalar(.8+height*.6);}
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
  for(const prop of this.props){
   const {mesh,x,y,z,kind,phase,scale}=prop;
   const isBalloon=kind==='balloon',isShip=kind==='ship';
   const rate=isShip?.16:isBalloon?.54:.72;
   const depth=24-((z+170-this.travel*rate%170)%170);
   // Reposition set pieces beyond the horizon to vary successive stretches.
   if(prop.depth===undefined||depth<prop.depth-80){
    const pass=Math.floor((this.travel*rate-z)/170);
    const rng=random((pass+3)*1207+Math.round(phase*1e5));
    const density=this.port===3?1.42:this.port===1?.72:1;
    prop.altitude=(rng()-.5)*3+(isBalloon?0:this.port===1?2:0);
    prop.lateral=(rng()-.35)*5;
    mesh.scale.setScalar(scale*(isBalloon?density:1)*(.9+rng()*.22));
   }
   prop.depth=depth;
   mesh.visible=depth>(this.low?-98:-140);
   if(!mesh.visible)continue;
   const drift=Math.sin(this.time*.5+phase);
   const side=x+Math.sign(x)*prop.lateral+drift*(isShip?4:1);
   const safeX=Math.sign(x)*Math.max(5.8+mesh.scale.x*(isBalloon?2:isShip?6:6.8),Math.abs(side));
   mesh.position.set(safeX,y+prop.altitude+drift*(isBalloon?1:.35),depth);
   if(mesh.userData.rotor)mesh.userData.rotor.rotation.z=this.time*.84+phase;
   if(isBalloon)mesh.rotation.z=drift*.078;
  }
 }
 obstacle(group,kind){
  if(!this.obstacles.has(kind))this.obstacles.set(kind,obstacle(kind));
  group.add(this.obstacles.get(kind).clone());
  return {bramble:1.08,case:1.05,sign:.44,barrier:.67}[kind];
 }
}
