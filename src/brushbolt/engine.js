import {StudioWorld} from './studio-world.js';
import {StudioAvatar} from './studio-avatar.js';
import * as THREE from './vendor/three.module.js';
import {nextLanePosition,PLAYER_Z,TRAIN_HEIGHT,runDifficulty,waveLayout,routeRandom,difficultyKey} from './rules.js';
import {BodyAvatar} from './body-avatar.js';
import {sweptBodyHits,PosePredictor,obstacleBoxes,HURDLE_HEIGHT} from './body-pose.js';
import {bodyHitsRamp,SurfaceFollower,elevatedPose} from './terrain.js';
import {RGBELoader} from './vendor/RGBELoader.js';
import {Cinema} from './cinema.js';
import {buildTrain} from './models.js';
import {runningPose} from './character.js';
import {createSky} from './graphics.js';
import {Scenery} from './scenery.js';
import {PowerupState,POWERUPS} from './powerups.js';
import {stridePose,strideRate} from './gait.js';
import {RunAudio} from './audio.js';
import {RunEffects} from './run-effects.js';
const palette={mint:0x7bba9e,forest:0x2e6953,orange:0xf08955,cream:0xe4e6c8,rail:0x648478,gold:0xffd15c};
const JUMP_GRACE_SECONDS = .22;

// Record actual clearance before contact and give a late jump the same window.
// A verdict belongs to one encounter and is emitted only once.
function judgeJump(entity, now, highEnough, contactAt) {
 if(entity.jumpJudged)return;
 if(contactAt!==undefined)entity.jumpContactAt??=contactAt;
 const contact=entity.jumpContactAt;
 if(highEnough && (contact===undefined || now<=contact+JUMP_GRACE_SECONDS))entity.lastClearAt=now;
 if(contact===undefined)return;
 if(entity.lastClearAt>=contact-JUMP_GRACE_SECONDS){
  entity.jumpJudged=true;
  return true;
 }
 if(now>=contact+JUMP_GRACE_SECONDS){
  entity.jumpJudged=true;
  return false;
 }
}

export class Runner {
 constructor(canvas,onUpdate,onEnd,edition){
  this.edition=edition;this.seed=0;this.runPoints=0;this.perfectTrails=0;this.trailChain=0;this.bestTrailChain=0;this.tailwind=0;this.windBlend=0;this.progressTrail=null;this.sections=[];
  this.onUpdate=onUpdate;this.onEnd=onEnd;this.canvas=canvas;this.state='idle';this.signals=0;this.signalChain=0;this.lane=0;this.x=0;this.jumpY=0;this.velocity=0;this.ducking=false;this.duckUntil=0;this.distance=0;this.coins=0;this.elapsed=0;this.entities=[];this.decor=[];this.spawnTimer=1.8;this.wave=0;this.audio=new RunAudio(edition?.key);this.stridePhase=0;this.wasAirborne=false;this.wasDucking=false;this.lastRunLevel=1;
  this.difficulty='normal';this.selectedDifficulty='normal';this.powers=new PowerupState();this.quality='auto';this.frameMs=16.7;this.nextShadow=0;this.event='';this.eventUntil=0;this.surface=new SurfaceFollower();this.cameraLift=0;this.courseEnd=30;
  this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0xc4d6db);this.scene.fog=new THREE.Fog(0xc4d6db,70,190);
  this.camera=new THREE.PerspectiveCamera(57,1,.1,320);this.camera.position.set(0,4.8,12.2);this.camera.lookAt(0,1.4,-20);
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});this.pixelRatio=Math.min(window.devicePixelRatio,1.4);this.renderer.setPixelRatio(this.pixelRatio);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;this.renderer.shadowMap.autoUpdate=false;
  this.hemi=new THREE.HemisphereLight(0xcbdce8,0x68604f,1.25);this.scene.add(this.hemi);const sun=this.sun=new THREE.DirectionalLight(0xffe4b8,2.6);sun.position.set(-16,25,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-15,right:15,top:25,bottom:-30});sun.shadow.bias=-.001;this.scene.add(sun);
  if(!edition&&this.renderer.isWebGLRenderer){const environment=new THREE.Scene(),sky=createSky(environment),pmrem=new THREE.PMREMGenerator(this.renderer);this.environment=pmrem.fromScene(environment,.04,.1,400);this.scene.environment=this.environment.texture;sky.mesh.geometry.dispose();sky.mesh.material.dispose();pmrem.dispose();}
  this.materials=new Map();this.batchMaterials=new Map();this.boxGeometry=new THREE.BoxGeometry(1,1,1);this.buildCoinPool();this.buildWorld();this.buildRunner();this.effects=new RunEffects(this.scene,edition?.key);
  if(!edition&&this.renderer.isWebGLRenderer){this.cinema=new Cinema(this.renderer);new RGBELoader().load('./assets/materials/kloppenheim_06_puresky_1k.hdr',texture=>{texture.mapping=THREE.EquirectangularReflectionMapping;const pmrem=new THREE.PMREMGenerator(this.renderer),next=pmrem.fromEquirectangular(texture);this.environment?.dispose();this.environment=next;this.scene.environment=next.texture;this.scenery.sky.uniforms.hdr.value=texture;this.scenery.sky.uniforms.hasHDR.value=1;pmrem.dispose();},undefined,()=>{});}
  this.controlMode='keyboard';this.bodyAvatar=this.createAvatar();this.bodyPose=null;this.posePredictor=new PosePredictor();this.bodyBounds=[];
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);this.resize();this.previous=performance.now();this.frame=this.frame.bind(this);requestAnimationFrame(this.frame);
 }
 mat(color){if(!this.materials.has(color))this.materials.set(color,new THREE.MeshStandardMaterial({color,roughness:[0x30595e,0x2e5056,0x283535].includes(color)?.28:.6,metalness:[0x8eafb0,0xd9b867,0xdce4dd,0x879b94,0x30595e,0x2e5056].includes(color)?.38:0}));const material=this.materials.get(color);material.userData.batchKey='solid:'+material.roughness+':'+material.metalness;return material;}
 box(w,h,d,color,x=0,y=0,z=0,parent=this.scene){const m=new THREE.Mesh(this.boxGeometry,this.mat(color));m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
 sphere(r,color,x,y,z,parent,sx=1,sy=1,sz=1){const m=new THREE.Mesh(new THREE.SphereGeometry(r,12,10),this.mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;parent.add(m);return m;}
 batchDecor(){for(const {mesh} of this.decor)this.batchGroup(mesh);}
 batchGroup(group){
  const sets=new Map();
  for(const mesh of group.children){
   if(!mesh.isMesh||mesh.isInstancedMesh)continue;
   const m=mesh.material,signature=m.userData.batchKey;
   const materialKey=signature?[signature,m.emissive.getHex(),m.emissiveIntensity,m.side].join(':'):m.uuid;
   const key=[mesh.geometry.uuid,materialKey,mesh.castShadow,mesh.receiveShadow,!!mesh.userData.detail].join(':');
   if(!sets.has(key))sets.set(key,{meshes:[],materialKey,colors:!!signature});sets.get(key).meshes.push(mesh);
  }
  for(const {meshes,materialKey,colors} of sets.values()){
   if(meshes.length<2)continue;
   const first=meshes[0];let material=first.material;
   if(colors){
    if(!this.batchMaterials.has(materialKey)){
     const shared=material.clone();shared.color.setHex(0xffffff);shared.onBeforeCompile=material.onBeforeCompile;shared.customProgramCacheKey=material.customProgramCacheKey;shared.userData={...material.userData};this.batchMaterials.set(materialKey,shared);
    }material=this.batchMaterials.get(materialKey);
   }
   const batch=new THREE.InstancedMesh(first.geometry,material,meshes.length);
   batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;batch.userData.detail=first.userData.detail;
   meshes.forEach((mesh,i)=>{mesh.updateMatrix();batch.setMatrixAt(i,mesh.matrix);if(colors)batch.setColorAt(i,mesh.material.color);group.remove(mesh);});
   batch.instanceMatrix.needsUpdate=true;group.add(batch);
  }
 }
 createAvatar(){return this.edition?new StudioAvatar(this.scene,this.edition):new BodyAvatar(this.scene);}
 buildWorld(){
  this.scenery=this.edition?new StudioWorld(this,this.edition):new Scenery(this);
  this.addObstacle('barrier',-1,-32);this.addObstacle('sign',1,-54);for(let i=0;i<5;i++)this.addCoin(0,-9-i*3);
 }
 buildCoinPool(){
  this.coinMatrix=new THREE.Matrix4();this.coinPosition=new THREE.Vector3();this.coinRotation=new THREE.Quaternion();this.coinScale=new THREE.Vector3(1,1,1);this.coinAxis=new THREE.Vector3(0,1,0);
  const paper=this.edition?.key==='paper';
  let disc,ring;
  if(paper){
   const outline=[[.10,.34,0],[-.16,.18,0],[-.22,-.01,0],[-.12,-.19,0],[-.05,-.25,0],[.14,-.16,0],[.20,.05,0]];
   const faces=[];
   for(const side of [-1,1])for(let i=0;i<outline.length;i++){
    const next=(i+1)%outline.length;
    faces.push(...outline[side>0?i:next],...outline[side>0?next:i],0,0,side*.07);
   }
   disc=new THREE.BufferGeometry();disc.setAttribute('position',new THREE.Float32BufferAttribute(faces,3));disc.computeVertexNormals();
   ring=new THREE.CylinderGeometry(.009,.014,.53,4);ring.rotateZ(-.24);ring.translate(-.017,-.061,.046);
  }else{
   disc=new THREE.CylinderGeometry(.24,.24,.08,16);disc.rotateX(Math.PI/2);
   ring=new THREE.TorusGeometry(.17,.02,4,12);ring.translate(0,0,.05);
  }
  this.coinMeshes=[disc,ring].map((geometry,i)=>{const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({color:i?0xffed9c:paper?0xffc34c:palette.gold,roughness:paper?.71:.3,metalness:paper?.10:.65,emissive:paper?0xec9b22:0x8c5800,emissiveIntensity:paper?.34:.12}),256);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0;this.scene.add(mesh);return mesh;});
 }
 drawCoins(now){let count=0;this.coinRotation.setFromAxisAngle(this.coinAxis,now*.002);
  for(const e of this.entities){if(e.kind!=='coin'||count>=256||e.mesh.position.z< -160||e.mesh.position.z>18)continue;
   if(this.edition?.key==='paper')this.coinRotation.setFromAxisAngle(this.coinAxis,.78*Math.sin(now*.0025+(e.mesh.position.z-this.distance)*.11));
   this.coinMatrix.compose(e.mesh.position,this.coinRotation,this.coinScale);for(const mesh of this.coinMeshes)mesh.setMatrixAt(count,this.coinMatrix);count++;
  }
  for(const mesh of this.coinMeshes){mesh.count=count;mesh.instanceMatrix.needsUpdate=true;}
 }
 addPowerup(kind,lane,z){
  const g=new THREE.Group();g.position.set(lane*2.55,1.3,z);
  // The same artwork appears in the inventory, the pickup and the settings key.
  // Give the charm a folded, beveled disc so it remains distinct from coins at distance.
  this.charms??=new Map();
  if(!this.charms.has(kind)){
   const tones={shield:0x477e72,magnet:0xb15d51,focus:0x84719f};
   const faceColor=new THREE.MeshStandardMaterial({color:0xffecc0,roughness:.86,metalness:.02});
   const rimColor=this.mat(tones[kind]);
   const template=new THREE.Group(),rim=new THREE.Mesh(new THREE.CylinderGeometry(.57,.57,.12,10),rimColor);
   rim.rotation.x=Math.PI/2;template.add(rim);
   const face=new THREE.Mesh(new THREE.CircleGeometry(.49,10),faceColor);face.position.z=.068;template.add(face);
   if(this.renderer.isWebGLRenderer){
    const map=new THREE.TextureLoader().load('./assets/charm-'+kind+'.svg');map.colorSpace=THREE.SRGBColorSpace;
    const ink=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
    const emblem=new THREE.Mesh(new THREE.PlaneGeometry(.85,.85),ink);emblem.position.z=.076;template.add(emblem);
   }
   template.traverse(o=>{if(o.geometry)o.geometry.userData.shared=true;});
   this.charms.set(kind,template);
  }
  g.add(this.charms.get(kind).clone());
  this.scene.add(g);const e={kind:'powerup',power:kind,lane,mesh:g,depth:.6,height:0,travelFactor:1};this.entities.push(e);return e;
 }
 announce(text,icon,number=''){this.event=text;this.eventIcon=icon;this.eventNumber=number;this.eventUntil=this.elapsed+1.35;}
 setQuality(value){this.quality=['auto','fast','detail'].includes(value)?value:'auto';this.updateQuality();}
 updateQuality(){
  const autoCamera=this.quality==='auto'&&this.controlMode==='camera';
  if(autoCamera){
   const slow=this.frameMs>22||this.poseCostMs>32;
   const recovered=this.frameMs<18&&this.poseCostMs<22;
   this.slowChecks=slow?(this.slowChecks||0)+1:0;
   this.fastChecks=recovered?(this.fastChecks||0)+1:0;
   if(this.slowChecks>=2)this.cameraEconomy=true;
   if(this.fastChecks>=6)this.cameraEconomy=false;
  }else{this.slowChecks=0;this.fastChecks=0;}
  const economical=this.quality==='fast'||(autoCamera&&this.cameraEconomy);
  const cap=economical?.85:this.quality==='detail'?1.7:autoCamera?1.1:1.4;
  const ratio=Math.min(window.devicePixelRatio,cap);
  if(this.pixelRatio!==ratio){this.pixelRatio=ratio;this.renderer.setPixelRatio(ratio);this.resize();}
  this.renderer.shadowMap.enabled=!economical;
  this.scenery?.setQuality(economical?'fast':this.quality);
 }

 buildRunner(){
  this.player=new THREE.Group();this.player.position.set(0,0,PLAYER_Z);this.scene.add(this.player);this.body=new THREE.Group();this.player.add(this.body);this.legs=[];this.arms=[];
  this.keyboardAvatar=this.createAvatar();this.keyboardAvatar.group.visible=true;
  const shadow=this.edition?.key==='paper'?this.scenery.groundShadow():new THREE.Mesh(new THREE.CircleGeometry(.49,24),new THREE.MeshBasicMaterial({color:0x274d39,transparent:true,opacity:.22,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.06,PLAYER_Z);shadow.scale.y=.75;this.scene.add(shadow);this.shadow=shadow;
 }
 addObstacle(kind,lane,z,options={}){
  const g=new THREE.Group();g.position.set(lane*2.55,options.height||0,z);let depth=.7;const wheels=[];
  if(this.edition){depth=this.scenery.obstacle(g,kind,options);}
  else if(kind==='train'){
   const train=buildTrain(this,g,options);depth=train.depth;wheels.push(...train.wheels);
  }else if(kind==='bramble'){depth=1.08;this.box(1.7,2.8,depth,0x3b6757,0,1.4,0,g);
  }else if(kind==='case'){
   depth=1.05;
   for(const side of [-1,1]){
    const x=side*.435;
    this.box(.79,.46,.96,0x41535f,x,.27,0,g);
    this.box(.85,.09,1.05,0xe5ae55,x,.515,0,g);
    this.box(.27,.07,.045,0x151f29,x,.32,.5,g);
    for(const end of [-1,1])this.box(.065,.4,.035,0xe9c978,x+end*.29,.27,.49,g);
   }
  }else if(kind==='barrier'){
   this.box(1.98,.83,.55,0xf09154,0,.58,0,g);for(const s of [-1,1])this.box(.16,.99,.16,0x305641,s*.85,.5,0,g);for(let i=-2;i<=2;i++){const stripe=this.box(.19,.65,.02,0xffe4b0,i*.38,.59,.29,g);stripe.rotation.z=-.4;}this.box(2.12,.13,.67,0xfbe2b5,0,1.04,0,g);
  }else{for(const s of [-1,1])this.box(.08,2.9,.12,0x8da399,s*1.22,1.45,0,g);this.box(2.42,1.05,.42,0x477b5a,0,2.23,0,g);this.box(2.44,.1,.44,0xcfe397,0,1.71,0,g);for(const s of [-1,1]){const a=this.box(.1,.36,.02,0xe3eeb5,s*.12,2.18,.22,g);a.rotation.z=s*-.65;}this.box(.09,.41,.02,0xe3eeb5,0,2.42,.22,g);}
  if(!this.edition&&kind==='barrier')g.scale.y=.55;
  this.batchGroup(g);
  const entity={mesh:g,lane,kind,depth,ramp:options.ramp||0,travelFactor:options.travelFactor??(kind==='train'?1.28:1),height:options.height||0,wheels,parentTrain:options.parentTrain,localZ:options.localZ||0};
  this.scene.add(g);this.entities.push(entity);return entity;
 }
 buildRamp(group,front,length){
  const w=1.09,h=TRAIN_HEIGHT,tip=front+length,geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-w,0,tip,w,0,tip,-w,0,front,w,0,front,-w,h,front,w,h,front],3));
  geometry.setIndex([0,1,5,0,5,4,0,4,2,1,3,5,2,4,5,2,5,3,0,3,1,0,2,3]);geometry.computeVertexNormals();
  const ramp=new THREE.Mesh(geometry,this.mat(0x667979));ramp.castShadow=true;ramp.receiveShadow=true;group.add(ramp);
  for(const side of [-1,1]){const edge=this.box(.11,.08,Math.hypot(length,h),0xf8d574,side*1.04,h/2+.04,front+length/2,group);edge.rotation.x=Math.atan2(h,length);}
  for(let i=1;i<8;i++)this.box(1.96,.04,.10,0xc2d0b8,0,h*i/8+.03,tip-length*i/8,group);
 }
 addCoin(lane,z,options={}){const g=new THREE.Object3D();g.position.set(lane*2.55,1.15+(options.height||0),z);const entity={mesh:g,lane,kind:'coin',depth:.2,travelFactor:1,height:options.height||0,parentTrain:options.parentTrain,localZ:options.localZ||0};this.entities.push(entity);return entity;}
 addSignal(lane,z,action){
  const group=new THREE.Group();
  const paper=this.edition?.key==='paper',colors=paper?{jump:0xe9ad54,duck:0x7ac8b6,thread:0xc5d47c}:{jump:0xffad48,duck:0x77eadd,thread:0xc6fb68};
  const color=colors[action];
  const height=action==='duck'?1.05:action==='jump'?1.72:1.36;
  group.position.set(lane*2.55,height,z);
  const material=paper?new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.17,roughness:.84}):new THREE.MeshBasicMaterial({color});
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.61,.047,6,paper?10:32),material);
  group.add(rim);
  // The arrow is visible from the chase camera and redundant with color.
  const glyph=new THREE.Shape();
  glyph.moveTo(0,.28);glyph.lineTo(.24,.02);glyph.lineTo(.12,-.03);
  glyph.lineTo(.06,.04);glyph.lineTo(.06,-.22);glyph.lineTo(-.06,-.22);
  glyph.lineTo(-.06,.04);glyph.lineTo(-.12,-.03);glyph.lineTo(-.24,.02);glyph.closePath();
  const arrowGeometry=action==='thread'
   ?new THREE.RingGeometry(.12,.20,4)
   :new THREE.ShapeGeometry(glyph);
  const arrow=new THREE.Mesh(arrowGeometry,material);
  material.side=THREE.DoubleSide;
  if(action==='duck')arrow.rotation.z=Math.PI;
  if(action==='thread')arrow.scale.setScalar(.65);
  group.add(arrow);
  this.scene.add(group);
  this.entities.push({kind:'signal',action,lane,height,mesh:group,depth:.25,travelFactor:1,ownedMaterial:material});
 }
 get score(){return Math.floor(this.distance)+this.runPoints;}
 spawnWave(){
  const start=this.courseEnd;
  // Course geometry depends only on seed, difficulty and distance. Slow motion
  // and frame timing cannot change the layout when the player retries a trail.
  const planningTime=start/((runDifficulty(0,this.difficulty).speed+runDifficulty(60,this.difficulty).speed)*.5);
  const layout=waveLayout(++this.wave,this.courseRandom,planningTime,this.difficulty,this.exitLane,this.previousPhrase);
  this.previousPhrase=layout.phrase;this.exitLane=layout.exitLane;
  const at=offset=>PLAYER_Z-(start+offset-this.distance);
  for(const o of layout.obstacles)this.addObstacle(o.kind,o.lane,at(o.offset));
  for(const signal of layout.signals)this.addSignal(signal.lane,at(signal.offset),signal.action);
  const trails=layout.route.map((_,row)=>({collected:0,missed:false,id:(this.wave-1)*4+row}));
  for(const coin of layout.coins){
   const e=this.addCoin(coin.lane,at(coin.offset),{height:coin.height});
   e.trail=trails[coin.trail];
  }
  if(this.wave%2===0)this.addPowerup(['shield','magnet','focus'][(this.wave/2-1)%3],layout.entryLane,at(-layout.gap*.48));
  if(this.wave%3===1){
   const section={start:Math.max(0,start-layout.gap*.5),place:layout.place};
   this.sections.push(section);this.scenery.planPlace?.(section.start,section.place);
  }
  this.courseEnd+=layout.length;
 }
 collectLeaf(e){
  const multiplier=this.powers.collect(),wind=this.tailwind>0?2:1;
  this.coins++;this.runPoints+=10*multiplier*wind;
  this.audio.effect('coin',{index:this.powers.streak,pan:this.x/4});
  this.effects.burst(e.mesh.position,0xffdc72,8,.8);
  if(!e.trail||e.trail.missed)return;
  e.trail.collected++;
  if(!this.progressTrail||this.progressTrail.id<=e.trail.id)this.progressTrail=e.trail;
  if(e.trail.collected!==5)return;
  this.perfectTrails++;this.trailChain++;this.bestTrailChain=Math.max(this.bestTrailChain,this.trailChain);
  const bonus=50*this.trailChain;this.runPoints+=bonus;
  if(this.trailChain%3===0){
   this.tailwind=6;this.announce('Tailwind · double pickup points','wind','×2');this.audio.effect('tailwind');
  }else{
   this.announce('Perfect trail  +'+bonus,'perfect','+'+bonus);this.audio.effect('streak');
  }
 }
 setDifficulty(value){this.selectedDifficulty=difficultyKey(value);if(this.state==='idle'||this.state==='over')this.difficulty=this.selectedDifficulty;return this.selectedDifficulty;}
 setControlMode(mode){this.previousBounds=null;this.controlMode=mode;this.updateQuality();this.player.visible=mode!=='camera';this.keyboardAvatar.group.visible=mode!=='camera';this.bodyAvatar.group.visible=mode==='camera'&&!!this.bodyPose;}
 setBodyPose(pose){this.posePredictor.push(pose);this.bodyPose=pose;this.poseDirty=true;if(this.controlMode==='camera'){this.x=pose.x;this.jumpY=pose.lift;}}
 refreshBody(dt=0){if(!this.bodyPose)return;const raw=elevatedPose(this.bodyPose,this.surface.y>0?this.surface.y+.04:0);this.bodyBounds=this.bodyAvatar.update(stridePose(raw,this.stridePhase),raw,dt);this.bodyAvatar.group.visible=true;}
 setHitboxes(visible){this.bodyAvatar.hitboxes.visible=visible;}
 setCityBackdrop(city){this.scenery.setCity(city);this.renderer.shadowMap.needsUpdate=true;return this.scenery.profile;}
 removeEntity(e){this.powers.forget(e);e.ownedMaterial?.dispose();this.scene.remove(e.mesh);e.mesh.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&o.geometry!==this.boxGeometry&&!o.geometry.userData.shared)o.geometry.dispose();});}
 start(seed=Math.floor(Math.random()*4294967296),difficulty=this.selectedDifficulty){this.bodyAvatar.resetMotion?.();this.keyboardAvatar.resetMotion?.();this.audio.reset();this.effects.reset();this.stridePhase=0;this.wasAirborne=false;this.wasDucking=false;this.lastRunLevel=1;this.difficulty=difficultyKey(difficulty);this.powers.reset();this.event='';this.eventUntil=0;for(const e of this.entities)this.removeEntity(e);this.entities=[];this.distance=0;this.coins=0;this.elapsed=0;this.lane=0;this.x=0;this.jumpY=0;this.velocity=0;this.ducking=false;this.duckUntil=0;this.wave=0;this.surface.reset();this.previousBounds=null;this.lastRenderedX=null;this.cameraLift=0;this.signals=0;this.signalChain=0;
  this.seed=seed>>>0;this.courseRandom=routeRandom(this.seed);this.exitLane=0;this.previousPhrase=-1;this.sections=[];
  this.runPoints=0;this.perfectTrails=0;this.trailChain=0;this.bestTrailChain=0;this.tailwind=0;this.windBlend=0;this.progressTrail=null;
  this.scenery.resetTrail?.(this.seed);
  this.courseEnd=runDifficulty(0,this.difficulty).speed*3.4;
  for(const distance of [8,12,16])this.addCoin(0,PLAYER_Z-distance);
  this.addSignal(0,PLAYER_Z-22,'thread');
  while(this.courseEnd<150)this.spawnWave();this.state='running';this.onUpdate(this);}
 move(lane){if(this.state!=='running')return;this.lane=Math.max(-1,Math.min(1,lane));}
 jump(){if(this.state!=='running'||this.jumpY>.05||this.ducking)return false;this.velocity=8.8;this.duckUntil=0;return true;}
 duck(held=false){if(this.state!=='running')return;this.ducking=held;if(!held)this.duckUntil=this.elapsed+1;}

 resize(){const {clientWidth:w,clientHeight:h}=this.canvas.parentElement;if(!w||!h)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;
  // Keep both outside lanes and outstretched hands inside a portrait viewport.
  const halfWidth=3.85;
  this.camera.position.z=PLAYER_Z+Math.max(7.2,halfWidth/(Math.tan(this.camera.fov*Math.PI/360)*this.camera.aspect));
  this.camera.updateProjectionMatrix();this.scenery?.fitBackdrop?.();}
 frame(now){requestAnimationFrame(this.frame);const frameDuration=now-this.previous;const dt=Math.min(frameDuration/1000,.05);this.previous=now;
  if(this.covered&&this.state==='idle')return;
  const running=this.state==='running',idle=this.state==='idle',difficulty=runDifficulty(this.elapsed,this.difficulty);if(running){
   this.tailwind=Math.max(0,this.tailwind-dt);this.windBlend+=((this.tailwind>0?1:0)-this.windBlend)*(1-Math.exp(-dt*3));
  }
  const speed=running?difficulty.speed*this.powers.speedFactor*(1+.12*this.windBlend):idle?1.5:0;
  this.audio.setRunning(running,difficulty.level);
  this.frameStartX=this.lastRenderedX??this.x;
  const previousPhase=this.stridePhase;if(running)this.stridePhase+=strideRate(speed)*dt;
  if(running){this.powers.tick(dt);this.elapsed+=dt;this.distance+=speed*dt;while(this.courseEnd-this.distance<150)this.spawnWave();}
  while(running&&this.sections.length&&this.distance>=this.sections[0].start){
   const section=this.sections.shift();this.scenery.setTrailPlace?.(section.place);
  }
  if(running||idle)this.scenery.update(dt,speed,this.elapsed,this.windBlend);
  const duck=(this.ducking||this.elapsed<this.duckUntil)&&this.jumpY<.1;
  const cameraBody=this.controlMode==='camera';
  if(cameraBody&&running&&this.bodyPose){this.bodyPose=this.posePredictor.sample(now+Math.min(12,this.frameMs*.5));this.x=this.bodyPose.x;this.jumpY=this.bodyPose.lift;}
  if(running&&!cameraBody){this.x=nextLanePosition(this.x,this.lane,dt);if(this.jumpY>0||this.velocity>0){this.velocity-=22*dt;this.jumpY=Math.max(0,this.jumpY+this.velocity*dt);if(this.jumpY===0)this.velocity=0;}}
  // Move every vehicle first, then its attached ramp coins / roof obstacles.
  // A travel factor different from 1 moves a train relative to the sleepers.
  for(const e of this.entities){
   e.previousZ=e.mesh.position.z;
   if((running||idle)&&!e.parentTrain){e.mesh.position.z+=speed*dt*e.travelFactor;
    for(const wheel of e.wheels||[]){wheel.rotation.x+=(e.travelFactor-1)*speed*dt/.28;if(wheel.spokeBatch){wheel.updateMatrix();wheel.spokeMatrix.multiplyMatrices(wheel.matrix,wheel.spokeLocal);wheel.spokeBatch.setMatrixAt(wheel.spokeIndex,wheel.spokeMatrix);wheel.spokeBatch.instanceMatrix.needsUpdate=true;}}
    if(idle&&e.mesh.position.z-e.depth/2>24)e.mesh.position.z-=170;
   }
  }
  for(const e of this.entities)if(e.parentTrain)e.mesh.position.z=e.parentTrain.mesh.position.z+e.localZ;
  const contact=running&&this.surface.update(this.entities.filter(e=>e.kind==='train'),this.x,this.jumpY,dt,speed);
  if(cameraBody&&(running||this.poseDirty)){this.refreshBody(running?dt:0);this.poseDirty=false;}
  const elevation=this.surface.y>0?this.surface.y+.04:0;
  this.player.position.set(this.x,elevation+this.jumpY,PLAYER_Z);this.shadow.position.set(this.x,elevation+.06,PLAYER_Z);this.shadow.material.opacity=Math.max(.03,.22-this.jumpY*.065);
  if(this.edition?.key==='paper'){
   if(running){
    const slope=contact?.type==='ramp'&&contact.train.ramp?Math.atan2(TRAIN_HEIGHT,contact.train.ramp):0;
    this.shadow.rotation.x=-Math.PI/2+slope;
    this.shadow.position.y=(contact?.height??(this.surface.transfer?this.surface.y:0))+.024;
   }
   const height=Math.max(0,elevation+this.jumpY-this.shadow.position.y);
   this.shadow.material.opacity=.42/(1+height*1.45);const scale=1+height*.22;this.shadow.scale.set(scale,scale,1);
  }
  this.cameraLift+=(elevation-this.cameraLift)*Math.min(1,dt*8);
  this.camera.position.y=4.8+this.cameraLift;this.camera.lookAt(0,1.4+this.cameraLift,-20);
  if(!cameraBody){
   const pose=runningPose(this.x,elevation+this.jumpY,PLAYER_Z,this.stridePhase,duck,this.jumpY);
   this.keyboardAvatar.update(pose,pose,running?dt:0);
  }
  if(this.edition?.key==='paper')this.scenery.placeFootShadows(cameraBody?this.bodyAvatar:this.keyboardAvatar,this.shadow.position.y-.024);
  this.body.scale.y=duck?.5:1;this.body.rotation.x=duck?-.25:0;
  if(running){
   const airborne=this.jumpY>.10,isDucking=cameraBody?!!this.bodyPose&&this.bodyPose.joints.head.y<1.65:duck;
   const pan=this.x/4,foot={x:this.x,y:elevation+.12,z:PLAYER_Z};
   if(airborne&&!this.wasAirborne)this.audio.effect('jump',{pan});
   if(!airborne&&this.wasAirborne){this.audio.effect('land',{pan,roof:elevation>1});this.effects.burst(foot,0xd8d4bd,16,.65);}
   if(isDucking&&!this.wasDucking)this.audio.effect('duck',{pan});
   if(!airborne&&!isDucking&&Math.floor(this.stridePhase/Math.PI+.96)!==Math.floor(previousPhase/Math.PI+.96)){
    const side=Math.sin(this.stridePhase)>0?1:-1;this.audio.effect('step',{pan:pan+side*.1,roof:elevation>1});
    this.effects.burst({...foot,x:this.x+side*.18},0xbfb9a4,3,.25);
   }
   if(this.surface.transfer&&!this.wasTransferring)this.audio.effect('roof',{pan});
   this.wasTransferring=!!this.surface.transfer;this.wasAirborne=airborne;this.wasDucking=isDucking;
   if(difficulty.level>this.lastRunLevel){this.lastRunLevel=difficulty.level;this.announce('Level '+difficulty.level+' · Pick up the pace','level',difficulty.level);this.audio.effect('level');}
  }
  const bounds=cameraBody?this.bodyBounds:[{min:{x:this.x-.23,y:elevation+this.jumpY+.05,z:PLAYER_Z-.22},max:{x:this.x+.23,y:elevation+this.jumpY+(duck?1.16:2.3),z:PLAYER_Z+.22}}];
  let lowestY=Infinity;
  for(const part of bounds)lowestY=Math.min(lowestY,part.min.y);
  const jumping=this.jumpY>0 && bounds.length>0;
  for(let i=this.entities.length-1;i>=0;i--){const e=this.entities[i];if(e.kind==='coin'&&(running||idle))e.mesh.rotation.y=now*.002;
   const z=e.mesh.position.z;
   if(running){
    if(e.kind==='signal'){
     const crossing=e.previousZ<=PLAYER_Z && z>=PLAYER_Z;
     let matched,contactAt;
     if(crossing){
      const fraction=(PLAYER_Z-e.previousZ)/Math.max(.00001,z-e.previousZ);
      const atX=this.frameStartX+(this.x-this.frameStartX)*fraction;
      const aligned=Math.abs(atX-e.lane*2.55)<.94&&elevation<.45;
      if(!aligned)matched=false;
      else if(e.action==='jump')contactAt=this.elapsed-dt*(1-fraction);
      else matched=e.action==='thread'||(cameraBody?this.bodyPose?.joints.head.y<1.46:duck);
     }
     if(e.action==='jump' && matched===undefined){
      matched=judgeJump(e,this.elapsed,this.jumpY>.24&&elevation<.45,contactAt);
     }
     if(matched!==undefined){
      if(matched){
       this.signals++;this.signalChain++;
       const bonus=this.signalChain%3===0?9:3;this.coins+=bonus;this.runPoints+=10*bonus*(this.tailwind>0?2:1);
       this.announce((bonus===9?'Signal hat trick':e.action==='duck'?'Low signal':e.action==='jump'?'Air signal':'Signal clear')+'  +'+bonus,e.action,'+'+bonus);
       this.audio.effect('signal',{index:this.signalChain});
       this.effects.burst(e.mesh.position,0xc6fb68,18,1);
      }else this.signalChain=0;
      this.removeEntity(e);this.entities.splice(i,1);
     }
     continue;
    }
    const supported=e.kind==='train'&&(this.surface.support===e||this.surface.transfer?.from===e||this.surface.transfer?.to===e||this.surface.departing===e&&this.surface.clearance>0&&this.surface.y+this.jumpY>=TRAIN_HEIGHT-.65);
    // Broad phase uses both ends of the step and includes the whole ramp.
    const near=Math.min(z,e.previousZ)-e.depth/2<PLAYER_Z+3&&Math.max(z,e.previousZ)+e.depth/2+(e.ramp||0)>PLAYER_Z-3;
    if(e.kind==='train'&&!e.sounded&&z+e.depth/2>PLAYER_Z-6&&Math.abs(this.x-e.lane*2.55)>.9){e.sounded=true;this.audio.effect('train',{pan:(e.lane*2.55-this.x)/5});}
    const kind=e.kind==='powerup'?'coin':e.kind,shape={length:e.depth,height:e.kind==='powerup'?e.mesh.position.y-1.15:e.height};
    const touched=near&&!supported&&(sweptBodyHits(bounds,this.previousBounds,obstacleBoxes(kind,e.lane,z,z,shape),obstacleBoxes(kind,e.lane,e.previousZ,e.previousZ,shape))||(e.kind==='train'&&bodyHitsRamp(bounds,e,this.previousBounds)));
    const magnet=e.kind==='coin'&&this.powers.remaining.magnet>0&&Math.abs(z-PLAYER_Z)<6&&Math.abs(e.mesh.position.y-(elevation+this.jumpY+1.2))<2;
    if(e.kind==='powerup'&&touched){this.powers.activate(e.power);this.announce(POWERUPS[e.power].name+' activated',e.power);this.audio.effect('powerup');this.effects.burst(e.mesh.position,POWERUPS[e.power].color,28,1.2);this.removeEntity(e);this.entities.splice(i,1);continue;}
    if(e.kind==='coin'&&(touched||magnet)){this.collectLeaf(e);this.removeEntity(e);this.entities.splice(i,1);continue;}
    // Once beyond both the player and the magnet, this trail is definitively missed.
    if(e.kind==='coin'&&e.trail&&!e.trail.missed&&z>PLAYER_Z+6){
     e.trail.missed=true;this.trailChain=0;
    }
    let hit=touched;
    const hurdleHeight=HURDLE_HEIGHT[e.kind];
    if(hurdleHeight!==undefined){
     const highEnough=jumping&&Math.abs(this.surface.y-e.height)<.12&&lowestY>e.height+hurdleHeight;
     hit=judgeJump(e,this.elapsed,highEnough,touched?this.elapsed:undefined)===false;
    }
    if(e.kind!=='coin'&&e.kind!=='powerup'&&hit){if(this.powers.absorb(e)){if(this.event!=='Shield saved you'){this.announce('Shield saved you','shield');this.audio.effect('shield');this.effects.burst({x:this.x,y:elevation+1,z:PLAYER_Z},0x80f3de,32,1.8);}continue;}this.state='over';this.audio.setRunning(false);this.audio.effect('crash');this.effects.burst({x:this.x,y:elevation+1,z:PLAYER_Z},0xf08955,24,1.3);this.onEnd(e.kind);break;}
    if(z-e.depth/2>15&&(e.jumpContactAt===undefined||e.jumpJudged)){this.removeEntity(e);this.entities.splice(i,1);}
   }
  }
  this.lastRenderedX=this.x;
  if(running){this.previousBounds=bounds;this.onUpdate(this);}else this.previousBounds=null;this.drawCoins(this.elapsed*1000);
  this.effects.update(running||this.state==='over'?dt:0,this.x,elevation,PLAYER_Z,this.powers,this.elapsed);
  if(frameDuration>0&&frameDuration<250)this.frameMs+=(frameDuration-this.frameMs)*.025;if(now-(this.qualityCheck||0)>1500){this.qualityCheck=now;this.updateQuality();}
  if(now>this.nextShadow){this.renderer.shadowMap.needsUpdate=true;this.nextShadow=now+(this.controlMode==='camera'?66:33);}
  for(const e of this.entities)if(e.kind==='powerup'){e.mesh.rotation.y=.18*Math.sin(this.elapsed*2);e.mesh.rotation.z=.09*Math.sin(this.elapsed*2.4);e.mesh.position.y=1.3+Math.sin(this.elapsed*3)*.12;}
  if(this.quality==='detail'&&this.cinema)this.cinema.render(this.scene,this.camera);else this.renderer.render(this.scene,this.camera);
 }
}
