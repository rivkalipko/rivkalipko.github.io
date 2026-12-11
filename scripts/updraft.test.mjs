import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyFlight, routeRandom, waveLayout, PLAYER_Z, HandRaiseGesture, DIFFICULTIES} from '../src/updraft/rules.js';
import {isCrouching, bodyBoxes, obstacleBoxes, bodyHits, sweptBodyHits, BodyPoseMapper} from '../src/updraft/body-pose.js';
import {runningPose} from '../src/updraft/character.js';
import {beginSpill,spillPose,spillDuration} from '../src/updraft/spill.js';
import {framing,cameraDistance,nextDistance,defaultDistance} from '../src/updraft/perspective.js';
import {stridePose} from '../src/updraft/gait.js';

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
