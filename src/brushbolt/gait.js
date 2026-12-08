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
export function stridePose(pose,phase){
 if(!pose||pose.lift>=.18)return pose;
 const j={...pose.joints};
 for(const [hip,knee,ankle,toe,offset] of [[23,25,27,31,0],[24,26,28,32,Math.PI]]){
  const h=j[hip],k=j[knee],a=j[ankle],t=j[toe];
  const weight=clamp((h.y-a.y-.32)/.40,0,1)*clamp(1-(pose.lift||0)/.18,0,1);
  if(!weight)continue;
  const sample=strideSample(phase+offset);
  const foot={...a,y:a.y+sample.lift*weight,z:a.z+sample.depth*weight};
  // Solve the knee in the forward/vertical plane, leaving its tracked X intact.
  const upper=clamp(Math.hypot(h.y-k.y,h.z-k.z),.22,.70);
  const lower=clamp(Math.hypot(k.y-a.y,k.z-a.z),.22,.70);
  const dz=foot.z-h.z,reach=(upper+lower)*.985;
  foot.y=Math.max(foot.y,h.y-Math.sqrt(Math.max(.01,reach*reach-dz*dz)));
  const dy=foot.y-h.y,d=Math.max(.001,Math.hypot(dy,dz));
  const along=(upper*upper-lower*lower+d*d)/(2*d),bend=Math.sqrt(Math.max(0,upper*upper-along*along));
  j[knee]={...k,y:h.y+dy*along/d-dz*bend/d,z:h.z+dz*along/d+dy*bend/d};
  j[ankle]=foot;
  j[toe]={...t,y:Math.max(.025, foot.y+(t.y-a.y)+Math.sin(sample.pitch)*.21*weight),z:foot.z+(t.z-a.z)};
 }
 return {...pose,joints:j};
}

export function strideRate(speed){return clamp(7.25+speed*.073,8.2,10.6);}
