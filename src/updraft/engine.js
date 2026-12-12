import * as THREE from './vendor/three.module.js';
import {nextLanePosition,PLAYER_Z,runDifficulty,waveLayout,routeRandom,difficultyKey,DAILY_LENGTH} from './rules.js';
import {sweptBodyHits,PosePredictor,obstacleBoxes,HURDLE_HEIGHT,isCrouching} from './body-pose.js';
import {runningPose} from './character.js';
import {PowerupState,POWERUPS} from './powerups.js';
import {Exercise,exerciseSettings,WORKOUT_SECONDS} from './exercise.js';
import {cameraStride,strideRate} from './gait.js';
import {RunAudio} from './audio.js';
import {RunEffects} from './effects.js';
import {beginSpill,spillPose,spillCamera,spillDuration} from './spill.js';
import {LostMail} from './lost-mail.js';
import {framing,defaultDistance,cameraDistance} from './perspective.js';
import {SkyWorld} from './world.js';
import {CourierAvatar} from './courier.js';
import {Letters,MAIL_COLOR,makeSignal,SIGNAL_COLORS,makeCharm,CHARM_COLORS} from './pickups.js';
import {setGlowScale} from './look.js';
const JUMP_GRACE_SECONDS = .22;

const smooth=t=>t*t*(3-2*t);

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
 constructor(canvas,onUpdate,onEnd){
  this.seed=0;this.runPoints=0;this.perfectTrails=0;this.trailChain=0;this.bestTrailChain=0;this.tailwind=0;this.windBlend=0;this.progressTrail=null;
  this.onUpdate=onUpdate;this.onEnd=onEnd;this.canvas=canvas;this.state='idle';this.signals=0;this.signalChain=0;this.lane=0;this.x=0;this.jumpY=0;this.velocity=0;this.ducking=false;this.duckUntil=0;this.distance=0;this.coins=0;this.elapsed=0;this.entities=[];this.wave=0;this.audio=new RunAudio();this.stridePhase=0;this.wasAirborne=false;this.wasDucking=false;this.lastRunLevel=1;
  this.difficulty='normal';this.selectedDifficulty='normal';this.powers=new PowerupState();this.quality='auto';this.frameMs=16.7;this.nextShadow=0;this.event='';this.eventUntil=0;this.courseEnd=30;
  this.lens=defaultDistance;this.view='title';this.viewBlend=0;this.shake=0;this.time=0;this.cameraX=0;this.roll=0;this.runId=0;this.focusBlend=0;this.bufferSize=new THREE.Vector2();
  this.scene=new THREE.Scene();
  this.camera=new THREE.PerspectiveCamera(56,1,.1,600);
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.pixelRatio=Math.min(window.devicePixelRatio,1.5);this.renderer.setPixelRatio(this.pixelRatio);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.shadowMap.autoUpdate=false;
  this.hemi=new THREE.HemisphereLight(0xffffff,0x444444,1);this.scene.add(this.hemi);
  const sun=this.sun=new THREE.DirectionalLight(0xffffff,2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);this.scene.add(sun);
  this.scenery=new SkyWorld(this);
  this.letters=new Letters(this.scene);
  this.lostMail=new LostMail(this.scene,this.letters);
  this.effects=new RunEffects(this.scene);
  this.buildRunner();this.finishDistance=Infinity;
  this.session={kcal:0};this.exercise=new Exercise(this.session);this.profile=exerciseSettings();this.turn=0;
  this.workout=false;this.workoutLeft=0;this.recoverUntil=0;this.hits=0;
  this.controlMode='keyboard';this.bodyAvatar=new CourierAvatar(this.scene);this.bodyPose=null;this.posePredictor=new PosePredictor();this.bodyBounds=[];
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);this.resize();this.previous=performance.now();this.frame=this.frame.bind(this);requestAnimationFrame(this.frame);
 }
 addPowerup(kind,lane,z){
  const g=new THREE.Group();g.position.set(lane*2.55,1.3,z);
  g.add(makeCharm(kind));
  this.scene.add(g);const e={kind:'powerup',power:kind,lane,mesh:g,depth:.6,height:0,travelFactor:1};this.entities.push(e);return e;
 }
 announce(text,icon,number=''){this.event=text;this.eventIcon=icon;this.eventNumber=number;this.eventUntil=this.elapsed+1.35;this.eventSerial=(this.eventSerial||0)+1;}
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
  const cap=economical?.85:this.quality==='detail'?2:autoCamera?1.1:1.5;
  const ratio=Math.min(window.devicePixelRatio,cap);
  if(this.pixelRatio!==ratio){this.pixelRatio=ratio;this.renderer.setPixelRatio(ratio);this.resize();}
  this.renderer.shadowMap.enabled=!economical;
  this.scenery?.setQuality(economical?'fast':this.quality);
 }
 buildRunner(){
  this.keyboardAvatar=new CourierAvatar(this.scene);this.keyboardAvatar.group.visible=true;
  const shadow=this.scenery.groundShadow();shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.07,PLAYER_Z);this.scene.add(shadow);this.shadow=shadow;
 }
 addObstacle(kind,lane,z){
  const g=new THREE.Group();g.position.set(lane*2.55,0,z);
  const depth=this.scenery.obstacle(g,kind);
  const entity={mesh:g,lane,kind,depth,travelFactor:1,height:0};
  this.scene.add(g);this.entities.push(entity);return entity;
 }
 addCoin(lane,z,options={}){const g=new THREE.Object3D();g.position.set(lane*2.55,1.15+(options.height||0),z);const entity={mesh:g,lane,kind:'coin',depth:.2,travelFactor:1,height:options.height||0};this.entities.push(entity);return entity;}
 addSignal(lane,z,action){
  const height=action==='duck'?.88:action==='jump'?2.02:1.36;
  const group=makeSignal(action);group.position.set(lane*2.55,height,z);
  this.scene.add(group);
  this.entities.push({kind:'signal',action,lane,height,mesh:group,depth:.25,travelFactor:1});
 }
 get score(){return Math.floor(this.distance)+this.runPoints;}
 spawnWave(){
  const start=this.courseEnd;
  // Leave a clear approach to the chequered arch, including late jump grace.
  const lastRow=this.finishDistance-28;
  if(start>lastRow){this.courseEnd=Infinity;return;}
  // Course geometry depends only on seed, difficulty and distance. Slow motion
  // and frame timing cannot change the layout when the player retries a trail.
  const planningTime=start/((runDifficulty(0,this.difficulty).speed+runDifficulty(60,this.difficulty).speed)*.5);
  const layout=waveLayout(++this.wave,this.courseRandom,planningTime,this.difficulty,this.exitLane,this.previousPhrase);
  this.previousPhrase=layout.phrase;this.exitLane=layout.exitLane;
  const at=offset=>PLAYER_Z-(start+offset-this.distance);
  for(const o of layout.obstacles)if(start+o.offset<=lastRow)this.addObstacle(o.kind,o.lane,at(o.offset));
  for(const signal of layout.signals)if(start+signal.offset<=lastRow)this.addSignal(signal.lane,at(signal.offset),signal.action);
  const trails=layout.route.map((_,row)=>({collected:0,missed:false,id:(this.wave-1)*4+row}));
  for(const coin of layout.coins){
   if(start+layout.route[coin.trail].offset>lastRow)continue;
   const e=this.addCoin(coin.lane,at(coin.offset),{height:coin.height});
   e.trail=trails[coin.trail];
  }
  if(this.wave%2===0)this.addPowerup(['shield','magnet','focus'][(this.wave/2-1)%3],layout.entryLane,at(-layout.gap*.48));
  if(this.wave%3===1){
   this.scenery.planPlace(Math.max(0,start-layout.gap*.5),layout.place);
  }
  this.courseEnd+=layout.length;
 }
 collectLetter(e){
  const multiplier=this.powers.collect(),wind=this.tailwind>0?2:1;
  this.coins++;this.runPoints+=10*multiplier*wind;
  this.audio.effect('coin',{index:this.powers.streak,pan:this.x/4});
  this.effects.burst(e.mesh.position,MAIL_COLOR,6,.75);
  if(!e.trail||e.trail.missed)return;
  e.trail.collected++;
  if(!this.progressTrail||this.progressTrail.id<=e.trail.id)this.progressTrail=e.trail;
  if(e.trail.collected!==5)return;
  this.perfectTrails++;this.trailChain++;this.bestTrailChain=Math.max(this.bestTrailChain,this.trailChain);
  const bonus=50*this.trailChain;this.runPoints+=bonus;
  if(this.trailChain%3===0){
   this.tailwind=6;this.announce('Tailwind','wind','×2');this.audio.effect('tailwind');
  }else{
   this.announce('Full delivery','perfect','+'+bonus);this.audio.effect('streak');
  }
 }
 setDifficulty(value){this.selectedDifficulty=difficultyKey(value);if(this.state==='idle'||this.state==='over')this.difficulty=this.selectedDifficulty;return this.selectedDifficulty;}
 setControlMode(mode){
  this.exercise.suspend();this.turn=0;this.lastRenderedX=null;
  this.previousBounds=null;this.controlMode=mode;this.updateQuality();
  this.keyboardAvatar.group.visible=mode!=='camera';
  this.bodyAvatar.group.visible=mode==='camera'&&!!this.bodyPose;
 }
 setView(view){
  this.view=view;
 }

 prepareReplay(){
  // The result screen can return if the player cancels the countdown.
  // Keep the score, seed and records, but clear the spent course and rig.
  this.clearSpill();
  for(const e of this.entities)this.removeEntity(e);
  this.entities=[];
  const pose=this.controlMode==='camera'?this.bodyPose:null;
  this.x=pose?.x??0;this.jumpY=pose?.lift??0;this.duckUntil=0;this.ducking=false;
  this.lastCameraX=null;this.cameraX=0;this.roll=0;this.poseDirty=true;
  this.bodyAvatar.resetMotion();this.keyboardAvatar.resetMotion();
  this.effects.reset();this.scenery.resetTrail();this.tailwind=0;this.windBlend=0;
 }
 toTitle(){
  this.clearSpill();
  this.runId++;for(const e of this.entities)this.removeEntity(e);this.entities=[];
  this.workout=false;this.day=null;this.exercise=new Exercise(this.session);
  this.state='idle';this.view='title';this.x=0;this.lane=0;this.jumpY=0;this.velocity=0;this.ducking=false;this.duckUntil=0;
  this.powers.reset();this.tailwind=0;this.windBlend=0;this.effects.reset();this.finishDistance=Infinity;this.scenery.resetTrail();
 }
 setBodyPose(pose){
  this.posePredictor.push(pose);this.bodyPose=pose;this.poseDirty=true;
  if(!this.spill&&this.controlMode==='camera'){
   this.x=pose.x;this.jumpY=pose.lift;
   if(this.state==='running')this.exercise.sample(pose,this.profile);
  }
 }
 refreshBody(dt=0){
  if(!this.bodyPose)return;
  const speed=dt>0?(this.x-(this.lastRenderedX??this.x))/dt:0;
  const lean=this.reducedMotion?0:Math.max(-1,Math.min(1,speed/7));
  this.turn=dt>0?this.turn+(lean-this.turn)*(1-Math.exp(-dt*12)):0;
  const visual=dt>0?cameraStride(this.bodyPose,this.stridePhase,this.turn):this.bodyPose;
  this.bodyBounds=this.bodyAvatar.update(visual,this.bodyPose,dt);this.bodyAvatar.group.visible=true;
 }
 suspend(){
  this.state='paused';this.exercise.suspend();this.previousBounds=null;
  this.posePredictor.reset();this.lastRenderedX=null;this.turn=0;
 }
 resume(now=performance.now()){
  this.state='running';this.clockAt=now;
 }
 tickWorkout(now){
  // Effects and the renderer can slow game time. Count wall time between
  // active frames and start a fresh interval on every resume.
  if(!this.workout||this.state!=='running')return;
  const before=Math.ceil(this.workoutLeft);
  this.workoutLeft=Math.max(0,this.workoutLeft-Math.max(0,now-this.clockAt)/1000);
  this.clockAt=Math.max(now,this.clockAt);
  const left=Math.ceil(this.workoutLeft);
  if(left>0&&left<=3&&left<before)this.audio.effect('count',{index:left});
 }
 setHitboxes(visible){this.bodyAvatar.hitboxes.visible=visible;this.keyboardAvatar.hitboxes.visible=visible;}
 removeEntity(e){this.powers.forget(e);this.scene.remove(e.mesh);e.mesh.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();});}
 start(seed=Math.floor(Math.random()*4294967296),difficulty=this.selectedDifficulty,day=null,workout=false){
  this.clearSpill();
  this.exercise=new Exercise(this.session);this.turn=0;this.workout=workout&&!day;
  this.workoutLeft=this.workout?WORKOUT_SECONDS:0;this.recoverUntil=0;this.hits=0;
  this.day=day;this.finishDistance=day?DAILY_LENGTH:Infinity;
  this.runId++;this.bodyAvatar.resetMotion();this.keyboardAvatar.resetMotion();this.audio.reset();this.effects.reset();this.stridePhase=0;this.wasAirborne=false;this.wasDucking=false;this.lastRunLevel=1;this.difficulty=difficultyKey(difficulty);this.powers.reset();this.event='';this.eventUntil=0;for(const e of this.entities)this.removeEntity(e);this.entities=[];this.distance=0;this.coins=0;this.elapsed=0;this.lane=0;this.x=0;this.jumpY=0;this.velocity=0;this.ducking=false;this.duckUntil=0;this.wave=0;this.previousBounds=null;this.lastRenderedX=null;this.lastCameraX=null;this.cameraX=0;this.roll=0;this.signals=0;this.signalChain=0;
  this.seed=seed>>>0;this.courseRandom=routeRandom(this.seed);this.exitLane=0;this.previousPhrase=-1;
  this.runPoints=0;this.perfectTrails=0;this.trailChain=0;this.bestTrailChain=0;this.tailwind=0;this.windBlend=0;this.progressTrail=null;
  this.scenery.resetTrail();this.view='chase';
  this.courseEnd=runDifficulty(0,this.difficulty).speed*3.4;
  for(const distance of [8,12,16])this.addCoin(0,PLAYER_Z-distance);
  this.addSignal(0,PLAYER_Z-22,'thread');
  while(this.courseEnd<150)this.spawnWave();this.resume();this.onUpdate(this);}
 move(lane){if(this.state!=='running')return;this.lane=Math.max(-1,Math.min(1,lane));}
 jump(){if(this.state!=='running'||this.jumpY>.05||this.ducking)return false;this.velocity=8.8;this.duckUntil=0;return true;}
 duck(held=false){if(this.state!=='running')return;this.ducking=held;if(!held)this.duckUntil=this.elapsed+1;}

 setLens(value){
  this.lens=cameraDistance(value);
  this.previewDirty=true;
  this.framing=framing(this.lens,this.camera.aspect);
 }
 setPreview(canvas){
  this.preview=canvas?.getContext('2d');
  this.previewDirty=true;
 }
 // Copy the current game frame before WebGL releases its drawing buffer.
 // No second renderer, video feed or additional render pass is needed.
 drawPreview(){
  const ctx=this.preview,src=this.canvas,dest=ctx.canvas;
  const scale=Math.min(1,720/src.width,520/src.height);
  const w=Math.round(src.width*scale),h=Math.round(src.height*scale);
  if(dest.width!==w||dest.height!==h){dest.width=w;dest.height=h;}
  ctx.drawImage(src,0,0,w,h);
  this.previewDirty=false;
  this.lastPreview=this.time;
 }
 resize(){
  const {clientWidth:w,clientHeight:h}=this.canvas.parentElement;
  if(!w||!h)return;
  this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.scenery.fitBackdrop();
  this.setLens(this.lens);
  this.camera.updateProjectionMatrix();setGlowScale(this.renderer.getDrawingBufferSize(this.bufferSize).y,this.camera.fov);
 }
 // Blend the launch shot into the chase camera, then add
 // lane follow, a little roll, FOV kick for speed and shake for impacts.
 updateCamera(dt,speed){
  const target=this.view==='chase'?1:0;
  this.viewBlend+=(target-this.viewBlend)*(1-Math.exp(-dt*(target?2.4:1.2)));
  const v=this.preview?1:smooth(Math.min(1,Math.max(0,this.viewBlend))),t=this.time;
  // With body tracking the camera holds still, like a mirror, so the player's
  // own sideways steps read directly on screen and tracking jitter never rolls it.
  const steady=this.controlMode==='camera';
  const follow=steady?0:this.x*.3;this.cameraX+=(follow-this.cameraX)*(1-Math.exp(-dt*6));
  const lateral=steady?0:this.x-(this.lastCameraX??this.x);this.lastCameraX=this.x;
  this.roll+=(-lateral/Math.max(dt,.001)*.004-this.roll)*(1-Math.exp(-dt*8));this.roll=Math.max(-.05,Math.min(.05,this.roll));
  // Landscape: a low three-quarter shot beside the courier. Portrait: pull back and
  // look down toward the runway.
  const {y,setback,fov:base,pitch,portrait:p}=this.framing;
  const orbit=-.62+.16*Math.sin(t*.11)+p*(.46-.1*Math.sin(t*.11)),radius=4.7+p*5.2;
  const title={x:Math.sin(orbit)*radius,y:1.35+p*.65+.12*Math.sin(t*.23),z:PLAYER_Z+Math.cos(orbit)*radius,lx:.9-p*.5,ly:1.85-p*4.9,lz:PLAYER_Z-9+p*5.4,fov:48+p*12};
  const chase={x:this.cameraX,y,z:PLAYER_Z+setback,lx:this.cameraX*.7,ly:y-28*Math.tan(pitch),lz:PLAYER_Z+setback-28};
  const lerp=(a,b)=>a+(b-a)*v;
  this.shake=Math.max(0,this.shake-dt*1.8);
  const s=this.reducedMotion?0:this.shake*this.shake*.21,sx=(Math.random()-.5)*s,sy=(Math.random()-.5)*s;
  this.camera.position.set(lerp(title.x,chase.x)+sx,lerp(title.y,chase.y)+sy,lerp(title.z,chase.z));
  this.camera.lookAt(lerp(title.lx,chase.lx),lerp(title.ly,chase.ly),lerp(title.lz,chase.lz));
  if(!this.reducedMotion){
   this.camera.rotateZ(this.roll*v);
   if(this.spill&&!this.preview)spillCamera(this.camera,this.spill,p);
  }
  this.focusBlend+=((this.powers.remaining.focus>0?1:0)-this.focusBlend)*(1-Math.exp(-dt*4));
  const kick=steady||this.reducedMotion?0:Math.min(4,Math.max(0,speed-20)*.18)+this.windBlend*3-this.focusBlend*2;
  const fov=lerp(title.fov,base+kick);
  if(Math.abs(fov-this.camera.fov)>.01){this.camera.fov=fov;this.camera.updateProjectionMatrix();setGlowScale(this.renderer.getDrawingBufferSize(this.bufferSize).y,fov);}
 }
 deliver(){
  this.state='over';this.audio.setRunning(false);this.audio.effect('delivered');
  for(const side of [-1,1]){
   this.effects.burst({x:side*1.8,y:1.9,z:PLAYER_Z-.55},'#ffe364',64,2);
   this.effects.burst({x:side*1.4,y:1.4,z:PLAYER_Z},'#62faff',32,1.4);
  }
  const run=this.runId;
  setTimeout(()=>{if(this.runId===run&&this.state==='over')this.onEnd(this.workout?'workout':'delivered');},1000);
 }
 clearSpill(){
  this.spill=null;this.lostMail.clear();
  this.shake=0;
 }
 recover(){
  this.hits++;this.recoverUntil=this.elapsed+1.5;
  this.powers.streak=0;this.powers.comboLeft=0;
  this.trailChain=0;this.signalChain=0;this.tailwind=0;
  this.announce('Keep flying','recover');
  this.audio.effect('bump',{pan:this.x/4});
  this.shake=this.reducedMotion?0:.3;
  this.effects.burst({x:this.x,y:1,z:PLAYER_Z},'#ff9441',26,1.6);
 }
 crash(kind){
  if(this.state!=='running')return;
  this.state='over';
  const avatar=this.controlMode==='camera'?this.bodyAvatar:this.keyboardAvatar;
  const spill=this.spill=beginSpill(kind,this.x,avatar.lastPose);
  spill.forward=new THREE.Vector3();
  spill.pose=spillPose(spill,0);
  this.audio.setRunning(false);this.audio.effect('crash');
  this.shake=.72;this.onCrash?.();
  // A late jump has a grace period. By the time it is judged, the hurdle
  // can be between the runner and the camera. Clear spent objects from the shot.
  for(const e of this.entities){
   if(e.mesh.position.z>PLAYER_Z+.65)e.mesh.visible=false;
  }
  this.effects.burst({x:this.x,y:spill.trip?.42:1.72,z:PLAYER_Z},'#ffc453',24,1.38);
  this.effects.burst({x:this.x,y:1.1,z:PLAYER_Z},'#fff1d6',12,1);
  this.effects.tail.length=0;
 }
 updateSpill(avatar,dt,frameDuration){
  const spill=this.spill,duration=this.reducedMotion?.44:spillDuration;
  // Run in real time even if the motion tracker or software renderer is slow.
  // Bound the jump on return from a hidden tab. The score is already frozen.
  spill.at=Math.min(duration,spill.at+Math.min(.18,Math.max(0,frameDuration/1000)));
  if(!this.reducedMotion)spill.pose=spillPose(spill,spill.at);
  const pose=spill.pose;
  avatar.wind=0;avatar.update(pose,pose,spill.finished?0:dt);
  this.shadow.position.set(pose.x,.07,pose.z);
  this.shadow.material.opacity=.64/(1+pose.lift*1.45);
  if(spill.at>=.77&&!spill.landed){
   spill.landed=true;
   this.audio.effect('land',{pan:pose.x/4});
   this.effects.puff({x:pose.x,y:0,z:pose.z},13,.94);
  }
  if(spill.at>=duration&&!spill.finished){
   spill.finished=true;
   this.onEnd(spill.kind);
  }
 }
 frame(now){requestAnimationFrame(this.frame);const frameDuration=now-this.previous;const dt=Math.min(Math.max(frameDuration,0)/1000,.05);this.previous=now;
  if(document.hidden||(this.state==='idle'&&this.view==='title'&&!this.preview&&this.time>0))return;
  this.time+=dt;
  const running=this.state==='running',idle=this.state==='idle',difficulty=runDifficulty(this.elapsed,this.difficulty);if(running){
   this.tickWorkout(now);
   this.tailwind=Math.max(0,this.tailwind-dt);this.windBlend+=((this.tailwind>0?1:0)-this.windBlend)*(1-Math.exp(-dt*3));
  }
  const speed=running?difficulty.speed*this.powers.speedFactor*(1+.12*this.windBlend):0;
  this.audio.setRunning(running,difficulty.level);
  this.frameStartX=this.lastRenderedX??this.x;
  const previousPhase=this.stridePhase;if(running||idle)this.stridePhase+=strideRate(running?speed:12)*dt*(running?1:.8);
  if(running){this.powers.tick(dt);this.elapsed+=dt;this.distance=Math.min(this.finishDistance,this.distance+speed*dt);while(this.courseEnd-this.distance<150)this.spawnWave();}
  if(running||idle||this.state==='countdown')this.scenery.update(dt,speed);
  const duck=(this.ducking||this.elapsed<this.duckUntil)&&this.jumpY<.1;
  const cameraBody=this.controlMode==='camera';
  if(cameraBody&&running&&this.bodyPose){this.bodyPose=this.posePredictor.sample(now+Math.min(12,this.frameMs*.5));this.x=this.bodyPose.x;this.jumpY=this.bodyPose.lift;}
  if(running&&!cameraBody){this.x=nextLanePosition(this.x,this.lane,dt);if(this.jumpY>0||this.velocity>0){this.velocity-=22*dt;this.jumpY=Math.max(0,this.jumpY+this.velocity*dt);if(this.jumpY===0)this.velocity=0;}}
  for(const e of this.entities){
   e.previousZ=e.mesh.position.z;
   if(running)e.mesh.position.z+=speed*dt*e.travelFactor;
  }
  if(!this.spill&&cameraBody&&(running||this.poseDirty)){this.refreshBody(running?dt:0);this.poseDirty=false;}
  const avatar=cameraBody?this.bodyAvatar:this.keyboardAvatar;
  const height=Math.max(0,this.jumpY);
  this.shadow.position.set(this.x,.07,PLAYER_Z+.05);this.shadow.material.opacity=.64/(1+height*1.45);const scale=1+height*.22;this.shadow.scale.set(scale,scale,1);
  this.shadow.visible=avatar.group.visible;
  avatar.fire=Math.min(1,Math.min(1,this.powers.streak/20)*.7+this.windBlend*.6);avatar.wind=running||idle?speed:0;
  if(this.spill)this.updateSpill(avatar,dt,frameDuration);
  else if(!cameraBody){
   const pose=runningPose(this.x,this.jumpY,PLAYER_Z,this.stridePhase,duck,this.jumpY);
   this.keyboardAvatar.update(pose,pose,running||idle?dt:0);
  }
  this.scenery.placeFootShadows(avatar,0);
  if(running){
   const airborne=this.jumpY>.10,isDucking=cameraBody?!!this.bodyPose&&isCrouching(this.bodyPose):duck;
   const pan=this.x/4,foot={x:this.x,y:.05,z:PLAYER_Z};
   if(airborne&&!this.wasAirborne)this.audio.effect('jump',{pan});
   if(!airborne&&this.wasAirborne){this.audio.effect('land',{pan});this.effects.puff(foot,7,.6);this.shake=Math.max(this.shake,.18);}
   if(isDucking&&!this.wasDucking){this.audio.effect('duck',{pan});this.effects.puff(foot,4,.5);}
   if(!airborne&&!isDucking&&Math.floor(this.stridePhase/Math.PI+.96)!==Math.floor(previousPhase/Math.PI+.96)){
    const side=Math.sin(this.stridePhase)>0?1:-1;this.audio.effect('step',{pan:pan+side*.1});
    this.effects.puff({...foot,x:this.x+side*.18},1,.1);
   }
   this.wasAirborne=airborne;this.wasDucking=isDucking;
   if(difficulty.level>this.lastRunLevel){this.lastRunLevel=difficulty.level;this.announce('Level '+difficulty.level,'level',difficulty.level);this.audio.effect('level');}
  }
  const bounds=cameraBody?this.bodyBounds:[{min:{x:this.x-.23,y:this.jumpY+.05,z:PLAYER_Z-.22},max:{x:this.x+.23,y:this.jumpY+(duck?1.16:2.3),z:PLAYER_Z+.22}}];
  let lowestY=Infinity;
  for(const part of bounds)lowestY=Math.min(lowestY,part.min.y);
  const jumping=this.jumpY>0 && bounds.length>0;
  for(let i=this.entities.length-1;i>=0;i--){const e=this.entities[i];
   const z=e.mesh.position.z;
   if(e.kind==='signal')e.mesh.userData.lights.rotation.z=this.time*.8;
   if(running){
    if(e.kind==='signal'){
     const crossing=e.previousZ<=PLAYER_Z && z>=PLAYER_Z;
     let matched,contactAt;
     if(crossing){
      const fraction=(PLAYER_Z-e.previousZ)/Math.max(.00001,z-e.previousZ);
      const atX=this.frameStartX+(this.x-this.frameStartX)*fraction;
      const aligned=Math.abs(atX-e.lane*2.55)<.94;
      if(!aligned)matched=false;
      else if(e.action==='jump')contactAt=this.elapsed-dt*(1-fraction);
      else matched=e.action==='thread'||(cameraBody?isCrouching(this.bodyPose):duck);
     }
     if(e.action==='jump' && matched===undefined){
      matched=judgeJump(e,this.elapsed,this.jumpY>.24,contactAt);
     }
     if(matched!==undefined){
      if(matched){
       this.signals++;this.signalChain++;
       const bonus=this.signalChain%3===0?9:3;this.coins+=bonus;this.runPoints+=10*bonus*(this.tailwind>0?2:1);
       this.announce(bonus===9?'Ring hat trick':e.action==='duck'?'Low ring':e.action==='jump'?'High ring':'Through the ring',e.action,'+'+bonus);
       this.audio.effect('signal',{index:this.signalChain});
       this.effects.burst(e.mesh.position,SIGNAL_COLORS[e.action],20,1.1);
      }else this.signalChain=0;
      this.removeEntity(e);this.entities.splice(i,1);
     }
     continue;
    }
    // Broad phase uses both ends of the step.
    const near=Math.min(z,e.previousZ)-e.depth/2<PLAYER_Z+3&&Math.max(z,e.previousZ)+e.depth/2>PLAYER_Z-3;
    const kind=e.kind==='powerup'?'coin':e.kind,shape={length:e.depth,height:e.kind==='powerup'?e.mesh.position.y-1.15:e.height};
    const touched=near&&sweptBodyHits(bounds,this.previousBounds,obstacleBoxes(kind,e.lane,z,z,shape),obstacleBoxes(kind,e.lane,e.previousZ,e.previousZ,shape));
    const magnet=e.kind==='coin'&&this.powers.remaining.magnet>0&&Math.abs(z-PLAYER_Z)<6&&Math.abs(e.mesh.position.y-(this.jumpY+1.2))<2;
    if(e.kind==='powerup'&&touched){this.powers.activate(e.power);this.announce(POWERUPS[e.power].name,e.power);this.audio.effect('powerup');this.effects.burst(e.mesh.position,CHARM_COLORS[e.power],28,1.2);this.removeEntity(e);this.entities.splice(i,1);continue;}
    if(e.kind==='coin'&&(touched||magnet)){this.collectLetter(e);this.removeEntity(e);this.entities.splice(i,1);continue;}
    // Once beyond both the player and the magnet, this trail is definitively missed.
    if(e.kind==='coin'&&e.trail&&!e.trail.missed&&z>PLAYER_Z+6){
     e.trail.missed=true;this.trailChain=0;
    }
    let hit=touched;
    const hurdleHeight=HURDLE_HEIGHT[e.kind];
    if(hurdleHeight!==undefined){
     const highEnough=jumping&&lowestY>e.height+hurdleHeight;
     hit=judgeJump(e,this.elapsed,highEnough,touched?this.elapsed:undefined)===false;
    }
    if(e.kind!=='coin'&&e.kind!=='powerup'&&hit){
     if(this.elapsed>=this.recoverUntil){
      if(this.powers.absorb(e)){
       if(this.event!=='Shield saved you'||this.elapsed>this.eventUntil){
        this.announce('Shield saved you','shield');this.audio.effect('shield');this.shake=.5;
        this.effects.burst({x:this.x,y:1,z:PLAYER_Z},CHARM_COLORS.shield,32,1.8);
       }
      }else if(this.workout)this.recover();
      else{this.crash(e.kind);break;}
     }
     this.removeEntity(e);this.entities.splice(i,1);continue;
    }
    if(z-e.depth/2>15&&(e.jumpContactAt===undefined||e.jumpJudged)){this.removeEntity(e);this.entities.splice(i,1);}
   }
  }
  if(this.state==='running'&&(this.distance>=this.finishDistance||this.workout&&this.workoutLeft<=0))this.deliver();
  this.lastRenderedX=this.x;
  if(running){this.previousBounds=bounds;this.onUpdate(this);}else this.previousBounds=null;
  this.letters.draw(this.entities,this.time);
  for(const e of this.entities)if(e.kind==='powerup'){e.mesh.rotation.y=this.time*1.6;e.mesh.position.y=1.3+Math.sin(this.time*3)*.12;}
  const moving=running||idle;
  this.effects.update(moving||this.state==='over'?dt:0,this.x,this.jumpY,PLAYER_Z,this.powers,this.time,{speed:moving?speed:0,wind:this.spill?0:this.windBlend,boost:!this.spill&&this.tailwind>0,tip:avatar.group.visible&&moving?avatar.scarfTip():null,fire:avatar.fire});
  this.updateCamera(dt,speed);
  if(this.spill&&!this.reducedMotion)this.lostMail.show(this.spill,this.camera);
  if(frameDuration>0&&frameDuration<250)this.frameMs+=(frameDuration-this.frameMs)*.025;if(now-(this.qualityCheck||0)>1500){this.qualityCheck=now;this.updateQuality();}
  if(now>this.nextShadow){this.renderer.shadowMap.needsUpdate=true;this.nextShadow=now+(this.controlMode==='camera'?50:16);}
  this.renderer.render(this.scene,this.camera);
  if(this.preview&&(this.previewDirty||this.time-this.lastPreview>=1/15))this.drawPreview();
 }
}
