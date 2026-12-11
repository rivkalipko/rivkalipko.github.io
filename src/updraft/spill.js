import {PLAYER_Z} from './rules.js';

const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
const lerp=(a,b,t)=>a+(b-a)*t;
const land=.72;
export const spillDuration=1.36;

// Start at the actual impact pose, including an outstretched arm or a jump.
// Change only the visual rig. The tracker stays live for the next hand raise.
export function beginSpill(kind,x,pose){
 const tracked=Number.isFinite(pose.timestamp),joints={};
 for(const i of [11,12,13,14,15,16,19,20,23,24,25,26,27,28,31,32]){
  const id=tracked?i+(i%2?1:-1):i;
  joints[i]={...pose.joints[id]};
 }
 joints.head={...pose.joints.head};
 const trip=kind==='case'||kind==='barrier';
 return {x,kind,trip,joints,side:x>0?-1:1,at:0,landed:false,finished:false};
}

// A missed hurdle pitches the shoulders forward. A high hit knocks them
// back. Both resolve into a seated skid, then a little bounce and head rub.
export function spillPose(spill,time){
 const {x,side,trip,joints}=spill;
 const t=Math.max(0,time-.05);
 const catchUp=smooth(t/.22),turn=smooth((t-.04)/.68),sit=smooth((t-.19)/.53);
 const settle=smooth((t-land)/.35);
 const flight=clamp(t/land),arc=4*flight*(1-flight);
 const hop=clamp((t-land)/.23),bounce=.11*4*hop*(1-hop);
 const yaw=side*(trip?-1.98:2.13)*turn,cos=Math.cos(yaw),sin=Math.sin(yaw);
 const slide=1-(1-clamp(t/.98))**2;
 const px=x+side*(trip?.84:.59)*slide;
 const pz=PLAYER_Z+(trip?-.68:.82)*slide;
 const py=lerp(.94,.205,flight*flight)+arc*(trip?.31:.52)+bounce;
 const pitch=(trip?-.86:.63)*arc+.32*sit-.54*settle;
 const rub=.036*Math.sin(t*24)*settle;
 const lean=side*(.29*arc-.13*settle+rub*.38);
 const out={};
 function put(id,u,v,z){
  const a=joints[id],rx=px+u*cos+z*sin,rz=pz-u*sin+z*cos;
  out[id]={x:lerp(a.x,rx,catchUp),y:lerp(a.y,py+v,catchUp),z:lerp(a.z,rz,catchUp)};
 }
 const spine=(y,z)=>[y*Math.cos(pitch)-z*Math.sin(pitch),y*Math.sin(pitch)+z*Math.cos(pitch)];
 const [sy,sz]=spine(.59,0),[hy,hz]=spine(.978,-.03-.065*settle);
 put('head',lean*1.22,hy,hz);
 for(const s of [1,-1]){
  const i=s===1?0:1,lead=s===(trip?side:-side);
  put(23+i,s*.16,0,0);
  put(11+i,lean*.76+s*.29,sy,sz);
  const spread=arc*(lead?1:.77);
  const armLift=turn*(1-settle);
  const elbow=[s*(.53+.07*spread)+lean,sy-.19+.35*spread-.09*sit,sz+.19*armLift];
  const hand=[s*(.59+.2*spread)+lean,sy-.33+.75*spread,sz-.25+.25*spread];
  // Plant the far palm, and reach up with the other hand.
  const brace=smooth((t-.39)/.31);
  const lift=lead?settle:0;
  const end=(a,b,c)=>lerp(lerp(a,b,brace),c,lift);
  put(13+i,end(elbow[0],s*.441,s*.51),end(elbow[1],.245,.74),end(elbow[2],.321,-.027));
  const wx=end(hand[0],s*.53,lean+s*.312),wy=end(hand[1],-.086,hy+.024+rub),wz=end(hand[2],.385,hz+.098);
  put(15+i,wx,wy,wz);
  put(19+i,wx+s*(.069-.12*lift),wy+.1*(arc+lift)-.029,wz-.086);
  const kneeY=lerp(-.405+(lead?.49:.21)*arc,lead?.256:.148,sit);
  const kneeZ=lerp(-.14-(lead?.32:.16)*arc,lead?-.35:-.406,sit);
  const ankleY=lerp(-.825+(lead?.55:.14)*arc,-.089,sit);
  const ankleZ=lerp((lead?-.54:.37)*arc,lead?-.626:-.782,sit);
  put(25+i,s*.239,kneeY,kneeZ);
  put(27+i,s*.276,ankleY,ankleZ);
  put(31+i,s*.276,ankleY+.136*sit,ankleZ-.2);
 }
 return {joints:out,fall:t>.23,x:lerp(x,px,catchUp),z:lerp(PLAYER_Z,pz,catchUp),lift:arc*.42+bounce};
}

export function spillCamera(camera,spill,portrait){
 const t=smooth((spill.at-.04)/.89);
 if(!t)return;
 const {x,z}=spill.pose;
 // Push in from the open part of the track, never through a neighboring stack.
 const zoom=1+portrait*.39;
 camera.position.lerp({x:x+spill.side*1.45*zoom,y:2.62*zoom,z:z+4.45*zoom},t);
 const target=camera.getWorldDirection(spill.forward);
 target.multiplyScalar(4.9*zoom).add(camera.position).lerp({x,y:.98,z},t);
 camera.lookAt(target);
 camera.rotateZ(.036*spill.side*Math.sin(t*Math.PI));
}
