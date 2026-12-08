import * as THREE from './vendor/three.module.js';
import {pbrTextures,mappedSurface} from './pbr.js';
// CC0 PBR surfaces use physical-scale mapping; facade lights remain procedural.
export function surfaceMaterial(color,kind='concrete',clock={value:0},time={value:0}){
 const maps=pbrTextures(kind),facade=['wall','brickwall','glass'].includes(kind);
 const material=new THREE.MeshStandardMaterial({color,roughness:['glass','glazing','water'].includes(kind)?.24:kind==='metal'?.32:.87,metalness:kind==='metal'?.72:['glass','glazing','water'].includes(kind)?.35:0});
 material.userData.batchKey='surface:'+kind;
 if(maps){Object.assign(material,{map:maps.map,normalMap:maps.normalMap,roughnessMap:maps.roughnessMap});material.normalScale.setScalar(kind==='ballast'?.65:.32);material.color.lerp(new THREE.Color(0xffffff),.42);material.userData.pbr=maps;}
 material.onBeforeCompile=shader=>{
  shader.uniforms.uNight=clock;shader.uniforms.uTime=time;
  shader.vertexShader='varying vec3 vSurface;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`vec4 surfacePosition=vec4(transformed,1.0);
  #ifdef USE_INSTANCING
  surfacePosition=instanceMatrix*surfacePosition;
  #endif
  vSurface=(modelMatrix*surfacePosition).xyz-modelMatrix[3].xyz;
  #include <project_vertex>`);
  const detail=kind==='water'?`float ripple=sin(vSurface.x*.5+vSurface.z*.8+uTime)*.016+sin(vSurface.z*3.2+vSurface.x*.3-uTime*.5)*.008;diffuseColor.rgb+=ripple;`:facade?`vec2 cell=vec2(vSurface.x+vSurface.z,vSurface.y)*vec2(.57,.48);vec2 tile=fract(cell);
   vec2 edge=min(tile-vec2(.16,.22),vec2(.81,.78)-tile);float windowMask=step(0.,min(edge.x,edge.y))*step(1.4,vSurface.y);
   float room=fract(sin(dot(floor(cell),vec2(12.9898,78.233)))*43758.5453);float lit=step(.48,room);
   float bevel=smoothstep(0.,.025,min(edge.x,edge.y));float skyReflection=smoothstep(.2,.78,tile.y);
   vec3 glass=mix(vec3(.055,.095,.13),vec3(.32,.43,.49),skyReflection)*(.72+room*.4);
   float blind=step(.8,room)*step(tile.y,.55);glass=mix(glass,vec3(.29,.28,.24),blind*.55);
   float mullion=1.-smoothstep(.008,.02,abs(tile.x-.485));glass=mix(glass,vec3(.09,.115,.12),mullion*.6);
   diffuseColor.rgb=mix(diffuseColor.rgb,glass*mix(.42,1.,bevel),windowMask);
   diffuseColor.rgb*=mix(.74,1.,smoothstep(.1,2.,vSurface.y));
   diffuseColor.rgb+=windowMask*lit*uNight*vec3(.48,.27,.095);`:kind==='brick'&&!maps?`float course=floor(vSurface.y*5.0);vec2 brick=fract(vec2((vSurface.x+vSurface.z)*2.0+mod(course,2.0)*.5,vSurface.y*5.0));float mortar=max(step(brick.x,.035),step(brick.y,.075));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.6,mortar*.8);`:kind==='paving'?`vec2 tile=fract(vSurface.xz*.8);diffuseColor.rgb*=.78+.22*step(.025,min(tile.x,tile.y));`:'';
  shader.fragmentShader='varying vec3 vSurface;\nuniform float uNight;uniform float uTime;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n${detail}`);
  mappedSurface(shader,maps);
  if(kind==='glazing')shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uNight*vec3(.06,.036,.013);');
  if(facade){shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=windowMask*lit*uNight*vec3(.35,.17,.045);');}
 };
 material.customProgramCacheKey=()=>`metro-surface-${kind}`;return material;
}
export function createSky(scene){
 const uniforms={top:{value:new THREE.Color(0x6389ad)},horizon:{value:new THREE.Color(0xcbd2d0)},hdr:{value:null},hasHDR:{value:0},night:{value:0}};
 const material=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms,vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`
 varying vec3 direction;uniform vec3 top;uniform vec3 horizon;uniform sampler2D hdr;uniform float hasHDR;uniform float night;
 void main(){vec3 d=normalize(direction);float h=pow(max(d.y,0.0),.55);vec3 color=mix(horizon,top,h);
 if(hasHDR>.5){vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.0,1.0))*.31830989+.5);vec3 sky=texture2D(hdr,uv).rgb;sky*=mix(vec3(.75),vec3(.10,.13,.23),night);color=mix(horizon,sky,smoothstep(-.03,.18,d.y));}
 gl_FragColor=vec4(color,1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const sky=new THREE.Mesh(new THREE.SphereGeometry(230,32,20),material);sky.position.z=-45;sky.renderOrder=-10;scene.add(sky);return {mesh:sky,uniforms};
}
