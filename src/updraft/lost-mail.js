import * as T from './vendor/three.module.js';
import {PLAYER_Z} from './rules.js';
import {random} from './look.js';

const tau=Math.PI*2;

// Decorative only. Reuse the actual envelopes without touching the course,
// inventory or streak, and submit the whole spill in one instanced draw.
export class LostMail{
 constructor(scene,letters){
  const {geometry,material}=letters.core;
  this.mail=new T.InstancedMesh(geometry,material,8);
  this.mail.frustumCulled=false;this.mail.castShadow=true;
  this.mail.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const rng=random(58924);
  this.sheets=Array.from({length:8},(_,i)=>({
   a:i*tau/8+.38,reach:1.15+1.26*rng(),velocity:2.7+3.74*rng(),spin:(i%2?1:-1)*(.74+rng()),delay:rng()*.087
  }));
  const star=new T.Shape();
  for(let i=0;i<10;i++){
   const a=i*tau/10,r=i%2?.062:.133;
   if(i===0)star.moveTo(0,r);else star.lineTo(r*Math.sin(a),r*Math.cos(a));
  }
  star.closePath();
  const gold=new T.ExtrudeGeometry(star,{depth:.032,bevelSegments:2,bevelThickness:.014,bevelSize:.009});
  this.stars=new T.InstancedMesh(gold,new T.MeshLambertMaterial({color:'#ffca16',emissive:'#cc7505'}),3);
  this.stars.frustumCulled=false;
  this.dummy=new T.Object3D();
  scene.add(this.mail,this.stars);
  this.clear();
 }
 clear(){this.mail.visible=this.stars.visible=false;}
 show(spill,camera){
  const {side,x,pose,at}=spill,obj=this.dummy;
  this.mail.visible=true;
  this.sheets.forEach(({a,reach,velocity,spin,delay},i)=>{
   const t=Math.max(0,at-.043-delay);
   const start=1.08+Math.min(1,Math.max(0,spill.joints[23].y-1));
   const touchdown=(velocity+Math.sqrt(velocity**2+32*start))/16;
   const dt=Math.min(t,touchdown),air=dt/touchdown;
   const w=1-(1-air)**2;
   const h=Math.max(.056,start+velocity*dt-8*dt*dt);
   const lay=T.MathUtils.smoothstep(air,.69,1);
   obj.position.set(
    T.MathUtils.clamp(x+.15+w*(side*.47+Math.sin(a)*reach),-4.04,4.04),
    h+.076*Math.sin(air*Math.PI*3)**2,
    PLAYER_Z+.29+w*(.24+Math.cos(a)*reach));
   obj.rotation.set(
    T.MathUtils.lerp(.55*Math.sin(air*tau*spin),-Math.PI*.5,lay),
    (1-lay)*Math.sin(air*8*spin)*1.26,
    a*.63+air*spin*2.9,'YXZ');
   obj.scale.setScalar(.64*T.MathUtils.smoothstep(t,0,.092));
   obj.updateMatrix();this.mail.setMatrixAt(i,obj.matrix);
  });
  this.mail.instanceMatrix.needsUpdate=true;
  const head=pose.joints.head;
  this.stars.visible=at>.68;
  if(this.stars.visible){
   for(let i=0;i<3;i++){
    const angle=tau*i/3+at*5.7;
    obj.position.set(head.x+Math.cos(angle)*.48,head.y+.47+.05*Math.sin(angle*2),head.z+Math.sin(angle)*.43);
    obj.quaternion.copy(camera.quaternion);
    obj.rotateZ(angle*.73);
    obj.scale.setScalar(T.MathUtils.smoothstep(at,.68,.87)*(.87+.18*Math.sin(angle*2)));
    obj.updateMatrix();this.stars.setMatrixAt(i,obj.matrix);
   }
   this.stars.instanceMatrix.needsUpdate=true;
  }
 }
}
