export const PLAYER_Z = 5;
export const TRAIN_HEIGHT = 3.05;
export const LANE_WIDTH = 2.55;
export function obstacleHits(kind, jumpY, ducking) {
  return kind === 'train' || (kind === 'barrier' && jumpY < .6) || (kind === 'sign' && !ducking && jumpY < 3.2);
}
export const DIFFICULTIES={
 easy:{name:'Easy',description:'More room to react, a gentler pace, and fewer obstacles.',start:13,cap:26,growth:.15,interval:1.8,minInterval:1.1,decay:.004,levelSeconds:24},
 normal:{name:'Normal',description:'A brisk run with mixed obstacles and steadily rising speed.',start:20,cap:40,growth:.32,interval:1.05,minInterval:.66,decay:.009,levelSeconds:12},
 hard:{name:'Hard',description:'Fast from the start, tight mail routes, and denser obstacles.',start:25,cap:46,growth:.42,interval:.92,minInterval:.62,decay:.009,levelSeconds:10}
};
export function difficultyKey(value){return Object.hasOwn(DIFFICULTIES,value)?value:'normal';}
export function runDifficulty(elapsed,mode='normal'){
 const time=Math.max(0,elapsed),config=DIFFICULTIES[difficultyKey(mode)];
 return {speed:Math.min(config.cap,config.start+time*config.growth),interval:Math.max(config.minInterval,config.interval-time*config.decay),level:1+Math.floor(time/config.levelSeconds)};
}
export function nextLanePosition(x,lane,dt){
  const delta=lane*2.55-x;
  return x+Math.sign(delta)*Math.min(Math.abs(delta),32*Math.max(0,dt));
}
export function routeRandom(seed){
 let state=seed>>>0;
 return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}

// The marked route moves at most one lane between successive rows.
const PHRASES=[
 {turns:[0,1,0,-1],actions:['jump','run','duck','run']},
 {turns:[1,1,-1,-1],actions:['run','run','run','run']},
 {turns:[0,0,1,0],actions:['jump','jump','run','duck']},
 {turns:[1,0,-1,0],actions:['run','duck','run','jump']},
 {turns:[0,-1,1,0],actions:['duck','run','run','duck']},
 {turns:[-1,0,1,0],actions:['run','jump','run','jump']}
];
export const SKY_PORTS=['Port Azure','Windmill Row','Sunset Isles','Balloon Bay'];
export const DAILY_LENGTH=1000;

// The UTC date selects one course for all players at each pace.
export function dailyFlight(date=new Date()){
 const day=date.toISOString().slice(0,10);
 const seed=Math.imul(Number(day.replaceAll('-','')),2654435761)>>>0;
 return {day,seed};
}

export function waveLayout(wave,random=Math.random,elapsed=0,mode='normal',entryLane=0,previousPhrase=-1){
 mode=difficultyKey(mode);
 const pace=runDifficulty(elapsed,mode),early=wave===1;
 const interval=Math.max(mode==='easy'?1.42:mode==='hard'?.86:1.02,pace.interval);
 const gap=pace.speed*interval*1.14; // Leave time for a full step even during Tailwind.
 const available=PHRASES.map((_,i)=>i).filter(i=>i!==previousPhrase);
 const phrase=early?0:available[Math.floor(random()*available.length)];
 const direction=random()<.5?-1:1,plan=PHRASES[phrase];
 const obstacles=[],coins=[],signals=[],route=[];
 let lane=entryLane;
 for(let row=0;row<4;row++){
  const previous=lane,turn=plan.turns[row]*direction;
  lane+=turn;if(Math.abs(lane)>1)lane=previous-turn;
  const offset=gap*row,action=plan.actions[row];
  route.push({offset,lane,action});
  if(action!=='run')obstacles.push({lane,offset,kind:action==='jump'?'barrier':'sign'});
  const sideLanes=[-1,0,1].filter(l=>l!==lane);
  if(random()<.5)sideLanes.reverse();
  obstacles.push({lane:sideLanes[0],offset,kind:action==='run'?'bramble':random()<.5?'case':'bramble'});
  if(mode!=='easy'&&(action==='run'||mode==='hard'))obstacles.push({lane:sideLanes[1],offset,kind:action==='duck'?'barrier':action==='jump'?'sign':'case'});
  // Five letters trace the actual movement. A row's first two letters cue the lane early.
  for(let k=0;k<5;k++){
   const u=k/4,lateral=k===0?.74:k===1?.96:1;
   const height=action==='jump'?Math.sin(Math.PI*u)*1.05:action==='duck'?-Math.sin(Math.PI*u)*.50:0;
   coins.push({lane:previous+(lane-previous)*lateral,offset:offset+(u-.5)*gap*.68,height,trail:row});
  }
  if(row===1||row===3)signals.push({lane,offset,action:action==='run'?'thread':action});
 }
 return {phrase,entryLane,exitLane:lane,place:SKY_PORTS[Math.floor((wave-1)/3)%SKY_PORTS.length],route,obstacles,coins,signals,coinLane:entryLane,length:4*gap,gap};
}

export function median(values) { const v=[...values].sort((a,b)=>a-b); return v[Math.floor(v.length/2)]; }
export function poseMetrics(points) {
  if (!points || points.length < 33) return null;
  const required=[11,12,23,24,27,28];
  if(required.some(i=>!Number.isFinite(points[i].x)||!Number.isFinite(points[i].y)||(points[i].visibility??0)<.55||points[i].x<.015||points[i].x>.985||points[i].y<.015||points[i].y>.985)) return null;
  const avg=(a,b,k)=>(points[a][k]+points[b][k])/2;
  const shoulderY=avg(11,12,'y'),hipY=avg(23,24,'y'),ankleY=avg(27,28,'y');
  const wrist=(i)=>Number.isFinite(points[i]?.y)&&Number.isFinite(points[i]?.x)&&(points[i].visibility??0)>=.65&&points[i].x>.015&&points[i].x<.985&&points[i].y>.015&&points[i].y<.985?points[i].y:null;
  return {x:1-avg(23,24,'x'),shoulderOffset:avg(23,24,'x')-avg(11,12,'x'),hipY,shoulderY,ankleY,torso:hipY-shoulderY,width:Math.abs(points[11].x-points[12].x),leftWristY:wrist(15),rightWristY:wrist(16)};
}
export class MotionInterpreter {
  constructor(){this.reset();}
  reset(){this.baseline=null;this.samples=[];this.filtered=null;this.lane=0;this.jumping=false;this.ducking=false;this.lastJump=-Infinity;}
  calibrate(m,now){
    if(!m||m.torso<.07||m.ankleY-m.hipY<.12){this.samples=[];return 0;}
    this.samples.push({...m,time:now});
    if(this.samples.length>1){const first=this.samples[0];if(Math.abs(first.x-m.x)>.035||Math.abs(first.hipY-m.hipY)>.035){this.samples=[{...m,time:now}];}}
    const elapsed=now-this.samples[0].time;
    if(elapsed>=2400 && this.samples.length>=20){this.baseline={};for(const k of ['x','hipY','shoulderY','ankleY','torso','width','shoulderOffset'])this.baseline[k]=median(this.samples.map(s=>s[k]??0));return 1;}
    return Math.min(.99,elapsed/2400);
  }
  update(m,now){
    if(!m||!this.baseline)return null;
    if(!this.filtered)this.filtered={...m};else for(const k of Object.keys(m)){
      // Suppress tiny landmark jitter, but let intentional motion through in
      // its first observation instead of adding several frames of smoothing.
      if(typeof m[k]==='number'){
        const weight=Math.abs(m[k]-this.filtered[k])>this.baseline.torso*.04?.9:.45;
        this.filtered[k]=typeof this.filtered[k]==='number'?this.filtered[k]+(m[k]-this.filtered[k])*weight:m[k];
      }
      else this.filtered[k]=m[k];
    }
    const f=this.filtered,b=this.baseline,t=b.torso;
    const dx=f.x-b.x,threshold=Math.max(.045,b.width*.42),release=threshold*.55;
    if(dx>threshold)this.lane=1;else if(dx<-threshold)this.lane=-1;else if(Math.abs(dx)<release)this.lane=0;
    const hipRise=(b.hipY-f.hipY)/t,feetRise=(b.ankleY-f.ankleY)/t,shoulderDrop=(f.shoulderY-b.shoulderY)/t;
    const duck=shoulderDrop>(this.ducking?.16:.25) && hipRise<.08;
    const raised=hipRise>.12 && feetRise>.045 && !duck;
    const jump=raised&&!this.jumping&&now-this.lastJump>450;
    if(jump){this.jumping=true;this.lastJump=now;}
    if(hipRise<.06)this.jumping=false;
    this.ducking=duck;
    return {lane:this.lane,jump,duck};
  }
}

// A gesture belongs to one visible start/resume prompt. It must begin after
// the player lowers their hand, and requires continuous, confident tracking.
export class HandRaiseGesture {
  constructor(){this.reset();}
  reset(){this.armed=false;this.startedAt=null;this.lastAt=null;}
  update(metrics,now){
    const idle={triggered:false,progress:0,needsLowering:!this.armed};
    if(!metrics){this.reset();return {...idle,needsLowering:true};}
    if(this.lastAt!==null&&now-this.lastAt>300){this.reset();}
    this.lastAt=now;
    const wrists=[metrics.leftWristY,metrics.rightWristY].filter(Number.isFinite);
    if(!wrists.length){this.reset();return {...idle,needsLowering:true};}
    const threshold=metrics.shoulderY-Math.max(.035,metrics.torso*.3);
    if(!wrists.some(y=>y<threshold)){
      this.armed=true;this.startedAt=null;
      return {triggered:false,progress:0,needsLowering:false};
    }
    if(!this.armed)return {triggered:false,progress:0,needsLowering:true};
    this.startedAt??=now;
    const progress=Math.min(1,(now-this.startedAt)/600);
    if(progress===1){this.reset();return {triggered:true,progress:1,needsLowering:false};}
    return {triggered:false,progress,needsLowering:false};
  }
}
