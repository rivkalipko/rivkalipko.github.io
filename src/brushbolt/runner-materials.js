import * as THREE from './vendor/three.module.js';

// Shared 1K material maps: fine weave, worn leather and restrained skin detail.
// Textures are local; no extra per-frame work or character draw calls.
const textures=new Map();
function texture(file,color=false,repeat=1){
 const key=file+':'+repeat;if(textures.has(key))return textures.get(key);
 const map=new THREE.TextureLoader().load('./assets/runner/materials/'+file);
 map.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;map.flipY=false;
 map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.setScalar(repeat);map.anisotropy=4;
 textures.set(key,map);return map;
}
function surface(m,prefix,repeat,strength){
 m.map=texture(prefix==='terlenka'?'terlenka_diff_1k.jpg':'brown_leather_albedo_1k.jpg',true,repeat);
 m.normalMap=texture(prefix+'_nor_gl_1k.jpg',false,repeat);m.normalScale.setScalar(strength);
 m.roughnessMap=texture(prefix+'_rough_1k.jpg',false,repeat);m.metalnessMap=null;m.metalness=0;
}
export function runnerMaterial(original){
 const m=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(m,original);
 if(['scout-cloth','scout-pants','scout-trim'].includes(m.name)){
  m.color.setHex(m.name==='scout-cloth'?0xbe6944:m.name==='scout-pants'?0x344444:0x9b825d);
  m.roughness=.95;m.sheen=.45;m.sheenColor.setHex(0xbdb4a4);m.sheenRoughness=.85;
  if(typeof document!=='undefined')surface(m,'terlenka',3,.28);
 }else if(m.name==='scout-leather'){
  m.color.setHex(0xd5bea5);m.roughness=.83;m.clearcoat=.12;m.clearcoatRoughness=.65;
  if(typeof document!=='undefined')surface(m,'brown_leather',1,.32);
 }else if(m.name==='scout-skin'){
  m.color.setHex(0xb48062);m.roughness=.67;m.clearcoat=.055;m.clearcoatRoughness=.7;
  // Rest-space coordinates keep pores attached to the deforming skin. There
  // are no UV seams on the face, and fine detail fades out with distance.
  m.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 skinPoint;').replace('#include <begin_vertex>','#include <begin_vertex>\nskinPoint = position;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 skinPoint;
    float skinHash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
    float skinNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(skinHash(i),skinHash(i+vec3(1,0,0)),f.x),mix(skinHash(i+vec3(0,1,0)),skinHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(skinHash(i+vec3(0,0,1)),skinHash(i+vec3(1,0,1)),f.x),mix(skinHash(i+vec3(0,1,1)),skinHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
   `).replace('#include <color_fragment>',`#include <color_fragment>
    float skinVariation=skinNoise(skinPoint*23.)-.5;
    diffuseColor.rgb *= 1.+skinVariation*vec3(.11,.075,.055);
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float poreFade=1.-smoothstep(.002,.018,length(fwidth(skinPoint)));
    roughnessFactor=clamp(roughnessFactor+skinVariation*.08+(skinNoise(skinPoint*360.)-.5)*.16*poreFade,.45,.85);
   `);
  };
  m.customProgramCacheKey=()=> 'runner-skin-9a';
 }
 return m;
}
