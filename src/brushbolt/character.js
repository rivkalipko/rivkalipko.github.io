import * as THREE from './vendor/three.module.js';
import {stridePose} from './gait.js';
export function torsoGeometry(){
 const points=[[0,-.5],[.34,-.5],[.41,-.44],[.43,-.22],[.5,.22],[.47,.38],[.32,.49],[0,.5]].map(([x,y])=>new THREE.Vector2(x,y));
 return new THREE.LatheGeometry(points,20);
}
export function fabricMaterial(color){
 const mat=new THREE.MeshStandardMaterial({color,roughness:.94});
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 clothUV;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nclothUV=uv;');
  shader.fragmentShader='varying vec2 clothUV;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat weave=sin(clothUV.x*260.0)*sin(clothUV.y*340.0);float folds=sin(clothUV.y*35.0+sin(clothUV.x*10.0))*0.035;diffuseColor.rgb*=.97+weave*.025+folds;');
 };mat.customProgramCacheKey=()=> 'runner-fabric';return mat;
}
export function detailMesh(parent,geometry,material,position,scale){const m=new THREE.Mesh(geometry,material);m.position.set(...position);m.scale.set(...scale);m.castShadow=true;parent.add(m);return m;}
export function headDetails(head,sphere,skin){
 const hairMat=new THREE.MeshStandardMaterial({color:0x29231f,roughness:.98}),eye=new THREE.MeshStandardMaterial({color:0x252728,roughness:.45}),lip=new THREE.MeshStandardMaterial({color:0x925e49,roughness:.85});
 detailMesh(head,sphere,skin,[0,-.08,-.92],[.15,.20,.22]);
 for(const side of [-1,1]){
  detailMesh(head,sphere,skin,[side*.94,-.06,.02],[.15,.24,.15]);
  detailMesh(head,sphere,eye,[side*.36,.10,-.90],[.09,.065,.06]);
  const brow=detailMesh(head,sphere,hairMat,[side*.36,.26,-.89],[.21,.045,.045]);brow.rotation.z=side*.12;
 }
 detailMesh(head,sphere,lip,[0,-.40,-.84],[.22,.035,.04]);
 return hairMat;
}
export function makeSneaker(sphere,white,trim){
 const group=new THREE.Group(),sole=new THREE.MeshStandardMaterial({color:0xeee7d7,roughness:.82}),dark=new THREE.MeshStandardMaterial({color:0x34433f,roughness:.9});
 detailMesh(group,sphere,white,[0,.055,-.04],[.105,.085,.20]);
 detailMesh(group,sphere,sole,[0,0,-.04],[.115,.035,.21]);
 detailMesh(group,sphere,dark,[0,.092,.09],[.09,.055,.055]);
 for(let i=0;i<3;i++)detailMesh(group,sphere,trim,[0,.128,-.015-i*.038],[.075,.009,.008]);
 return group;
}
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
