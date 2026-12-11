// Lens height, setback and vertical field of view are chosen together so
// stepping back opens up the track without putting the feet under the HUD.
const lenses={
 close:[4.04,7.1,52,0],
 trail:[5.64,8.37,51,.065],
 wide:[6.99,10.12,54,.19]
};
export const views=Object.keys(lenses);

export function framing(name,aspect){
 const [height,distance,lens,extra]=lenses[views.includes(name)?name:'trail'];
 const portrait=Math.max(0,Math.min(1,(1.2-aspect)/.64));
 const fov=lens+portrait*12;
 const tangent=Math.tan(fov*Math.PI/360);
 // Protect the outer lanes on phones. Leave extra room near the camera
 // for the hands of a player who has stepped beyond a lane center.
 const setback=Math.max(distance,(4.07-.18*portrait)/(tangent*aspect)*(1+extra*portrait));
 const y=height+(setback-distance)*.28;
 const pitch=Math.atan2(y,setback)-Math.atan((.765-.25*portrait)*tangent);
 return {y,setback,fov,pitch,portrait};
}
