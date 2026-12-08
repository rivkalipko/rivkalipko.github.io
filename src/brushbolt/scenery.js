import * as THREE from './vendor/three.module.js';
import {cityProfile,seededRandom,districtFor,INSPIRATION} from './city-profiles.js';
import {surfaceMaterial,createSky} from './graphics.js';
export class Scenery{
 constructor(game){this.game=game;this.materials=new Map();this.night={value:0};this.time={value:0};this.day=new THREE.Color();this.dusk=new THREE.Color(0x7a718f);this.darkSky=new THREE.Color(0x222e56);this.sky=createSky(game.scene);this.foliage=new THREE.IcosahedronGeometry(1,2);this.cone=new THREE.ConeGeometry(1,1,8);this.mansard=new THREE.CylinderGeometry(.64,1,1,4);this.mansard.rotateY(Math.PI/4);this.palmLeaf=new THREE.BufferGeometry();const vertices=[],indices=[];const frond=[[0,.02,0],[.55,.24,.25],[1.3,.22,.2],[2,.15,-.2],[2.5,.005,-.75]];for(const [z,w,y] of frond)vertices.push(-w,y,z,w,y,z);for(let i=0;i<4;i++){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}this.palmLeaf.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));this.palmLeaf.setIndex(indices);this.palmLeaf.computeVertexNormals();this.setCity(null);}
 mat(color,kind='concrete'){const key=`${color}:${kind}`;if(!this.materials.has(key))this.materials.set(key,surfaceMaterial(color,kind,this.night,this.time));return this.materials.get(key);}
 box(group,w,h,d,color,x,y,z,kind='concrete'){const m=new THREE.Mesh(this.game.boxGeometry,this.mat(color,kind));m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=h>1&&Math.abs(x)<16;m.receiveShadow=true;group.add(m);return m;}
 clear(group){if(!group)return;group.traverse(o=>{if(o.isInstancedMesh)o.dispose();});this.game.scene.remove(group);}
 setQuality(quality,force=false){if(!force&&this.quality===quality)return;this.quality=quality;for(const mat of [...this.materials.values(),...this.game.batchMaterials.values()]){const maps=mat.userData.pbr;if(maps){mat.normalMap=quality==='fast'?null:maps.normalMap;mat.roughnessMap=quality==='fast'?null:maps.roughnessMap;mat.needsUpdate=true;}}}
 setCity(city){
  this.profile=cityProfile(city);const p=this.profile;this.seed=`${INSPIRATION}:${p.name}`;this.sequence=0;
  this.clear(this.base);for(const d of this.game.decor)this.clear(d.mesh);this.game.decor=[];
  this.base=new THREE.Group();this.game.scene.add(this.base);this.game.baseGround=this.box(this.base,300,.3,420,p.desert?0xb9a789:0x697462,0,-.65,-120,'land');
  this.box(this.base,9,.2,380,0x5d625e,0,-.18,-100,'ballast');
  for(const lane of [-1,0,1])for(const side of [-1,1]){this.box(this.base,.11,.11,380,0x899796,lane*2.55+side*.64,.06,-100,'metal');this.box(this.base,.22,.05,380,0x394440,lane*2.55+side*.64,-.005,-100,'metal');}
  // Third-rail electrification keeps the view open: no floating overhead wires.
  for(const side of [-1,1]){this.box(this.base,.13,.16,380,0x676d64,side*4.2,.07,-100,'metal');this.box(this.base,3.2,.35,380,0xb4b3a4,side*6.1,-.02,-100,'paving');this.box(this.base,.22,.43,380,0xd1c9b3,side*4.57,.01,-100);this.box(this.base,6,.08,380,0x444e51,side*10,-.12,-100,'asphalt');}
  const ties=new THREE.Group();ties.position.z=12;
  for(let i=0;i<120;i++)for(let lane=-1;lane<=1;lane++)this.box(ties,1.75,.09,.22,0x454138,lane*2.55,-.005,-i*1.65);
  this.game.batchGroup(ties);this.game.scene.add(ties);this.game.decor.push({mesh:ties,loop:1.65,ties:true});
  for(let i=0;i<10;i++)for(const side of [-1,1])this.addChunk(side,12-i*20,i);
  if(p.hills)for(const side of [-1,1])for(let i=0;i<5;i++){const hill=new THREE.Mesh(this.foliage,this.mat(p.green,'foliage'));hill.scale.set(25+i*3,13+i*4,30);hill.position.set(side*(55+i*10),0,-50-i*27);this.base.add(hill);}
  this.game.batchGroup(this.base);this.setQuality(this.quality||'auto',true);this.updateLighting(0);
 }
 tree(g,x,z,rng){
  const p=this.profile,height=2.8+rng()*1.5;this.box(g,.19,height,.2,0x6d5841,x,height/2,z);
  if(p.tree==='palm'){
   for(let i=0;i<7;i++){const material=this.mat(p.green,'foliage');material.side=THREE.DoubleSide;const leaf=new THREE.Mesh(this.palmLeaf,material);leaf.position.set(x,height,z);leaf.rotation.y=i*Math.PI/3.5;leaf.castShadow=true;g.add(leaf);}
  }else{
   const count=p.tree==='pine'?4:11;
   for(let i=0;i<count;i++){
    const angle=i*2.399,spread=p.tree==='pine'?.15:Math.sqrt(i/count)*1.05;
    const leaf=new THREE.Mesh(p.tree==='pine'?this.cone:this.foliage,this.mat(p.green,'foliage'));leaf.position.set(x+Math.cos(angle)*spread,height+(p.tree==='pine'?i*.45:rng()*.85),z+Math.sin(angle)*spread);leaf.scale.set(p.tree==='pine'?1-i*.18:.50+rng()*.25,p.tree==='pine'?1.5:.55+rng()*.25,p.tree==='pine'?1-i*.18:.50+rng()*.25);leaf.rotation.y=rng()*6;leaf.castShadow=true;g.add(leaf);
   }
  }

 }
 addChunk(side,z,index){const g=new THREE.Group();g.position.set(side*12,0,z);this.game.scene.add(g);const chunk={mesh:g,side,loop:200,index};this.fillChunk(chunk);this.game.decor.push(chunk);}
 fillChunk(chunk){
  const g=chunk.mesh;g.traverse(o=>{if(o.isInstancedMesh)o.dispose();});g.clear();
  const p=this.profile,side=chunk.side,district=districtFor(chunk.index,this.seed),rng=seededRandom(`${district.seed}:${side}`);chunk.district=district.kind;const kind=district.kind;
  const box=(w,h,d,c,x,y,z,material)=>this.box(g,w,h,d,c,x,y,z,material);
  // Local x=0 starts at the far sidewalk; the railway always stays unobstructed.
  if(kind==='waterfront'&&p.water&&side===1){
   box(40,.08,20,0x438e9d,20,-.08,0,'water');
   box(.3,.8,20,0xa3a596,0,.3,0,'paving');for(let i=-9;i<10;i+=2.5)box(.08,1.2,.08,0x455d61,-1,.6,i,'metal');box(.07,.07,20,0x657f80,-1,1.17,0,'metal');
   for(let i=0;i<3;i++){box(1.3,.55,3.2,0xe2d8c0,5+i*8,.35,-6+i*6);box(.08,4,.08,0xd0c6ab,5+i*8,2,-6+i*6);}
  }else if(kind==='park'){
   box(16,.13,19,p.desert?0xc7b395:0x617952,side*7,.01,0,'land');box(2,.15,20,0xb8ac91,side*2,.1,0,'paving');
   for(let i=0;i<7;i++)this.tree(g,side*(3+rng()*10),-8+rng()*16,rng);
   box(3,.35,3,0xb9b6a4,side*6,.2,0);box(2.7,.1,2.7,0x608e9e,side*6,.43,0,'glass');
  }else{
   const count=kind==='station'?2:3;
   for(let i=0;i<count;i++){
    const depth=4.4+rng()*1.2,width=4+rng()*4,height=(5+rng()*8)*p.height,centerZ=-7+i*6.4,centerX=side*(width/2+rng()*2);
    const color=p.walls[Math.floor(rng()*p.walls.length)];
    box(width,height,depth,color,centerX,height/2,centerZ,p.style==='glass'?'glass':['brick','tower','gable'].includes(p.style)?'brickwall':'wall');
    box(width+.18,.22,depth+.2,p.roof,centerX,height+.11,centerZ,'metal');
    box(width+.12,.5,depth+.1,0x726d62,centerX,.25,centerZ,'brick');
    if(['mansard','gable','terrace'].includes(p.style)){
     const roof=new THREE.Mesh(this.mansard,this.mat(p.roof));roof.position.set(centerX,height+.65,centerZ);roof.scale.set(width*.73,1.3,depth*.73);g.add(roof);
     for(const zz of [-depth*.27,depth*.27])box(.5,.8,.6,0xc9bfa7,centerX-side*width*.30,height+.7,centerZ+zz);
     for(let f=2;f<height;f+=2.2)box(width+.12,.13,depth+.12,0xc9bfa7,centerX,f,centerZ);
    }else{
     box(width*.6,1.3,depth*.6,p.roof,centerX,height+.8,centerZ,'metal');
     if(p.style==='tower'||p.style==='glass'){box(width*.5,height*.35,depth*.5,color,centerX,height*1.12,centerZ,'glass');box(.13,3,.13,0x9da9ac,centerX,height*1.35+1,centerZ,'metal');}
    }
    for(let row=2.2;row<Math.min(height,15);row+=2.08){box(.14,.09,depth+.05,0xb7b4a8,centerX-side*(width/2+.055),row,centerZ);}
    const detailStart=g.children.length;
    // Near facades have actual recessed glazing, jambs and projecting sills.
    // Frame coordinates match the world-scale facade shader exactly.
    const faceX=centerX-side*width/2;
    for(let row=1;row<Math.min(7,Math.floor(height*.48));row++){
     const yy=(row+.5)/.48;
     for(let col=Math.ceil((faceX+centerZ-depth/2+.7)*.57);col<(faceX+centerZ+depth/2-.55)*.57;col++){
      const zz=(col+.485)/.57-faceX;if(zz>centerZ+depth/2-.55)continue;
      box(.026,1.14,1.11,0x243743,faceX-side*.023,yy,zz,'glazing');
      box(.19,.09,1.25,0xb9b8aa,faceX-side*.075,yy-.62,zz);
      for(const edge of [-1,1])box(.075,1.26,.055,0x4a5355,faceX-side*.055,yy,zz+edge*.59,'metal');
      box(.075,.055,1.22,0x4a5355,faceX-side*.055,yy+.61,zz,'metal');
      box(.04,.035,1.11,0x849293,faceX-side*.043,yy,zz,'metal');
     }
    }
    for(let index=detailStart;index<g.children.length;index++)g.children[index].userData.detail=true;
    // Street-level shopfronts, awnings and lit signs distinguish districts.
    box(.09,1.4,depth*.62,0x274653,centerX-side*(width/2+.04),1.4,centerZ,'glass');
    const awning=box(.9,.13,depth*.75,p.accent,centerX-side*(width/2+.35),2.25,centerZ);awning.rotation.z=side*.12;
    if(p.style==='neon'||kind==='market'){const sign=box(.16,2.2,.75,p.accent,centerX-side*(width/2+.17),4.2,centerZ-depth/2+.5);sign.material=this.mat(p.accent,'metal');sign.material.emissive.setHex(p.accent);sign.material.emissiveIntensity=.35;}
    if(kind==='market'){box(2,1.5,2,p.walls[i%3],-side*3,.75,centerZ);box(2.3,.17,2.3,p.accent,-side*3,1.6,centerZ);}
   }
   // Varied distant skyline behind the street, instead of a repeated wall.
   for(let i=0;i<2;i++){const h=(8+rng()*13)*p.height;box(6+rng()*5,h,7,p.walls[(i+1)%3],side*(15+rng()*8),h/2,-6+i*12,'wall');}
  }
  if(kind==='station'){
   // Cantilever platform shelter; no cross-track cables or low hanging poles.
   box(3.4,.20,13,0x596d71,-side*5.4,4.6,0,'metal');for(const zz of [-5,5])box(.15,4.6,.15,0x75858a,-side*4.1,2.3,zz,'metal');
   box(.15,1.1,4,p.accent,-side*4.1,3.4,0);
  }
  if(kind!=='market')this.tree(g,-side*5,-6+rng()*12,rng);
  // Lamps, benches, parked cars and markings keep the ground recognizable.
  box(.10,4,.10,0x4c5a5d,-side*6.2,2,6,'metal');box(.8,.10,.25,0xdad4ab,-side*6.5,4,6);
  box(.6,.18,1.5,0x8d7760,-side*5.3,.6,3);for(const zz of [2.4,3.6])box(.45,.5,.12,0x4d5b57,-side*5.3,.25,zz);
  if(kind!=='station'){const carColor=[0xd6c6a5,0x3d6573,p.accent,0x803e3e][Math.floor(rng()*4)];box(1.6,.65,3.5,carColor,-side*2,.6,-5);box(1.4,.5,1.9,0x28464f,-side*2,1.15,-5,'glass');}
  for(let i=-8;i<9;i+=5)box(.13,.015,2.2,0xc8c5aa,-side*2,.0,i);
  this.game.batchGroup(g);
 }
 update(dt,speed,elapsed){
  this.time.value+=dt;
  for(const d of this.game.decor){d.mesh.position.z+=speed*dt;if(d.ties){if(d.mesh.position.z>13.65)d.mesh.position.z-=1.65;}else if(d.mesh.position.z>32){d.mesh.position.z-=d.loop;d.index=10+(this.sequence++>>1);this.fillChunk(d);}}
  // Keep the facade shader at distance; sub-pixel window frames only add GPU work.
  for(const d of this.game.decor)if(!d.ties)for(const part of d.mesh.children)if(part.userData.detail)part.visible=d.mesh.position.z>-(this.quality==='detail'?95:58);
  this.updateLighting(elapsed);
 }
 updateLighting(elapsed){
  // Sunset slowly arrives during a run; illuminated windows reveal the night route.
  const night=(1-Math.cos(Math.min(elapsed,150)/150*Math.PI))*.5;this.night.value=night;this.sky.uniforms.night.value=night;
  const p=this.profile,day=this.day.setHex(p.sky);day.lerp(this.dusk,night*.75);
  this.sky.uniforms.horizon.value.copy(day);this.sky.uniforms.top.value.setHex(0x5883a5).lerp(this.darkSky,night);
  this.game.scene.fog.color.copy(day);this.game.sun.intensity=3.0-night*1.65;this.game.hemi.intensity=.95-night*.2;this.game.scene.environmentIntensity=.42-night*.27;
  this.districtLabel=night>.65?'NEON NIGHTS':elapsed>35?'GOLDEN HOUR':'CITY EXPLORER';
 }
}
