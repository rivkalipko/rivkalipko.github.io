import {stridePose} from './gait.js';
// The keyboard runner's pose uses the same joints as camera tracking.
export function runningPose(x,y,z,phase,duck,jump){
 const j={},stride=jump||duck?0:Math.cos(phase);
 const tuck=jump?Math.min(1,jump/.8):0;
 const bounce=jump||duck?0:.024*Math.cos(phase*2);
 const put=(i,xx,yy,zz=0)=>j[i]={x:x+xx,y:y+yy,z:z+zz};
 for(const side of [-1,1]){
  const left=side===1,shoulder=left?11:12,hip=left?23:24,knee=left?25:26,ankle=left?27:28,elbow=left?13:14,wrist=left?15:16,hand=left?19:20,toe=left?31:32,step=stride*side;
  put(shoulder,side*.29,duck?.95:1.55+bounce,duck?-.2:-.065-step*.032);put(hip,side*.16,duck?.63:.96+bounce,duck?.12:step*.023);
  put(knee,side*.17,duck?.39:.53+tuck*(.22+.05*side),jump?-.16-tuck*.18:duck?-.22:-.07);put(ankle,side*.17,.12+tuck*(.25+.05*side),jump?.08+tuck*.13:0);
  put(elbow,side*.37,duck?.72:1.26+bounce+tuck*.14,duck?-.26:.06-step*.22-tuck*.14);put(wrist,side*.32,duck?.66:1.27+bounce+step*.075+tuck*.27,duck?-.45:-.18-step*.24-tuck*.16);put(hand,side*.31,duck?.62:1.29+bounce+step*.075+tuck*.27,duck?-.53:-.26-step*.24-tuck*.16);
  put(toe,side*.17,j[ankle].y-y-.025,j[ankle].z-z-.21);
 }
 put('head',0,duck?1.2:1.96+bounce*.65,duck?-.29:-.08);put(0,0,j.head.y-y-.02,j.head.z-z-.2);put(7,.17,j.head.y-y,0);put(8,-.17,j.head.y-y,0);
 const pose={joints:j,x,lift:jump};
 return duck||jump?pose:stridePose(pose,phase);
}
