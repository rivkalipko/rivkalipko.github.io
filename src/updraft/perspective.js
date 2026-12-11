// The middle stops match the original three lenses. A single position
// drives height, setback and field of view so the feet stay anchored.
const stops=[
 // height, setback, field of view, extra space on narrow screens
 [3.8,4.22,55.5,0],
 [4.04,7.1,52,0],
 [5.64,8.37,51,.065],
 [6.99,10.12,54,.19],
 [10.55,14.75,58,.57]
];
export const defaultDistance=50;
const legacy={close:25,trail:defaultDistance,wide:75};
export function cameraDistance(value){
 if(Object.hasOwn(legacy,value))return legacy[value];
 if(typeof value==='string'&&value.trim()!=='')value=Number(value);
 return Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):defaultDistance;
}

// V moves to the next landmark, including both ends of the slider.
export function nextDistance(value){
 return value>=100?0:25*(Math.floor(value/25)+1);
}

export function framing(value,aspect){
 const step=cameraDistance(value)/25;
 const i=Math.min(stops.length-2,Math.floor(step));
 const portrait=Math.max(0,Math.min(1,(1.2-aspect)/.64));
 // Fit each endpoint to the screen before interpolating. Clamping the
 // final distance instead creates a dead zone on tablets and phones.
 function fit(index){
  const [height,distance,lens,extra]=stops[index];
  const fov=lens+portrait*12;
  const tangent=Math.tan(fov*Math.PI/360);
  const margin=index===0?3.90:(4.07-.18*portrait)*(1+extra*portrait);
  const span=Math.max(distance*tangent,margin/aspect);
  const y=height+(span/tangent-distance)*(index===0?.08:.28);
  return {y,span,fov};
 }
 const a=fit(i),b=fit(i+1);
 const mix=(a,b)=>a+(b-a)*(step-i);
 const y=mix(a.y,b.y),fov=mix(a.fov,b.fov);
 const tangent=Math.tan(fov*Math.PI/360);
 const setback=mix(a.span,b.span)/tangent;
 // At the closest end leave extra headroom to see the next jump.
 const footLine=.765-.25*portrait+.024*Math.max(0,1-step);
 const pitch=Math.atan2(y,setback)-Math.atan(footLine*tangent);
 return {y,setback,fov,pitch,portrait};
}
