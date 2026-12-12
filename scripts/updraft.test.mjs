import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyFlight, routeRandom, waveLayout, PLAYER_Z, HandRaiseGesture, DIFFICULTIES} from '../src/updraft/rules.js';
import {isCrouching, bodyBoxes, obstacleBoxes, bodyHits, sweptBodyHits, BodyPoseMapper} from '../src/updraft/body-pose.js';
import {runningPose} from '../src/updraft/character.js';
import {beginSpill,spillPose,spillDuration} from '../src/updraft/spill.js';
import {framing,cameraDistance,nextDistance,defaultDistance} from '../src/updraft/perspective.js';
import {Runner} from '../src/updraft/engine.js';
import {Exercise,exerciseSettings,poundsPerKg,WORKOUT_SECONDS} from '../src/updraft/exercise.js';
import {PosePredictor} from '../src/updraft/body-pose.js';
import {stridePose,cameraStride} from '../src/updraft/gait.js';

test('daily route changes at UTC midnight and has a reachable line of letters at every pace', () => {
 const a=dailyFlight(new Date('2026-12-11T00:00:00Z'));
 assert.deepEqual(a,dailyFlight(new Date('2026-12-11T18:59:59-05:00')));
 assert.notEqual(a.seed,dailyFlight(new Date('2026-12-11T19:00:00-05:00')).seed);
 for (const mode of Object.keys(DIFFICULTIES)) {
  const first=routeRandom(a.seed),replay=routeRandom(a.seed);
  let lane=0,phrase=-1;
  for(let wave=1;wave<=100;wave++){
   const segment=waveLayout(wave,first,wave*3,mode,lane,phrase);
   assert.deepEqual(segment,waveLayout(wave,replay,wave*3,mode,lane,phrase));
   assert.notEqual(segment.phrase,phrase);
   segment.route.forEach((row,i)=>{
    assert.ok(Math.abs(row.lane-lane)<=1&&Math.abs(row.lane)<=1);
    const letters=segment.coins.filter(c=>c.trail===i);
    assert.equal(letters.length,5);
    assert.equal(letters[2].lane,row.lane);
    assert.equal(letters[2].offset,row.offset);
    const blockers=segment.obstacles.filter(o=>o.lane===row.lane&&o.offset===row.offset);
    assert.deepEqual(blockers.map(o=>o.kind),{run:[],duck:['sign'],jump:['barrier']}[row.action]);
    lane=row.lane;
   });
   phrase=segment.phrase;
   assert.equal(lane,segment.exitLane);
  }
 }
});

test('a raised hand cannot trigger a second countdown until it is lowered', () => {
 const gesture=new HandRaiseGesture();
 const hold=(leftWristY,t)=>gesture.update({leftWristY,shoulderY:.3,torso:.2},t);
 assert.equal(hold(.1,0).needsLowering,true);
 hold(.6,100);
 for(const t of [200,400,600])assert.equal(hold(.1,t).triggered,false);
 assert.equal(hold(.1,800).triggered,true);
 assert.equal(hold(.1,1000).needsLowering,true);
 hold(.5,1100);hold(.1,1200);
 assert.equal(hold(.1,1600).needsLowering,true);
});

test('crouch indication and wing clearance agree, and the side posts are harmless', () => {
 const wing=obstacleBoxes('sign',0,PLAYER_Z);
 const standing=runningPose(0,0,PLAYER_Z,0,false,0);
 const duck=runningPose(0,0,PLAYER_Z,0,true,0);
 assert.equal(isCrouching(standing),false);
 assert.equal(bodyHits(bodyBoxes(standing),wing),true);
 for(const h of [1.15,1.45,1.47,1.57]){
  duck.joints.head.y=h;
  assert.equal(isCrouching(duck),!bodyHits(bodyBoxes(duck),wing));
 }
 const side=runningPose(1.23,0,PLAYER_Z,0,true,0);
 assert.equal(bodyHits(bodyBoxes(side),wing),false);
 const boxes=bodyBoxes(standing);
 assert.equal(sweptBodyHits(boxes,boxes,obstacleBoxes('sign',0,PLAYER_Z+3),obstacleBoxes('sign',0,PLAYER_Z-3)),true);
});

test('camera steps and reaching forward apply immediately and the animated gait preserves the tracked joints', () => {
 const p=Array.from({length:33},()=>({x:.5,y:.55,z:0,visibility:1}));
 const baseline={x:.5,width:.18,ankleY:.9,shoulderY:.28,shoulderOffset:0};
 for(const [i,y] of [[11,.28],[23,.52],[25,.72],[27,.9],[31,.91]]){
  p[i].x=.43;p[i+1].x=.25;p[i].y=p[i+1].y=y;
 }
 p[15].z=-.08;
 const pose=new BodyPoseMapper().update(p,null,baseline,100);
 assert.ok(pose.x>2.4);
 assert.ok(pose.joints[15].z<PLAYER_Z);
 const before=structuredClone(pose);
 const animated=stridePose(pose,1);
 assert.deepEqual(pose,before);
 for(const key of Object.keys(pose.joints))assert.equal(animated.joints[key].x,pose.joints[key].x);
 assert.notEqual(animated.joints[27].z,pose.joints[27].z);
});

test('saved camera distances, legacy presets and the V shortcut share the same scale',()=>{
 assert.deepEqual(['close','trail','wide'].map(cameraDistance),[25,50,75]);
 for(const invalid of [null,'','  ','missing',undefined,NaN,Infinity]){
  assert.equal(cameraDistance(invalid),defaultDistance);
 }
 assert.deepEqual(['0','13',42.5,'100',-1,101].map(cameraDistance),[0,13,43,100,0,100]);
 assert.deepEqual([0,1,25,48,50,75,99,100].map(nextDistance),[25,25,50,50,75,100,100,0]);
});

test('each step pulls back smoothly, fits the side lanes and leaves room to jump',()=>{
 for(const aspect of [2.15,16/9,4/3,1.2,1,.875,.75,390/844,9/22]){
  const sizes=[];
  for(let distance=0;distance<=100;distance++){
   const {y,setback,fov,pitch}=framing(distance,aspect);
   const tangent=Math.tan(fov*Math.PI/360);
   const screenY=(ahead,height)=>.5+Math.tan(Math.atan2(y-height,setback+ahead)-pitch)*.5/tangent;
   const depth=setback*Math.cos(pitch)+(y-2.1)*Math.sin(pitch);
   assert.ok(3.85/(depth*aspect*tangent)<1,'camera clips outstretched arm');
   assert.ok(screenY(0,0)<.9&&screenY(0,4.04)>.05);
   assert.ok(screenY(150,0)>.18);
   if(!distance&&aspect>=16/9)assert.ok(screenY(10,.6)<screenY(0,2.75));
   const size=screenY(0,0)-screenY(0,2.36);
   if(distance>0)assert.ok(size<sizes.at(-1)&&sizes.at(-1)-size<.012);
   sizes.push(size);
   if(distance>=defaultDistance)assert.ok(screenY(8,0)<screenY(0,2.36));
  }
  if(aspect>=16/9)assert.ok(sizes[0]>sizes[25]*1.3);
  assert.ok(sizes[100]<sizes[75]*.85);
 }
});

test('spills preserve the pose at impact and finish sitting within the course',()=>{
 for(const kind of ['case','barrier','sign','bramble']){
  for(const x of [-3.25,0,3.25]){
   const pose=runningPose(x,.34,PLAYER_Z,1,false,.34);
   const spill=beginSpill(kind,x,pose);
   assert.equal(spill.trip,kind==='case'||kind==='barrier');
   const start=spillPose(spill,0);
   for(const [id,joint] of Object.entries(start.joints))assert.deepEqual(joint,pose.joints[id]);
   const end=spillPose(spill,spillDuration);
   assert.ok(end.joints[23].y<.25&&end.joints.head.y>1);
   assert.equal(end.lift,0);
   for(let frame=0;frame<=82;frame++){
    const sample=spillPose(spill,frame/60);
    for(const {x,y,z} of Object.values(sample.joints)){
     assert.ok(Number.isFinite(x+y+z)&&Math.abs(x)<4.4&&y>=0);
    }
   }
   // A subsequent camera sample must never disturb the animation.
   pose.timestamp=0;
   const tracked=beginSpill(kind,x,pose),hand={...pose.joints[16]};
   pose.joints[16].x+=2;
   assert.deepEqual(spillPose(tracked,0).joints[15],hand);
  }
 }
});

const calibration={x:.5,width:.18,ankleY:.9,shoulderY:.28,shoulderOffset:0};
function player(x=0,rise=0,duck=0){
 const points=Array.from({length:33},()=>({x:.5-x,y:.5-rise,z:0,visibility:1}));
 for(const [id,side,y] of [[0,0,.14],[7,.03,.16],[11,.09,.28],[13,.12,.46],[15,.14,.64],[19,.15,.68],[23,.05,.52],[25,.06,.72],[27,.06,.9],[31,.07,.92]]){
  for(const i of [id,id+1]){
   points[i].x+=side*(i===id?1:-1);
   points[i].y=y-rise+(id<25?duck:0);
  }
 }
 return points;
}

test('camera rejects small tremors without delaying steps, reversals or landings',()=>{
 const mapper=new BodyPoseMapper();
 const sample=(x,t,rise=0,gain=1)=>mapper.update(player(x,rise),null,calibration,t,4/3,gain);
 const idle=sample(0,0);
 assert.equal(idle.x,0);
 for(let i=1;i<25;i++){
  const still=sample(.0025*(-1)**i,30*i,.006);
  assert.ok(Math.abs(still.x)<.015);
  assert.equal(still.lift,0);
 }
 const right=sample(.16,750);
 assert.ok(right.x>2.5);
 const left=sample(-.16,780,.11);
 assert.ok(left.x< -2.5&&left.lift>.34);
 assert.equal(sample(0,810).lift,0);
 assert.ok(Math.abs(sample(.16/1.5,840,0,1.5).x-right.x)<.001);
 const predictor=new PosePredictor();
 for(const pose of [idle,sample(.04,33),sample(-.04,66)])predictor.push({...pose,receivedAt:pose.timestamp+18});
 const cut=predictor.sample(84);
 assert.ok(cut.x<-.70&&cut.x>-.80);
 assert.equal(predictor.sample(300).x,predictor.pose.x);
});

test('relaxed arms counter-swing, deliberate gestures win, camera hitboxes and leg spacing stay intact',()=>{
 const mapper=new BodyPoseMapper();
 const idle=mapper.update(player(),null,calibration,10),original=structuredClone(idle);
 const stride=cameraStride(idle,0,1),other=cameraStride(idle,Math.PI);
 assert.ok(stride.joints[15].z<other.joints[15].z-.45);
 assert.ok(stride.joints[16].z>other.joints[16].z+.45);
 assert.ok(stride.joints.head.x>idle.joints.head.x);
 for(const key of [23,24,25,26,27,28,31,32])assert.equal(stride.joints[key].x,idle.joints[key].x);
 assert.deepEqual(idle,original);
 assert.deepEqual(bodyBoxes(idle),bodyBoxes(original));
 const points=player();
 points[16].y=.09;points[15].z=-.15;
 const reach=mapper.update(points,null,calibration,40);
 const animated=cameraStride(reach,1);
 for(const key of [13,14,15,16,19,20])assert.deepEqual(animated.joints[key],reach.joints[key]);
 const jump=mapper.update(player(0,.11),null,calibration,70);
 assert.ok(cameraStride(jump,0).joints[27].y>jump.joints[27].y+.1);
 const duck=mapper.update(player(0,0,.33),null,calibration,100);
 assert.deepEqual(cameraStride(duck,2).joints.head,duck.joints.head);
});

test('motion counts held poses once, excludes stillness, tracking gaps and suspended time',()=>{
 const ex=new Exercise(),mapper=new BodyPoseMapper(),settings=exerciseSettings();
 const tick=(t,points=player())=>ex.sample(mapper.update(points,null,calibration,t),settings);
 for(let t=0;t<=2000;t+=100)tick(t);
 assert.equal(ex.kcal,0);
 for(let t=2100;t<=2600;t+=100)tick(t,player(.16));
 tick(2700);tick(2800,player(0,.1));tick(2900,player(0,.11));tick(3000);
 tick(3100,player(0,0,.33));tick(3200,player(0,0,.335));tick(3300);
 assert.deepEqual([ex.steps,ex.jumps,ex.ducks],[1,1,1]);
 for(let t=3400;t<=6000;t+=100)tick(t);
 assert.ok(Math.abs(ex.seconds-2.55)<.001);
 const kcal=ex.kcal;
 tick(7600,player(.16));tick(7700,player(.16));ex.suspend();
 tick(7800,player(0,.11));tick(7900,player(0,.11));
 assert.equal(ex.kcal,kcal);
 assert.deepEqual([ex.steps,ex.jumps,ex.ducks],[1,1,1]);
});

test('calorie estimate uses camera time, mass and chosen effort, independent of sampling rate',()=>{
 assert.deepEqual(exerciseSettings({kg:-1,unit:'invalid',met:99,sensitivity:0}),exerciseSettings());
 for(const dt of [25,50,100]){
  const ex=new Exercise(),mapper=new BodyPoseMapper();
  const profile=exerciseSettings({unit:'lb',kg:165/poundsPerKg,met:5});
  for(let t=0;t<=60000;t+=dt){
   const pose=mapper.update(player(t%1000===0?0:.1),null,calibration,t);
   ex.sample(pose,profile);ex.sample(pose,profile);
  }
  assert.ok(Math.abs(ex.seconds-60)<.001);
  assert.ok(Math.abs(ex.kcal-5*165/poundsPerKg/60)<.001);
 }
});

test('workout counts only running time and recovery clears streaks without ending the flight',()=>{
 const sounds=[];
 const runner=Object.assign(Object.create(Runner.prototype),{
  workout:true,workoutLeft:WORKOUT_SECONDS,hits:0,elapsed:3,exercise:new Exercise(),
  posePredictor:new PosePredictor(),powers:{streak:15,comboLeft:2,bestStreak:23},
  trailChain:1,signalChain:2,tailwind:5,audio:{effect:name=>sounds.push(name)},effects:{burst(){}}
 });
 runner.resume(1000);
 runner.tickWorkout(61000);
 assert.equal(runner.workoutLeft,120);
 runner.recover();
 assert.equal(runner.state,'running');
 assert.equal(runner.hits,1);
 assert.equal(runner.powers.streak+runner.signalChain+runner.trailChain+runner.tailwind,0);
 assert.equal(runner.powers.bestStreak,23);
 runner.suspend();runner.tickWorkout(90000);
 assert.equal(runner.workoutLeft,120);
 runner.resume(91000);
 for(const t of [208000,208500,209000,210000,211100])runner.tickWorkout(t);
 assert.equal(runner.workoutLeft,0);
 assert.deepEqual(sounds,['bump','count','count','count']);
});

test('session energy survives a retry without carrying over reps or counting keyboard frames',()=>{
 const session={kcal:0},mapper=new BodyPoseMapper();
 const runner=Object.assign(Object.create(Runner.prototype),{
  session,profile:exerciseSettings(),controlMode:'camera',state:'running',posePredictor:new PosePredictor()
 });
 for(let i=0;i<2;i++){
  runner.exercise=new Exercise(session);
  assert.equal(runner.exercise.kcal,0);
  for(const t of [0,100,200])runner.setBodyPose(mapper.update(player(t===100?.16:0),null,calibration,i*500+t));
  assert.equal(runner.exercise.steps,1);
  assert.ok(Math.abs(session.kcal-runner.exercise.kcal*(i+1))<1e-8);
 }
 const saved=session.kcal;
 runner.controlMode='keyboard';
 runner.setBodyPose(mapper.update(player(.16),null,calibration,800));
 assert.equal(session.kcal,saved);
});
