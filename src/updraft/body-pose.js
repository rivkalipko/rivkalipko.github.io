import {PLAYER_Z} from './rules.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
export const BODY_SEGMENTS=[
 [11,13,.115,'jacket'],[13,15,.09,'jacket'],[12,14,.115,'jacket'],[14,16,.09,'jacket'],
 [23,25,.13,'trousers'],[25,27,.10,'trousers'],[24,26,.13,'trousers'],[26,28,.10,'trousers'],
 [15,19,.09,'skin'],[16,20,.09,'skin'],[27,31,.10,'shoes'],[28,32,.10,'shoes']
];
const essential=[11,12,13,14,15,16,23,24,25,26,27,28],core=[11,12,23,24],legs=new Set([25,26,27,28]);
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const inFrame=p=>p.x>0&&p.x<1&&p.y>0&&p.y<1;
const visible=p=>finite(p)&&(p.visibility??0)>=.35&&inFrame(p);
// The model still places limbs it cannot see: the far arm and knee when the
// player turns side-on, or ankles behind the hands in a deep crouch. Only the
// torso must be seen. Legs must stay in the frame; arms may reach out of it.
const usable=(p,i)=>finite(p)&&(legs.has(i)?inFrame(p):p.x>-.25&&p.x<1.25&&p.y>-.25&&p.y<1.25);

// Screen coordinates provide body translation; relative 3D landmarks provide
// limb depth. There are no lane thresholds, gesture triggers or jump animations.
export class BodyPoseMapper{
 constructor(){this.reset();}
 reset(){this.previous=null;this.lastAt=null;this.rootX=null;}
 update(points,world,baseline,now,aspect=4/3,sensitivity=1){
  if(!baseline||!points||core.some(i=>!visible(points[i]))||essential.some(i=>!usable(points[i],i))){this.reset();return null;}
  const hipX=(points[23].x+points[24].x)/2,hipZ=((points[23].z||0)+(points[24].z||0))/2;
  const worldZ=world?.[23]&&world?.[24]?(world[23].z+world[24].z)/2:null;
  const scale=1.95/Math.max(.3,baseline.ankleY-baseline.shoulderY),localX=scale*aspect;
  const laneScale=2.55*sensitivity/Math.max(.12,baseline.width*.9);
  const shoulderX=(points[11].x+points[12].x)/2;
  // A step usually starts at the shoulders. Give a small first-frame lead,
  // measured against the calibrated stance, which vanishes as the hips catch up.
  const lean=hipX-shoulderX-(baseline.shoulderOffset??0);
  const hipTravel=1-hipX-baseline.x;
  // Continuous even when shoulders cross back over the hips. Suppress only
  // small tracking tremors, never queue or average a deliberate step.
  const lead=clamp(lean*laneScale*.46,-.46,.46);
  const target=clamp(hipTravel*laneScale+lead,-3.25,3.25);
  const delta=target-(this.rootX??target);
  const response=clamp((Math.abs(delta)-.018)/.105,0,1);
  const dt=now-this.lastAt;
  const x=this.rootX!==null&&dt>0&&dt<180?
   target-delta*(1-response*response)*Math.exp(-dt/115):target;
  this.rootX=x;
  // A hidden ankle's estimate drifts upward in a crouch, which would read as a
  // jump. Until the ankle is seen clearly again, that foot stays planted.
  const hidden=new Set([27,28].filter(i=>(points[i].visibility??0)<.5));
  const imageY=i=>hidden.has(i)?Math.max(points[i].y,baseline.ankleY):points[i].y;
  // Retain the arcade boost for real jumps. At rest, a few pixels of ankle
  // noise should not bob the entire body up and down.
  const rise=Math.max(0,(baseline.ankleY-Math.max(imageY(27),imageY(28)))*scale);
  const lift=rise*clamp((rise-.025)/.055,0,1);
  const joints={};
  for(const i of [...essential,0,7,8,19,20,31,32]){
   if(!essential.includes(i)&&(!visible(points[i])||hidden.has(i-4)))continue;
   // MediaPipe's negative Z points toward the webcam. The runner faces down
   // the track (-Z), so reaching toward the webcam must reach forward too.
   const p=points[i],depth=Number.isFinite(worldZ)&&Number.isFinite(world?.[i]?.z)?(world[i].z-worldZ)*1.3:((p.z||0)-hipZ)*localX;
   joints[i]={x:x+(hipX-p.x)*localX,y:Math.max(.06,(baseline.ankleY-imageY(i))*scale+.10+lift),z:PLAYER_Z+clamp(depth,-.7,.7)};
  }
  for(const [end,parent,anchor] of [[19,15,13],[20,16,14],[31,27,25],[32,28,26]]){
   if(!joints[end]){
    const p=joints[parent],a=joints[anchor];
    joints[end]=end>=31?{x:p.x,y:Math.max(.06,p.y-.04),z:p.z-.18}:{x:p.x+(p.x-a.x)*.24,y:p.y+(p.y-a.y)*.24,z:p.z+(p.z-a.z)*.24};
   }
  }
  const shoulders=midpoint(joints[11],joints[12]);
  joints.head=joints[7]&&joints[8]?midpoint(joints[7],joints[8]):joints[0]||{x:shoulders.x,y:shoulders.y+.3,z:shoulders.z};
  // Joint movement in the image plane stays direct. The
  // pose model already smooths its landmarks, so filtering X/Y again adds lag.
  if(this.previous&&now-this.lastAt<180)for(const [i,p] of Object.entries(joints)){
   const old=this.previous[i];if(!old)continue;
   if(Math.hypot(p.x-old.x,p.y-old.y,p.z-old.z)<.025)p.z=old.z+(p.z-old.z)*.65;
  }
  this.previous=joints;this.lastAt=now;
  return {joints,x,lift,timestamp:now};
 }
}

function bounds(points,pad){
 const box={min:{x:Infinity,y:Infinity,z:Infinity},max:{x:-Infinity,y:-Infinity,z:-Infinity}};
 for(const p of points)for(const k of ['x','y','z']){box.min[k]=Math.min(box.min[k],p[k]-pad);box.max[k]=Math.max(box.max[k],p[k]+pad);}
 return box;
}
const HEAD_RADIUS=.20,WING_BOTTOM=1.66;
export const isCrouching=pose=>!!pose&&pose.joints.head.y+HEAD_RADIUS<WING_BOTTOM;
export function bodyBoxes(pose){
 if(!pose)return [];
 const j=pose.joints,boxes=BODY_SEGMENTS.map(([a,b,r])=>bounds([j[a],j[b]],r*.85));
 boxes.push(bounds([j.head],HEAD_RADIUS));
 boxes.push(bounds([midpoint(j[11],j[12]),j.head],.08));
 // Split the torso across its width: an outstretched hand must not enlarge
 // the entire character's collision box or fill the gap under an arm.
 for(const [a,b] of [[11,23],[12,24]])boxes.push(bounds([midpoint(j[a],j[b]),j[a],j[b]],.13));
 boxes.push(bounds([midpoint(j[11],j[12]),midpoint(j[23],j[24])],.18));
 return boxes;
}
export const HURDLE_HEIGHT={barrier:.60,case:.56};
export function obstacleBoxes(kind,lane,z,previousZ=z,{length=8,height=0}={}){
 const x=lane*2.55,minZ=Math.min(z,previousZ),maxZ=Math.max(z,previousZ);
 const box=(cx,w,low,high,depth)=>({min:{x:cx-w/2,y:low+height,z:minZ-depth/2},max:{x:cx+w/2,y:high+height,z:maxZ+depth/2}});
 if(kind==='train')return [box(x,1.98,.15,3.05,length)];
 if(kind==='bramble')return [box(x,1.70,.04,2.84,1.08)];
 if(kind==='case')return [box(x,1.72,.04,HURDLE_HEIGHT.case,1.05)];
 if(kind==='barrier')return [box(x,2.12,.05,HURDLE_HEIGHT.barrier,.67)];
 // Collectibles have a small reach allowance on a fast sidestep or a late landing.
 if(kind==='coin')return [box(x,.98,.75,1.60,1.15)];
 // Posts are scenery. Ducking is judged only against the overhead panel.
 return kind==='sign'?[box(x,2.42,WING_BOTTOM,2.78,.44)]:[];
}
export const boxesIntersect=(a,b)=>['x','y','z'].every(k=>a.min[k]<=b.max[k]&&a.max[k]>=b.min[k]);
export const bodyHits=(body,obstacles)=>body.some(a=>obstacles.some(b=>boxesIntersect(a,b)));

// Intersect the time intervals in which each linear inequality is <= 0.
// This checks a moving body against moving geometry, including lateral motion.
export function contactDuringStep(planes){
 let enter=0,exit=1;
 for(const [start,end] of planes){
  if(start>0&&end>0)return false;
  if(start<=0&&end<=0)continue;
  const time=start/(start-end);
  if(start>0)enter=Math.max(enter,time);else exit=Math.min(exit,time);
  if(enter>exit)return false;
 }
 return true;
}
export function sweptBodyHits(body,previousBody,obstacles,previousObstacles){
 return body.some((b,i)=>obstacles.some((o,k)=>{
  const a=previousBody?.[i]||b,p=previousObstacles?.[k]||o;
  for(const axis of ['x','y','z']){
   if(Math.max(a.max[axis],b.max[axis])<Math.min(p.min[axis],o.min[axis])||
      Math.min(a.min[axis],b.min[axis])>Math.max(p.max[axis],o.max[axis]))return false;
  }
  const planes=[];
  for(const axis of ['x','y','z'])planes.push([a.min[axis]-p.max[axis],b.min[axis]-o.max[axis]],[p.min[axis]-a.max[axis],o.min[axis]-b.max[axis]]);
  return contactDuringStep(planes);
 }));
}

// Short, bounded prediction compensates for inference age without buffering an
// extra pose. Stops/reversals cancel it immediately; stale tracking never drifts.
export class PosePredictor{
 reset(){this.pose=null;this.velocity=null;}
 push(pose){
  const old=this.pose,dt=old?(pose.timestamp-old.timestamp)/1000:0;
  const previous=this.velocity;this.velocity=null;
  if(old&&dt>=.006&&dt<=.12&&Number.isFinite(pose.receivedAt)){
   const limit=(value,max)=>clamp(value,-max,max);
   const stable=(velocity,prior)=>prior!==undefined&&velocity*prior<0?0:velocity;
   // A small reversal is often noise. A committed cut back across the
   // course should receive the same lead as the first step.
   const dx=pose.x-old.x,root=limit(dx/dt,5);
   this.velocity={x:Math.abs(dx)<.014?0:Math.abs(dx)>.1?root:stable(root,previous?.x),joints:{}};
   for(const [key,p] of Object.entries(pose.joints)){
    const before=old.joints[key];if(!before)continue;
    const speed={};for(const axis of ['x','y','z']){
     const delta=p[axis]-before[axis]-(axis==='x'?pose.x-old.x:0);
     speed[axis]=Math.abs(delta)<.006?0:stable(limit(delta/dt,2.5),previous?.joints[key]?.[axis]);
    }
    this.velocity.joints[key]=speed;
   }
  }
  this.pose=pose;
 }
 sample(now){
  const pose=this.pose;if(!pose||!this.velocity||now-pose.timestamp>120)return pose;
  const horizon=clamp(now-pose.timestamp,0,40)/1000;
  const x=clamp(pose.x+clamp(this.velocity.x*horizon,-.16,.16),-3.25,3.25),shift=x-pose.x;
  const joints={};
  for(const [key,p] of Object.entries(pose.joints)){
   const velocity=this.velocity.joints[key];joints[key]={};
   for(const axis of ['x','y','z'])joints[key][axis]=p[axis]+(axis==='x'?shift:0)+clamp((velocity?.[axis]||0)*horizon,-.08,.08);
  }
  return {...pose,x,joints};
 }
}
