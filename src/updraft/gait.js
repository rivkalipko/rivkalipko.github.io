const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// One cycle, starting at foot strike. Lateral treadmill film S3 and rear film S4
// (doi:10.1371/journal.pone.0115637) informed these authored ankle poses.
// Values: phase, fore/aft (+behind), lift, toe pitch. Cubic interpolation
// retains continuous velocity across contact, loading, toe-off and recovery.
const strideKeys = [
 [0, -.31, .015, .16], [.14, -.07, 0, 0], [.33, .32, .045, -.34],
 [.48, .43, .32, -.48], [.62, .18, .40, -.29], [.8, -.22, .19, .05],
 [.93, -.36, .045, .18], [1, -.31, .015, .16]
];
function strideSample(phase) {
 const position = phase / (2 * Math.PI) + .48;
 const cycle = position - Math.floor(position);
 const end = strideKeys.findIndex(key => key[0] > cycle);
 const a = strideKeys[end - 1], b = strideKeys[end];
 const prev = strideKeys[end === 1 ? 6 : end - 2], next = strideKeys[end === 7 ? 1 : end + 1];
 const span = b[0] - a[0], t = (cycle - a[0]) / span;
 const interpolate = col => {
  const m = (b[col] - prev[col]) * span / (b[0] - prev[0] + (end === 1 ? 1 : 0));
  const n = (next[col] - a[col]) * span / (next[0] - a[0] + (end === 7 ? 1 : 0));
  return a[col] * (1 + 2*t) * (1-t)**2 + m*t*(1-t)**2 + b[col]*t*t*(3-2*t) + n*t*t*(t-1);
 };
 return {depth:interpolate(1), lift:Math.max(0,interpolate(2)), pitch:interpolate(3)};
}

// Keep every tracked X coordinate and the entire upper body. Only the visual
// leg cycle is synthesized; gameplay always uses the unmodified camera pose.
export function stridePose(pose,phase,tracked=false){
 if(!pose||(!tracked&&pose.lift>=.18))return pose;
 const air=ease((pose.lift||0)/.23);
 const j={...pose.joints};
 for(const [hip,knee,ankle,toe,offset] of [[23,25,27,31,0],[24,26,28,32,Math.PI]]){
  const h=j[hip],k=j[knee],a=j[ankle],t=j[toe];
  const extension=clamp((h.y-a.y-.32)/.40,0,1);
  const weight=tracked?extension:extension*clamp(1-(pose.lift||0)/.18,0,1);
  if(!weight)continue;
  const sample=strideSample(phase+offset);
  // Fold straight legs into a soft tuck at takeoff. A player already
  // bending their knees needs very little help.
  const tuck=tracked?air*ease((h.y-a.y-.68)/.34):0;
  const run=tracked?1-air:1;
  const foot={...a,y:a.y+sample.lift*weight*run+.17*tuck,z:a.z+sample.depth*weight*run+.14*tuck};
  // Solve the knee in the forward/vertical plane, leaving its tracked X intact.
  const upper=clamp(Math.hypot(h.y-k.y,h.z-k.z),.22,.70);
  const lower=clamp(Math.hypot(k.y-a.y,k.z-a.z),.22,.70);
  const dz=foot.z-h.z,reach=(upper+lower)*.985;
  foot.y+=Math.max(0,h.y-Math.sqrt(Math.max(.01,reach*reach-dz*dz))-foot.y)*(tracked?weight*run+tuck:1);
  const dy=foot.y-h.y,d=Math.max(.001,Math.hypot(dy,dz));
  const along=(upper*upper-lower*lower+d*d)/(2*d),bend=Math.sqrt(Math.max(0,upper*upper-along*along));
  const bendMix=tracked?weight*run+tuck:1;
  j[knee]={...k,y:k.y+(h.y+dy*along/d-dz*bend/d-k.y)*bendMix,z:k.z+(h.z+dz*along/d+dy*bend/d-k.z)*bendMix};
  j[ankle]=foot;
  j[toe]={...t,y:Math.max(.025, foot.y+(t.y-a.y)+Math.sin(sample.pitch)*.21*weight*run-.06*tuck),z:foot.z+(t.z-a.z)};
 }
 return {...pose,joints:j};
}

export function strideRate(speed){return clamp(7.25+speed*.073,8.2,10.6);}

function ease(t){t=clamp(t,0,1);return t*t*(3-2*t);}

// Camera-only, render-only motion. Each arm yields independently when the
// player reaches in any direction. Hit tests always use the tracked pose.
export function cameraStride(pose,phase,turn=0){
 const animated=stridePose(pose,phase,true);
 const j=animated.joints;
 const tall=ease((pose.joints.head.y-Math.min(pose.joints[27].y,pose.joints[28].y)-1.38)/.60);
 const air=ease(pose.lift/.23);
 const stride=tall*(1-air),bob=.032*Math.cos(phase*2+.65)*stride;
 const lean=.115*clamp(turn,-1,1)*tall;
 for(const i of [23,24])j[i]={...j[i],y:j[i].y+bob*.7};
 j.head={...j.head,x:j.head.x+lean,y:j.head.y+bob*.55,z:j.head.z-.085*stride};
 for(const [s,e,w,f,side] of [[11,13,15,19,-1],[12,14,16,20,1]]){
  const shoulder=j[s],wrist=j[w];
  const forward=-side*Math.cos(phase+.12);
  const relaxed=tall*ease((shoulder.y-wrist.y-.38)/.47)*
   (1-ease((Math.abs(wrist.x-shoulder.x)-.23)/.30))*
   (1-ease((Math.abs(wrist.z-shoulder.z)-.18)/.26));
  j[s]={x:shoulder.x+lean*.7,y:shoulder.y+bob,z:shoulder.z-(.07+.052*forward)*stride};
  if(!relaxed)continue;
  const pump=forward*(1-air);
  const length=clamp((shoulder.y-wrist.y)*.39,.30,.43);
  const elbowAngle=.37-.71*pump-.26*air;
  const forearmAngle=elbowAngle-1.32-.15*air;
  const elbow={x:j[s].x+side*.09,y:j[s].y-length*Math.cos(elbowAngle),z:j[s].z+length*Math.sin(elbowAngle)};
  const hand={x:elbow.x-side*.055,y:elbow.y-length*Math.cos(forearmAngle),z:elbow.z+length*Math.sin(forearmAngle)};
  const tip={x:hand.x-side*.022,y:hand.y-.13*Math.cos(forearmAngle),z:hand.z+.13*Math.sin(forearmAngle)};
  for(const [id,target] of [[e,elbow],[w,hand],[f,tip]]){
   const p=j[id];
   j[id]={x:p.x+(target.x-p.x)*relaxed,y:p.y+(target.y-p.y)*relaxed,z:p.z+(target.z-p.z)*relaxed};
  }
 }
 return animated;
}
