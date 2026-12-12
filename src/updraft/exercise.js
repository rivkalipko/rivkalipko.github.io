import {isCrouching} from './body-pose.js';

export const WORKOUT_SECONDS=180;
export const poundsPerKg=2.20462262;

// Gross energy during movement, using the 2024 Adult Compendium's
// whole-body motion games (22240, 22280, 22320). Effort is self-reported.
// https://pacompendium.com/video-games/
export function exerciseSettings(saved){
 const {kg,unit,met,sensitivity}=saved||{};
 return {
  kg:Number.isFinite(kg)&&kg>=20&&kg<=350?kg:70,
  unit:unit==='lb'?'lb':'kg',
  met:[4,5,7.5].includes(met)?met:4,
  sensitivity:Number.isInteger(sensitivity)&&sensitivity>=65&&sensitivity<=150?sensitivity:100
 };
}

function moving(a,b){
 if(Math.abs(a.x-b.x)>.29||Math.abs(a.lift-b.lift)>.10)return true;
 // Compare to an anchor, not just to the preceding frame. Slow squats and
 // marching in place still count at high frame rates. Ignore noisy depth.
 for(const id of ['head',23,24,25,26,27,28,15,16]){
  const p=a.joints[id],q=b.joints[id];
  const threshold=(id===15||id===16) ? .26 : .15;
  if(Math.hypot((p.x-a.x)-(q.x-b.x),p.y-q.y)>threshold)return true;
 }
 return false;
}

export class Exercise{
 constructor(session={kcal:0}){
  this.session=session;
  this.seconds=0;this.kcal=0;this.jumps=0;this.ducks=0;this.steps=0;
  this.suspend();
 }
 suspend(){
  this.last=null;this.anchor=null;this.until=0;
  this.air=false;this.low=false;this.side=0;
 }
 sample(pose,{kg,met}){
  // Only consume fresh camera frames. Neither the render loop, predictive
  // extrapolation nor the courier's animated stride can earn calories.
  const now=pose.timestamp;
  if(!Number.isFinite(now)||this.last!==null&&now<=this.last)return;
  if(this.last===null||now-this.last>250){
   this.suspend();
   this.last=now;this.anchor=pose;
   this.air=pose.lift>.1;this.low=isCrouching(pose);
   this.side=Math.abs(pose.x)>1.3?Math.sign(pose.x):0;
   return;
  }
  // Bridge brief gaps between steps, but don't count standing indefinitely.
  if(moving(pose,this.anchor)){
   this.until=now+1250;
   this.anchor=pose;
  }else if(now-this.anchor.timestamp>600)this.anchor=pose;
  const seconds=Math.max(0,Math.min(now,this.until)-this.last)/1000;
  this.seconds+=seconds;
  const kcal=seconds*met*kg/3600;
  this.kcal+=kcal;
  this.session.kcal+=kcal;
  this.last=now;

  // Separate enter/leave thresholds keep a held pose or jitter near a
  // threshold from generating a string of repetitions.
  if(!this.air&&pose.lift>.14&&!this.low){this.jumps++;this.air=true;}
  if(pose.lift<.055)this.air=false;
  if(!this.low&&isCrouching(pose)&&!this.air){this.ducks++;this.low=true;}
  if(pose.joints.head.y>1.65)this.low=false;
  if(Math.abs(pose.x)<.85)this.side=0;
  if(Math.abs(pose.x)>1.7&&Math.sign(pose.x)!==this.side){
   this.steps++;this.side=Math.sign(pose.x);
  }
 }
}
