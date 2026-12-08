import * as THREE from './vendor/three.module.js';
// Optional single fullscreen pass. Camera-first Auto mode renders directly.
export class Cinema{
 constructor(renderer){
  this.renderer=renderer;this.size=new THREE.Vector2();this.target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,depthBuffer:true});
  this.scene=new THREE.Scene();this.camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  this.material=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{image:{value:this.target.texture},pixel:{value:new THREE.Vector2(1,1)},exposure:{value:1.1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:`
  varying vec2 vUv;uniform sampler2D image;uniform vec2 pixel;uniform float exposure;
  vec3 filmic(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.0,1.0);}
  void main(){vec3 color=texture2D(image,vUv).rgb;vec3 glow=vec3(0.0);
   for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 sampleColor=texture2D(image,vUv+vec2(float(x),float(y))*pixel*3.0).rgb;glow+=max(sampleColor-vec3(1.0),vec3(0.0));}
   color+=glow*.022;float edge=dot(vUv-.5,vUv-.5);color*=1.0-edge*.16;
   color=filmic(color*exposure);color=mix(12.92*color,1.055*pow(color,vec3(1.0/2.4))-.055,step(vec3(.0031308),color));gl_FragColor=vec4(color,1.0);
  }`});this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material));
 }
 render(scene,camera){const r=this.renderer;r.getDrawingBufferSize(this.size);if(this.target.width!==this.size.x||this.target.height!==this.size.y){this.target.setSize(this.size.x,this.size.y);this.material.uniforms.pixel.value.set(1/this.size.x,1/this.size.y);}this.material.uniforms.exposure.value=r.toneMappingExposure;r.setRenderTarget(this.target);r.render(scene,camera);r.setRenderTarget(null);r.render(this.scene,this.camera);}
}
