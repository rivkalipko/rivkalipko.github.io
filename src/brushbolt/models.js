import * as THREE from './vendor/three.module.js';
const geometries=new Map(),materials=new Map();
function roundGeometry(w,h,d,r=.08){
 const key=[w,h,d,r].join(':');if(geometries.has(key))return geometries.get(key);
 const x=w/2,y=h/2,shape=new THREE.Shape();r=Math.min(r,x*.8,y*.8);
 shape.moveTo(-x+r,-y);shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r);shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r);shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y);
 const bevel=Math.min(.035,d*.15),geometry=new THREE.ExtrudeGeometry(shape,{depth:d-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,steps:1,curveSegments:5});geometry.translate(0,0,-(d-2*bevel)/2);geometry.userData.shared=true;geometries.set(key,geometry);return geometry;
}
function material(color,type='paint'){
 const key=`${color}:${type}`;if(!materials.has(key))materials.set(key,new THREE.MeshPhysicalMaterial({color,metalness:type==='glass'?.55:type==='rubber'?0:.55,roughness:type==='glass'?.12:type==='rubber'?.94:.3,clearcoat:type==='rubber'?0:1,clearcoatRoughness:.17,emissive:type==='light'?color:0,emissiveIntensity:type==='light'?2:0}));const m=materials.get(key);m.userData.batchKey='train:'+type;return m;
}
export function roundedPart(parent,w,h,d,color,x,y,z,r=.08,type='paint'){
 const mesh=new THREE.Mesh(roundGeometry(w,h,d,r),material(color,type));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
export function buildTrain(game,group,options){
 const depth=options.length||8,cars=Math.ceil(depth/10),carLength=depth/cars,front=depth/2,wheels=[];
 const paint=options.ramp||options.convoy?0xb6c4cc:0x8aa5b5,accent=options.ramp||options.convoy?0xbf9045:0x225a68;
 const part=(w,h,d,c,x,y,z,r,type)=>roundedPart(group,w,h,d,c,x,y,z,r,type);
 for(let car=0;car<cars;car++){
  const center=-front+(car+.5)*carLength;
  part(1.88,2.29,carLength-.28,paint,0,1.58,center,.23);
  part(1.94,.18,carLength-.23,0xbfcbd0,0,2.925,center,.07);
  part(1.76,.26,carLength-.48,0x252e34,0,.37,center,.08,'rubber');
  game.box(1.9,.12,carLength-.33,accent,0,1.28,center,group);
  for(const side of [-1,1]){
   for(let i=0;i<4;i++){
    const zz=center+(i-1.5)*carLength/5;
    part(.025,.78,carLength/5-.25,0x101f2a,side*.963,2.05,zz,.05,'glass');
    game.box(.032,.055,carLength/5-.25,0xc3ced0,side*.978,1.63,zz,group);
   }
   part(.04,1.63,.77,0xbcc7cc,side*.966,1.36,center,.05);
   part(.048,.56,.56,0x152b35,side*.995,1.87,center,.035,'glass');
   game.box(.052,1.55,.022,0x465761,side*.995,1.36,center,group);
   game.box(.054,.05,.12,0x1b3038,side*1.001,1.25,center-.14,group);
   for(const axle of [-1,1]){
    const wheel=new THREE.Group();wheel.position.set(side*.8,.28,center+axle*(carLength/2-1.1));
    const disc=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,.18,20),material(0x253038,'rubber'));disc.rotation.z=Math.PI/2;wheel.add(disc);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.19,16),material(0x647582));hub.rotation.z=Math.PI/2;wheel.add(hub);
    game.box(.2,.37,.045,0x536575,0,0,0,wheel);group.add(wheel);wheels.push(wheel);
   }
   // Thin roof-edge strips read as a continuous stepping surface.
   game.box(.025,.012,carLength-.3,options.convoy?0xf2d481:0x8fa2ac,side*.92,3.047,center,group);
  }
  for(const side of [-1,1])game.box(.35,.012,carLength-.7,0x91a4af,side*.51,3.027,center,group);
  if(car<cars-1){const zz=center+carLength/2;part(1.55,1.82,.24,0x38424a,0,1.49,zz,.08,'rubber');for(let j=-2;j<=2;j++)game.box(1.57,.025,.025,0x6d7a81,0,1+j*.25,zz+.13,group);}
 }
 const cab=part(1.54,.79,.065,0x102431,0,2.04,front-.1,.16,'glass');cab.rotation.x=-.10;
 game.box(.04,.77,.08,0x6e8a97,0,2.04,front-.07,group);
 const wiper=game.box(.018,.38,.016,0x162027,.3,1.86,front-.02,group);wiper.rotation.z=-.6;
 part(.62,.19,.07,0xf3d995,0,2.64,front-.07,.045,'light');
 for(const side of [-1,1]){part(.24,.15,.09,options.ramp?0xce4336:0xfff0c4,side*.65,1.06,front-.02,.055,'light');part(.15,.10,.10,0x465967,side*.71,.60,front-.02,.03);}
 part(.66,.15,.24,0x25323b,0,.53,front+.01,.05,'rubber');
 // All wheels in a train share three draws. Only the visible spokes need
 // per-frame transforms; the round tyres and hubs are rotationally symmetric.
 for(let part=0;part<3;part++){
  const first=wheels[0].children[part],batch=new THREE.InstancedMesh(first.geometry,first.material,wheels.length);
  batch.castShadow=true;batch.receiveShadow=true;batch.frustumCulled=false;
  wheels.forEach((wheel,i)=>{wheel.updateMatrix();const mesh=wheel.children[part];mesh.updateMatrix();const matrix=new THREE.Matrix4().multiplyMatrices(wheel.matrix,mesh.matrix);batch.setMatrixAt(i,matrix);
   if(part===2){wheel.spokeBatch=batch;wheel.spokeIndex=i;wheel.spokeMatrix=matrix;wheel.spokeLocal=mesh.matrix.clone();}
  });if(part===2)batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(batch);
 }
 for(let i=0;i<wheels.length;i++){const wheel=wheels[i];if(i>0)for(const mesh of wheel.children){if(mesh.geometry!==game.boxGeometry)mesh.geometry.dispose();}wheel.clear();}
 if(options.ramp)game.buildRamp(group,front,options.ramp);
 return {depth,wheels};
}
