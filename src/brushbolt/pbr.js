import * as THREE from './vendor/three.module.js';
let library;
export function pbrTextures(kind){
 if(typeof document==='undefined')return null;
 const material=kind==='brick'||kind==='brickwall'?'red_brick_03':['wall','paving','concrete','asphalt'].includes(kind)?'concrete_floor_worn_001':kind==='ballast'?'gravel_stones':null;
 if(!material)return null;
 library??=new Map();if(library.has(material))return library.get(material);
 const loader=new THREE.TextureLoader();
 const read=(suffix,color=false)=>{const texture=loader.load(`./assets/materials/${material}_${suffix}_1k.jpg`);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;if(color)texture.colorSpace=THREE.SRGBColorSpace;return texture;};
 const set={map:read('diff',true),normalMap:read('nor_gl'),roughnessMap:read('rough'),scale:material==='red_brick_03'?1:material==='gravel_stones'?.5:1/3};library.set(material,set);return set;
}
export function mappedSurface(shader,maps){
 if(!maps)return;
 shader.vertexShader='varying vec2 vPbrUv;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`vPbrUv=(abs(normal.y)>.5?vSurface.xz:abs(normal.x)>.5?vec2(vSurface.z,vSurface.y):vSurface.xy)*${maps.scale.toFixed(6)};\n#include <project_vertex>`);
 shader.fragmentShader='varying vec2 vPbrUv;\n'+shader.fragmentShader;
 for(const chunk of ['map_fragment','roughnessmap_fragment','normal_fragment_begin','normal_fragment_maps'])shader.fragmentShader=shader.fragmentShader.replace(`#include <${chunk}>`,THREE.ShaderChunk[chunk].replaceAll('vMapUv','vPbrUv').replaceAll('vNormalMapUv','vPbrUv').replaceAll('vRoughnessMapUv','vPbrUv'));
}
