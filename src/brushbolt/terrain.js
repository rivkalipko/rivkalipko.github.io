import {PLAYER_Z,TRAIN_HEIGHT,LANE_WIDTH} from './rules.js';
import {contactDuringStep} from './body-pose.js';

// A train is a solid obstacle at street level and a platform when approached
// from its ramp or from above. The ramp belongs to the moving train.
export function trainSurface(train,x,z=PLAYER_Z){
 if(train.kind!=='train'||Math.abs(x-train.lane*LANE_WIDTH)>1.08)return null;
 const relative=z-train.mesh.position.z,half=train.depth/2;
 if(relative>=-half&&relative<=half)return {height:TRAIN_HEIGHT,type:'roof',train};
 if(train.ramp&&relative>half&&relative<=half+train.ramp)
  return {height:TRAIN_HEIGHT*(1-(relative-half)/train.ramp),type:'ramp',train};
 return null;
}

export class SurfaceFollower{
 constructor(){this.reset();}
 reset(){this.y=0;this.velocity=0;this.support=null;this.lastLift=0;this.departing=null;this.clearance=0;this.transfer=null;}
 update(trains,x,lift,dt,speed){
  const before=this.y,previousFeet=before+this.lastLift;this.clearance=Math.max(0,this.clearance-dt);
  const candidates=trains.map(train=>{
   const surface=trainSurface(train,x);if(surface)return surface;
   // The tracked toes can reach 0.7 m ahead of the hips, plus their padding.
   // Admit that footprint at the ground-level tip before testing its solid
   // wedge. This does not raise the body or admit a high ramp side entry.
   const tip=train.mesh.position.z+train.depth/2+(train.ramp||0);
   if(train.ramp&&Math.abs(x-train.lane*LANE_WIDTH)<=1.08&&PLAYER_Z>tip&&PLAYER_Z-tip<=.85)
    return {height:0,type:'ramp',train};
   return null;
  }).filter(Boolean);
  const current=candidates.find(surface=>surface.train===this.support);
  if(current){this.transfer=null;this.y=current.height;this.velocity=0;this.lastLift=lift;return current;}
  // Feet can span the small lateral gap between overlapping train roofs. Keep
  // their height continuous without snapping the tracked hips into a lane.
  const source=this.support;this.transfer=null;
  if(source&&before>=TRAIN_HEIGHT-.09){
   const roof=trainSurface(source,source.lane*LANE_WIDTH);
   if(roof?.type==='roof'){
    const destination=trains.find(train=>{
     if(Math.abs(train.lane-source.lane)!==1)return false;
     const target=trainSurface(train,train.lane*LANE_WIDTH);
     const a=source.lane*LANE_WIDTH,b=train.lane*LANE_WIDTH;
     return target?.type==='roof'&&x>=Math.min(a,b)&&x<=Math.max(a,b);
    });
    if(destination){
     this.transfer={from:source,to:destination};this.y=TRAIN_HEIGHT;this.velocity=0;this.lastLift=lift;
     const target=trainSurface(destination,x);
     if(target?.type==='roof'){this.departing=source;this.clearance=.24;this.support=destination;}
     return {height:TRAIN_HEIGHT,type:'transfer',train:destination};
    }
   }
  }
  // A heel or trailing limb can still overlap the edge on the first frame
  // after the hips leave a roof. Briefly allow clearance of that platform only.
  if(this.support){this.departing=this.support;this.clearance=.24;}
  this.support=null;
  this.velocity-=22*dt;this.y=Math.max(0,this.y+this.velocity*dt);
  let landing=null;
  for(const surface of candidates){
   const rise=surface.type==='ramp'?speed*surface.train.travelFactor*dt*TRAIN_HEIGHT/surface.train.ramp:0;
   const canEnterRamp=surface.type==='ramp'&&surface.height<=before+.14+rise;
   const canLand=previousFeet>=surface.height-.08&&this.y+lift<=surface.height+.16&&lift<=this.lastLift+.01;
   if((canEnterRamp||canLand)&&(!landing||surface.height>landing.height))landing=surface;
  }
  if(landing){this.y=landing.height;this.velocity=0;this.support=landing.train;}
  if(this.y===0)this.velocity=0;
  this.lastLift=lift;return landing;
 }
}

export function elevatedPose(pose,height){
 if(!height)return pose;
 return {...pose,joints:Object.fromEntries(Object.entries(pose.joints).map(([key,p])=>[key,{...p,y:p.y+height}]))};
}

// The rendered ramp is a solid triangular prism, not a tall rectangular box.
// Sweep its volume through the whole vehicle step so dropped frames cannot
// teleport it past the body. Testing the plane avoids invisible stair steps.
export function bodyHitsRamp(body,train,previousBody){
 if(!train.ramp)return false;
 const z=train.mesh.position.z,previous=train.previousZ??z,half=train.depth/2;
 const x=train.lane*LANE_WIDTH,slope=TRAIN_HEIGHT/train.ramp;
 return body.some((box,i)=>{
  const old=previousBody?.[i]||box;
  const planes=(b,center)=>[b.min.x-x-1.09,x-1.09-b.max.x,center+half-b.max.z,b.min.z-center-half-train.ramp,-b.max.y,b.min.y-TRAIN_HEIGHT+.015,b.min.y+.015-slope*(center+half+train.ramp-b.min.z)];
  const start=planes(old,previous),end=planes(box,z);
  return contactDuringStep(start.map((value,k)=>[value,end[k]]));
 });
}
