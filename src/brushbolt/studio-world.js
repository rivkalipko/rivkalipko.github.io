import * as T from './vendor/three.module.js';
import {paperStock,contactTexture,fallenLog,flowerBough,thicket,addIllustrations} from './paper-craft.js';
import {TRAIN_HEIGHT} from './rules.js';

const shapes={
 box:new T.BoxGeometry(1,1,1), shard:new T.OctahedronGeometry(.62), peak:new T.ConeGeometry(.66,1,4),
 pyramid:new T.ConeGeometry(.62,1,3), spruce:new T.ConeGeometry(.57,1,7),
 sphere:new T.SphereGeometry(.5,20,14), dome:new T.SphereGeometry(.5,20,10,0,Math.PI*2,0,Math.PI/2),
 tube:new T.CylinderGeometry(.5,.5,1,16), vase:new T.LatheGeometry([ [.24,0],[.3,.035],[.48,.25],[.51,.5],[.40,.67],[.26,.76],[.23,.91],[.29,.96],[.29,1],[.21,1],[.2,.91] ].map(p=>new T.Vector2(...p)),20),
 ring:new T.TorusGeometry(.5,.045,7,32), disc:new T.CylinderGeometry(.5,.5,1,40)
};
for(const geo of Object.values(shapes))geo.userData.shared=true;

function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function grain(key){
 const size=128,pixels=new Uint8Array(size*size*4),rng=random(9);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const noise=rng(), stripe=Math.sin(y*Math.PI/4),diagonal=(x+y)%32;
  let v=.96+noise*.04;
  if(key==='paper')v=.82+noise*.18-(noise<.045?.14:0)+.015*Math.sin(x*.4+y*.15);
  if(key==='kiln')v=.9+noise*.06+stripe*.035;
  if(key==='candy')v=diagonal<9?.86:.99;
  if(key==='tide')v=.96+.04*Math.sin((x+8*Math.sin(y*Math.PI/32))*Math.PI/16);
  if(key==='mobile')v=.94+.04*Math.cos(y*Math.PI/2)+noise*.02;
  const at=(y*size+x)*4;pixels.fill(Math.min(255,Math.round(v*255)),at,at+3);pixels[at+3]=255;
 }
 const t=new T.DataTexture(pixels,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;
}

// Bake stationary pieces into one colored mesh per scrolling section. Material grain
// follows the object vertices so scenery can move without the texture swimming.
class Assembly{
 constructor(material){this.material=material;this.positions=[];this.normals=[];this.colors=[];this.uv=[];this.matrix=new T.Object3D();this.v=new T.Vector3();this.n=new T.Matrix3();this.color=new T.Color();}
 put(shape,color,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
  const g=typeof shape==='string'?shapes[shape]:shape,m=this.matrix;
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.scale.set(w,h,d);m.updateMatrix();this.n.getNormalMatrix(m.matrix);
  const a=g.attributes,c=this.color.set(color),count=g.index?.count??a.position.count;
  for(let i=0;i<count;i++){
   const j=g.index?g.index.getX(i):i,v=this.v.fromBufferAttribute(a.position,j).applyMatrix4(m.matrix);
   this.positions.push(v.x,v.y,v.z);this.uv.push((v.x+v.z*.39)*.55,(v.y+v.z*.78)*.55);
   v.fromBufferAttribute(a.normal,j).applyNormalMatrix(this.n);this.normals.push(v.x,v.y,v.z);this.colors.push(c.r,c.g,c.b);
  }
 }
 triangle(color,a,b,c){
  const normal=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a)).cross(new T.Vector3().subVectors(new T.Vector3(...c),new T.Vector3(...a))).normalize();
  const rgb=this.color.set(color);
  for(const point of [a,b,c]){
   this.positions.push(...point);this.normals.push(normal.x,normal.y,normal.z);
   this.colors.push(rgb.r,rgb.g,rgb.b);this.uv.push(point[0]*.55+point[2]*.2,point[1]*.55+point[2]*.55);
  }
 }
 mesh(){const g=new T.BufferGeometry();for(const [name,data,n] of [['position',this.positions,3],['normal',this.normals,3],['color',this.colors,3],['uv',this.uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,n));g.computeBoundingSphere();return new T.Mesh(g,this.material);}
}

function sceneryProp(b,key,p,x,z,size,variant){
 const put=(shape,color,dx,y,dz,w,h,d,rx=0,ry=0,rz=0)=>b.put(shape,color,x+dx*size,y*size,z+dz*size,w*size,h*size,d*size,rx,ry,rz);
 const side=Math.sign(x),angle=variant*1.27;
 if(key==='paper'){
  const pt=(dx,y,dz)=>[x+dx*size,y*size,z+dz*size];
  const tri=(color,a,b0,c)=>b.triangle(color,pt(...a),pt(...b0),pt(...c));
  if(variant===0||variant===8){
   // A gabled wayside cottage with shutters and folded terracotta roof tiles.
   put('box','#edc18e',0,.89,0,2.10,1.78,1.45);
   for(const s of [-1,1])put('box',s<0?'#a64734':'#d66842',s*.56,2.04,0,1.30,.13,1.77,0,0,-s*.52);
   tri('#f0c991',[-1.03,1.75,.728],[0,2.37,.728],[1.03,1.75,.728]);
   put('box','#314e59',.19,.48,.735,.41,.96,.035);put('box','#f6ddb0',-.56,1.1,.738,.39,.42,.04);
   put('box','#c5633d',.57,2.29,-.27,.24,.66,.25);
   for(const s of [-1,1]){
    put('box','#f1dec1',s*1.06,.99,0,.028,.46,.38);
    put('box','#617974',s*1.078,.99,0,.022,.05,.38);
    put('box','#617974',s*1.078,.99,0,.022,.46,.035);
   }
  }else if(variant===5){
   put('box',p.dark,0,1.7,0,.14,3.4,.16);
   for(let i=0;i<4;i++){const a=angle+i*Math.PI/2;put('pyramid',i%2?p.sun:p.hazard,Math.cos(a)*.43,3.35+Math.sin(a)*.43,0,.86,1.23,.15,0,0,a-1.15);}
  }else{
   // Two pleated sheets meet at the spine. The printed edge has small branch
   // cutouts, and the faces alternate between lit and shadowed paper.
   const turn=Math.sin(angle)*.55,cs=Math.cos(turn),sn=Math.sin(turn);
   const leaf=(u,y,depth)=>[cs*u+sn*depth,y,depth*cs-u*sn];
   put('box','#654d3b',0,.58,0,.17,1.16,.18);
   const light=['#3a8c7b','#4c946e','#26786f'][variant%3],shade=['#175a58','#277459','#205755'][variant%3];
   for(const sign of [-1,1]){
    const edge=[[0,4.55],[.44,3.48],[.30,3.50],[.79,2.69],[.50,2.76],[1.03,1.91],[.66,1.97],[1.27,1.04],[.14,.86]];
    const center=leaf(0,2.23,.30);
    for(let j=1;j<edge.length;j++){
     const [u0,y0]=edge[j-1],[u1,y1]=edge[j];
     tri(sign===1?light:shade,center,leaf(sign*u0,y0,0),leaf(sign*u1,y1,0));
    }
    tri(sign===1?shade:light,center,leaf(sign*.14,.86,0),leaf(0,.78,-.1));
   }
   if(variant%4===2){
    put('shard','#d2a651',.31,1.67,.15,.20,.25,.09);
    put('shard','#f1c57d',-.25,2.38,.18,.18,.22,.09);
   }
  }
  if(variant%3===1){
   for(let i=0;i<4;i++){const dx=(i-1.5)*.23,top=.28+(i%3)*.14;
    put('box','#39765e',dx,top*.5,.4,.026,top,.035,0,0,-dx*.3);
    for(let petal=0;petal<4;petal++){const a=petal*Math.PI/2+.3;put('shard',i%2?'#edab72':'#f7d584',dx+Math.cos(a)*.08,top+Math.sin(a)*.07,.40,.17,.16,.055,0,0,a);}
   }
  }
 }else if(key==='tide'){
  if(variant%3===0){
   for(let j=0;j<6;j++){const a=j*Math.PI/3;put('shard',p.leaf,Math.cos(a)*.55,1.3,Math.sin(a)*.4,.12,2.3,.13,0,0,.13*Math.sin(a));}
   put('dome',p.plant,0,2.15,0,2.7,2.3,2.4);put('ring',p.sun,0,2.15,0,2.38,2.05,1.2,Math.PI/2);
  }else for(let j=0;j<5;j++){const a=angle+j*1.8;put('shard',j%2?p.plant:p.leaf,Math.sin(a)*.65,.9+j*.15,Math.cos(a)*.4,.55,2+j*.39,.53,.2*Math.cos(a),a,.45*Math.sin(a));}
 }else if(key==='kiln'){
  const height=1.5+variant%3*.75;
  put('vase',variant%3?p.plant:p.leaf,0,-.1,0,2,height,2);
  for(const r of [.32,.39,.78])put('ring',p.sun,0,height*r,0,r>.7?1.12:1.92,r>.7?1.12:1.92,.55,Math.PI/2);
  if(variant%2===0)put('vase',p.leaf,.99,-.08,.25,1.1,1.1,1.1);
 }else if(key==='candy'){
  put('tube',p.sun,0,1.6,0,.2,3.2,.2,0,0,-.1);
  put('disc',p.leaf,.15,3.3,0,2.55,.32,2.55,Math.PI/2);
  for(let j=0;j<7;j++){const a=angle+j*2*Math.PI/7;put('shard',p.plant,.15+Math.cos(a)*.57,3.3+Math.sin(a)*.57,.17,1.22,.62,.15,0,0,a+.46);}
 }else{
  put('tube',p.plant,0,2.3,0,.055,4.6,.055);
  put('box',p.plant,0,4.45,0,3.4,.055,.06,0,0,.12);
  for(const s of [-1,1]){put('box',p.dark,s*1.48,3.86+s*.18,0,.025,1.2,.025);put(s===1?'disc':'box',s===1?p.leaf:p.plant,s*1.48,3.02+s*.18,0,1.3,s===1?.11:.88,s===1?1.3:.1,s===1?Math.PI/2:0,angle*.2,-s*.23);}
 }
}

// Small trail-side landmarks give each grove a silhouette the player can learn at speed.
function groveLandmark(material,place){
 const art=new Assembly(material);
 if(place==='Birch Hollow'){
  for(const [x,z,h] of [[-.44,.1,2.8],[.19,-.34,3.4],[.54,.30,2.15]]){
   art.put('tube','#e7d7b7',x,h/2,z,.14,h,.13);
   for(let band=0;band<5;band++)art.put('shard','#615e52',x-.019,.32+band*h*.16,z+.065,.11,.045,.035,0,0,.2*(band%2?1:-1));
   for(const side of [-1,1]){
    art.put('tube','#958c72',x+side*.21,h*.76,z,.047,h*.36,.05,0,0,-side*.47);
    art.put('shard',side<0?'#9ba260':'#adad6a',x+side*.31,h*.92,z,.82,.93,.62,0,.28,side*.3);
   }
  }
 }else if(place==='Lantern Grove'){
  art.put('tube','#6a5645',0,1.45,0,.13,2.9,.14,0,0,.05);
  art.put('box','#806151',.48,2.82,0,1.36,.11,.13,0,0,.15);
  for(const [x,y] of [[.35,2.16],[.91,2.34]]){
   art.put('tube','#865d46',x,(2.83+y+.25)/2,0,.022,2.83-y-.25,.022);
   art.put('shard','#ea9653',x,y,0,.57,.71,.54,0,.6);
   art.put('disc','#af7051',x,y+.285,0,.20,.06,.20);
   art.put('disc','#ac6352',x,y-.28,0,.19,.07,.19);
   art.put('box','#e6b269',x,y-.43,0,.067,.28,.055);
  }
 }else{
  const poppy=place==='Poppy Meadow',rand=random(poppy?433:897);
  for(let i=0;i<12;i++){
   const x=(rand()-.5)*2.65,z=(rand()-.5)*2.1,h=.42+rand()*.56;
   art.put('tube','#547754',x,h/2,z,.034,h,.034);
   art.put('shard','#658653',x-.07,h*.54,z,.24,.09,.10,0,0,-.45);
   if(poppy){
    for(let k=0;k<5;k++){const a=k*Math.PI*2/5;art.put('shard',k%2?'#e26f54':'#bd4537',x+.085*Math.cos(a),h+.05,z+.085*Math.sin(a),.23,.12,.18,.22,a);}
    art.put('shard','#553d40',x,h+.085,z,.112,.07,.11);
   }else for(let j=0;j<3;j++){
    const side=j%2?1:-1,y=h-j*.12;
    art.put('box','#809071',x+side*.063,y,z,.14,.025,.025,0,0,side*.2);
    art.put('peak',j%2?'#9b96c2':'#797cac',x+side*.13,y-.075,z,.18,.21,.18);
   }
  }
 }
 const mesh=art.mesh();mesh.geometry.userData.shared=true;mesh.castShadow=true;mesh.receiveShadow=true;
 return mesh;
}

export class StudioWorld{
 constructor(game,edition){
  this.game=game;this.p=edition;const p=edition,key=p.key;
  this.material=new T.MeshStandardMaterial({vertexColors:true,roughness:key==='candy'?.31:key==='tide'?.42:.92,metalness:key==='mobile'?.25:0,map:grain(key),side:T.DoubleSide});
  if(key==='paper'&&game.renderer.isWebGLRenderer){
   const stock=paperStock();this.material.map.dispose();this.material.map=stock;this.material.bumpMap=stock;this.material.bumpScale=.022;
  }
  this.places=[];this.trailOrigin=0;this.trailSeed=0;
  this.landmarks=key==='paper'?Object.fromEntries(['Birch Hollow','Lantern Grove','Poppy Meadow','Bluebell Wood'].map(place=>[place,groveLandmark(this.material,place)])):null;
  this.districtLabel=p.setting;this.obstacleSurfaces=new Map();this.chunks=[];this.travel=0;this.time=0;
  game.scene.fog=new T.FogExp2(key==='paper'?'#9fa8a1':p.sky,key==='tide'?.010:.008);
  game.scene.background=new T.Color(p.sky);
  game.sun.color.set('#fff0d5');game.sun.intensity=2.3;game.sun.position.set(-18,28,10);game.hemi.color.set('#fff5eb');game.hemi.groundColor.set(p.far);game.hemi.intensity=1.75;
  game.renderer.toneMapping=T.NoToneMapping;
  if(key==='paper'){
   game.sun.color.set('#ffe3b7');game.sun.target.position.set(0,0,-12);game.scene.add(game.sun.target);
   game.sun.position.set(-21,24,-22);game.sun.intensity=2.28;
   game.hemi.color.set('#ffedcf');game.hemi.groundColor.set('#a2aaba');game.hemi.intensity=1.21;
   const bounce=new T.DirectionalLight('#d9e8ff',.67);bounce.position.set(6,5,11);game.scene.add(bounce);
   Object.assign(game.sun.shadow.camera,{left:-21,right:21,top:23,bottom:-24,near:.5,far:86});
   game.sun.shadow.camera.updateProjectionMatrix();
   game.sun.shadow.normalBias=.014;game.sun.shadow.bias=-.00022;
  }
  const sky=new T.Mesh(new T.SphereGeometry(225,32,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{horizon:{value:new T.Color(p.sky)},zenith:{value:new T.Color(key==='paper'?'#f0ae92':p.far)}},vertexShader:'varying float h; void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float h;uniform vec3 horizon; uniform vec3 zenith;void main(){gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.08,.7,h)),1.);\n#include <colorspace_fragment>\n}'}));game.scene.add(sky);
  const backdrop=new Assembly(this.material),rng=random(742);
  for(let row=0;row<3;row++)for(let i=-5;i<=5;i++){const x=i*(31-row*4)+rng()*9,z=-125+row*24;const h=13+rng()*19;
   if(key==='paper'||key==='kiln'){backdrop.put('peak',row===0?p.far:row===1?p.hill:p.flank,x,-6,z,51,h,34,0,rng()*.45);if(key==='paper'&&row===1&&i%2===0)backdrop.put('peak',p.tip,x,-6+h*.35,z,15,h*.30,10,0,0);}
   else if(key==='candy')backdrop.put('sphere',row===1?p.hill:p.far,x,-7,z,30,h,23);
   else if(key==='tide')backdrop.put('shard',row===1?p.hill:p.far,x,-5,z,19,h,18,0,0,rng()*.4);
   else if(i%2===0)backdrop.put('ring',row===1?p.flank:p.far,x,3,z,20,h,12,0,rng()*.8,.25);
  }
  if(key==='paper'){
   // Folded clouds and little gliders use shallow facets, like the title diorama.
   for(const [x,y,z,size] of [[-54,24,-96,1.2],[-5,20,-110,1.25],[43,19,-87,.9],[62,32,-100,1.3]]){
    for(let i=0;i<4;i++)backdrop.put('shard',i%2?'#fff1d4':'#ffe7ca',x+(i-1.5)*3.2*size,y+Math.sin(i)*.55*size,z,7.5*size,(1.6+i%2)*size,3*size,0,.18*i);
   }
   for(let i=0;i<5;i++){const x=-23+i*9,y=10+Math.sin(i)*2,z=-65-i*5;
    backdrop.triangle('#fff3d5',[x,y,z],[x-2.2,y+.55,z-.45],[x-.3,y-.24,z+.5]);
    backdrop.triangle('#e2be91',[x,y,z],[x+1.8,y+1.1,z-.65],[x-.3,y-.24,z+.5]);
   }
  }
  const distant=backdrop.mesh();game.scene.add(distant);
  const sun=new T.Mesh(new T.CircleGeometry(13,80),new T.MeshBasicMaterial({color:p.sun,fog:false}));sun.position.set(-33,25,-122);game.scene.add(sun);
  if(key==='paper'){
   this.addSwallows(game);
   if(!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    const leaves=this.gust=new T.InstancedMesh(shapes.shard,new T.MeshStandardMaterial({roughness:.91}),20);
    const colors=['#d6ad54','#b67549','#89a071','#e4bd85'];
    for(let i=0;i<leaves.count;i++)leaves.setColorAt(i,new T.Color(colors[i%4]));
    leaves.frustumCulled=false;leaves.visible=false;leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);game.scene.add(leaves);
    this.gustTransform=new T.Object3D();
   }
   if(game.renderer.isWebGLRenderer){
    new T.TextureLoader().load('./assets/folded-alps.webp',texture=>{
     texture.colorSpace=T.SRGBColorSpace;
     const width=390,height=width*texture.image.height/texture.image.width;
     const matte=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:texture,fog:false,depthWrite:false}));
     matte.position.set(23,height*.15,-148);
     this.matte=matte;this.matteWidth=width;this.fitBackdrop();matte.renderOrder=-1;game.scene.add(matte);sky.visible=false;
     distant.visible=false;sun.visible=false;
    });
   }
  }
  const bank=new Assembly(this.material);
  if(key==='paper'){
   // Irregular, layered banks bridge the physical trail and the painted horizon.
   // A rectangular floor ended in a straight pink seam against the mountains.
   const ribbon=(points,outer,inner,color)=>{
    for(let i=1;i<points.length;i++){
     const [a,b]=[points[i-1],points[i]];
     bank.triangle(color,[a,outer(a),-139],[a,inner(a),-79],[b,inner(b),-79]);
     bank.triangle(color,[a,outer(a),-139],[b,inner(b),-79],[b,outer(b),-139]);
    }
   };
   const steps=Array.from({length:89},(_,i)=>(i-44)*2.8);
   const relief=x=>Math.min(1,Math.abs(x)/20);
   ribbon(steps,x=>-2+relief(x)*(6+3*Math.sin(x*.12)+1.7*Math.cos(x*.38)),x=>-4,'#59788a');
   for(const side of [-1,1])for(let j=0;j<50;j++){
    const za=22-j*3.4,zb=za-3.4;
    const outer=z=>[side*(90+6*Math.sin(z*.071)),3+2*Math.sin(z*.16)+.48*Math.cos(z*.47),z];
    const inner=z=>[side*18,-1.5,z];
    bank.triangle('#427382',inner(za),outer(za),outer(zb));bank.triangle('#427382',inner(za),outer(zb),inner(zb));
   }
  }else bank.put('box',p.flank,0,-2.1,-60,260,1,260);
  game.scene.add(bank.mesh());
  const illustrated=[];
  for(let i=0;i<12;i++){const b=new Assembly(this.material),fallback=new Assembly(this.material),rng=random(300+i*9187),props=[];
   illustrated.push(props);
   const groundFaces=[];
   b.put('box',p.path,0,-.12,0,7.95,.24,16);
   if(key==='paper'){
    // End-grain and binding thread stay just outside the running lanes.
    for(const side of [-1,1]){
     b.put('box','#a97b57',side*3.966,-.12,0,.048,.19,16);
     b.put('box','#efdcb4',side*3.982,-.092,0,.028,.035,16);
     for(let k=0;k<8;k++)b.put('box','#b89a73',side*3.69,.015,k*2-7,.025,.014,.44,0,side*.16);
    }
   }
   for(const x of [-3.93,-1.275,1.275,3.93]){
    if(Math.abs(x)>2)b.put('box',p.seam,x,.012,0,.065,.025,16);
    else if(key==='paper'){
     // Short shallow scores catch the light like the reverse fold in cardstock.
     for(let j=0;j<2;j++){
      const z=j*8-5.5;
      b.triangle('#c9ac81',[x-.012,.018,z],[x+.025,.018,z+.08],[x-.005,.018,z+1.03]);
      b.triangle('#fae7b8',[x+.025,.018,z+.08],[x+.041,.018,z+.14],[x-.005,.018,z+1.03]);
     }
    }else for(let j=0;j<4;j++)b.put('box',p.seam,x,.011,j*4-6,.036,.016,1.55);
   }
   if(key==='paper'){
    // Vary cut edges continuously across section boundaries. The paper valley
    // under the trees is solid, and the layered edge stays outside the lanes.
    for(const side of [-1,1]){
     const slices=[];
     for(let j=0;j<=4;j++){
      const z=8-j*4,t=(i*4+j)*Math.PI/24,edge=3.89+.06*Math.sin(t*7);
      slices.push([[side*edge,-.18,z],[side*(edge+.38),-.22,z],[side*(5.3+.4*Math.sin(t*4)),.04,z],[side*(10+Math.sin(t*3)),.17+.22*Math.sin(t*5),z],[side*24,.4+.8*Math.sin(t*4),z]]);
     }
     const bands=['#cda06c','#a6a37b','#7f9d7b','#5c897b'];
     for(let j=0;j<4;j++)for(let k=0;k<4;k++){
      const a=slices[j][k],b0=slices[j+1][k],c=slices[j][k+1],d=slices[j+1][k+1];
      b.triangle(bands[k],a,c,b0);b.triangle(bands[k],b0,c,d);groundFaces.push([a,c,b0],[b0,c,d]);
     }
    }
    // Narrow end folds give the running surface a cardstock thickness and rhythm.
    for(const side of [-1,1]){const x=side*3.8;b.triangle('#d9c49a',[x,.013,-7.9],[side*3.02,.013,-7.9],[x,.013,-6.56]);}
   }
   for(const side of [-1,1]){
    const moundX=side*(14+rng()*4),moundH=5+rng()*3;
    b.put('shard',key==='paper'?(i%3?'#6e8f7a':'#628581'):(i%3?p.hill:p.flank),moundX,-2.8,-1,21,moundH,23,0,.2*side);
    for(let j=0;j<4;j++){const x=side*(5.6+rng()*10+j*1.3),z=-7+rng()*14;
     const size=.72+rng()*1.15,variant=(i*5+j+(side===1?3:0))%13;
     if(key==='paper'&&variant!==5){
      const cell=variant===0||variant===8?2:variant%3===1?1:0;
      const h=(cell===2?2.8:cell===1?3.85:4.65)*size;
      const width=h*[.541,1.033,1.085][cell];
      // A near tree must not silhouette the runner in an outside lane on wide displays.
      const clearX=side*Math.max(Math.abs(x),5.15+width*.5);
      props.push({x:clearX,z,height:h,width,turn:side*(.14+.16*Math.sin(i+j)),cell});
      sceneryProp(fallback,key,p,x,z,size,variant);
     }else sceneryProp(b,key,p,x,z,size,variant);
    }
    if(key==='paper'){
     // Small banks of folded wildflowers create local clearings along the trail.
     if((i+side+1)%4===0)for(let flower=0;flower<8;flower++){
      const x=side*(4.42+rng()*2.4),z=rng()*13-6.5,h=.28+rng()*.43;
      b.put('tube','#558163',x,h*.45,z,.025,h,.025);
      for(let k=0;k<4;k++){const a=k*Math.PI/2+flower*.35;
       b.put('shard',flower%3?'#edaf89':'#b2adcf',x+Math.cos(a)*.10,h+.03+Math.sin(a)*.06,z+Math.sin(a)*.08,.20,.13,.13,0,a);
      }
      b.put('shard','#f4c974',x,h+.065,z,.12,.11,.12);
     }
     const h=.5+rng()*.45;props.push({cell:3,x:side*(4.65+rng()*.7),z:6*rng()-3,height:h,width:h*.95,turn:side*.16});
    }
    for(let j=0;j<3;j++)b.put(key==='candy'?'sphere':'shard',j%2?p.hill:p.leaf,side*(4.55+rng()*2),-.03,rng()*14-7,.5+rng()*.7,.25+rng()*.45,.69,0,rng()*3);
   }
   for(const prop of props){
    for(const [a,b,c] of groundFaces){
     const ax=b[0]-a[0],az=b[2]-a[2],bx=c[0]-a[0],bz=c[2]-a[2],det=ax*bz-az*bx;
     const px=prop.x-a[0],pz=prop.z-a[2],u=(px*bz-pz*bx)/det,v=(ax*pz-az*px)/det;
     if(u>=0&&v>=0&&u+v<=1){prop.base=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);break;}
    }
   }
   const chunk=b.mesh();chunk.receiveShadow=true;chunk.position.z=8-i*16;game.scene.add(chunk);this.chunks.push(chunk);
   if(this.landmarks){const accent=this.landmarks['Birch Hollow'].clone();chunk.add(accent);chunk.userData.accent=accent;}
   if(fallback.positions.length){const mesh=fallback.mesh();chunk.add(mesh);chunk.userData.fallback=mesh;}
  }
  if(key==='paper')addIllustrations(game,this.chunks,illustrated);
 }
 fitBackdrop(){
  if(!this.matte)return;
  // The matte must fill ultrawide viewports as well as the portrait framing.
  const camera=this.game.camera,visible=(camera.position.z+148)*2*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
  this.matte.scale.x=Math.max(1,(visible+48)/this.matteWidth);
 }
 groundShadow(){
  const contact=contactTexture();
  this.footShadowPoint=new T.Vector3();
  const patch=new T.PlaneGeometry(.58,.71);patch.rotateX(-Math.PI/2);
  this.footShadows=Array.from({length:2},()=>{
   const material=new T.MeshBasicMaterial({color:'#403344',map:contact,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
   const mesh=new T.Mesh(patch,material);mesh.visible=false;this.game.scene.add(mesh);return mesh;
  });
  return new T.Mesh(new T.PlaneGeometry(1.61,1.39),new T.MeshBasicMaterial({color:'#323345',map:contactTexture(),transparent:true,opacity:.43,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
 }
 placeFootShadows(avatar,ground){
  for(const [i,spot] of this.footShadows.entries()){
   const paw=avatar?.shadowPaws?.[i];
   if(!paw||!avatar.group.visible){spot.visible=false;continue;}
   const pos=paw.getWorldPosition(this.footShadowPoint),height=Math.max(0,pos.y-ground-.08);
   spot.visible=height<.64;
   if(spot.visible){
    spot.position.set(pos.x+.035,ground+.028,pos.z-.065);
    spot.material.opacity=.64*(1-height/.64)**2;
    spot.scale.setScalar(.81+height*.6);
   }
  }
 }
 addSwallows(game){
  this.swallows=[];
  const wing=new T.BufferGeometry();
  wing.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1.08,.12,-.34,.33,-.07,.32, .33,-.07,.32,1.08,.12,-.34,1.35,.19,-.50],3));wing.computeVertexNormals();
  const paper=new T.MeshStandardMaterial({color:'#fff0c7',roughness:.98,side:T.DoubleSide});
  for(let i=0;i<5;i++){
   const bird=new T.Group(),wings=[];
   for(const sign of [-1,1]){const w=new T.Mesh(wing,paper);w.scale.x=sign;bird.add(w);wings.push(w);}
   bird.scale.setScalar(.48+i%3*.16);game.scene.add(bird);
   this.swallows.push({bird,wings,side:i%2===0?-1:1});
  }
 }
 resetTrail(seed){
  this.trailSeed=seed;this.travel=this.trailOrigin=(seed%12)*16;this.time=0;this.places=[];
  for(const chunk of this.chunks)delete chunk.userData.station;
  this.setTrailPlace('Birch Hollow');
 }
 planPlace(start,place){
  if(!this.landmarks)return;
  this.places.push({start,place});
  while(this.places.length>1&&this.places[1].start<this.travel-this.trailOrigin-40)this.places.shift();
 }
 dressChunk(chunk,station){
  const data=chunk.userData;
  if(!data.accent||data.station===station)return;
  data.station=station;
  let place='Birch Hollow';
  for(const stop of this.places){if(stop.start>station)break;place=stop.place;}
  const mixed=Math.imul(station,0x45d9f3b)^this.trailSeed,rng=random(mixed);
  const accent=data.accent;
  accent.geometry=this.landmarks[place].geometry;
  accent.visible=rng()>.26;
  accent.position.set((rng()<.5?-1:1)*(5.85+rng()*.34),.025,-1+rng()*2);
  accent.scale.setScalar(.84+rng()*.36);accent.rotation.y=(rng()-.5)*.85;
 }
 setTrailPlace(place){
  if(this.p.key!=='paper')return;
  this.districtLabel=place;
  this.trailTint=new T.Color({'Birch Hollow':'#fffee9','Lantern Grove':'#ffd3a7','Poppy Meadow':'#ffd9bb','Bluebell Wood':'#d1e6fb'}[place]||'#ffffff');
 }
 setQuality(value){
  this.low=value==='fast';
  if(this.p.key==='paper'){
   const shadow=this.game.sun.shadow,size=value==='detail'?2048:1024;
   if(shadow.mapSize.x!==size){shadow.map?.dispose();shadow.map=null;shadow.mapSize.set(size,size);shadow.needsUpdate=true;}
  }
 }
 update(dt,speed,elapsed,wind=0){
  this.time+=dt;
  if(this.gust){
   this.gust.visible=wind>.05;
   if(this.gust.visible){
    const m=this.gustTransform;
    for(let i=0;i<this.gust.count;i++){
     const phase=this.time*2.8+i*2.4;
     const z=8-((i*7.3-14*this.time)%45+45)%45;
     m.position.set((i%2?1:-1)*(3.55+1.8*(1+Math.sin(phase*.5))),1.3+Math.sin(phase)*.85+(i%3)*.43,z);
     m.rotation.set(phase*.63,phase,.6*Math.sin(phase*.3));m.scale.set(.33*wind,.07*wind,.17*wind);
     m.updateMatrix();this.gust.setMatrixAt(i,m.matrix);
    }
    this.gust.instanceMatrix.needsUpdate=true;
   }
  }
  if(this.trailTint)this.game.sun.color.lerp(this.trailTint,1-Math.exp(-dt*.5));
  this.swallows?.forEach(({bird,wings,side},i)=>{
   // They glide above the banks, leaving the three playable lanes unobstructed.
   const t=this.time*.53+i*1.73,flap=Math.sin(t*8)*.26+.15;
   bird.position.set(side*(9+i*3+Math.sin(t*.42)*3),5+i%3*1.8+Math.sin(t)*.42,-19-i*7+Math.sin(t*.32)*8);
   bird.rotation.y=side*(.42+Math.sin(t*.4)*.23);bird.rotation.z=Math.sin(t*.6)*.14;
   wings[0].rotation.z=-flap;wings[1].rotation.z=flap;
  });
  this.travel+=dt*speed;
  const phase=this.travel%192;
  for(let i=0;i<this.chunks.length;i++){
   const c=this.chunks[i];c.position.z=24-((16+i*16-phase+192)%192);c.visible=c.position.z>(this.low?-100:-155);
   if(c.visible&&this.landmarks)this.dressChunk(c,Math.round(this.travel-this.trailOrigin+5-c.position.z));
  }
 }
 obstacle(group,kind,options){
  const p=this.p,depth=kind==='train'?(options.length||8):kind==='bramble'?1.08:kind==='case'?1.05:kind==='sign'?.44:.67;
  const cached=this.obstacleSurfaces.get(kind);
  if(cached){group.add(cached.clone());return depth;}
  const b=new Assembly(this.material);
  const stripe=(x,y,z,w,h,angle)=>b.put('box',p.tip,x,y,z,w,h,.031,0,0,angle);
  if(kind==='bramble'||(p.key==='paper'&&kind!=='train')){
   if(kind==='bramble')thicket(b,p);
   else if(kind==='sign')flowerBough(b);
   else fallenLog(b,kind==='case'?1.72:2.12,kind==='case'?.56:.60,depth);
  }else if(kind==='train'){
   b.put('box',p.deck,0,1.48,0,2.12,2.96,depth);
   b.put('box',p.leaf,0,3.005,0,2.18,.09,depth);
   for(const s of [-1,1]){
    b.put('box',p.sun,s*.99,3.06,0,.06,.025,depth);
    for(let z=-depth/2+1;z<depth/2;z+=2.4)b.put(p.key==='kiln'?'vase':p.key==='mobile'?'box':'sphere',p.dark,s*1.055,1.42,z,.08,1.48,1.25);
   }
   for(let j=0;j<3;j++)stripe((j-1)*.54,1.47,depth/2+.012,.08,1.95,-.23);
   if(options.ramp){
    const length=options.ramp,front=depth/2,tip=front+length,h=TRAIN_HEIGHT;
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([-1.09,0,tip,1.09,0,tip,-1.09,0,front,1.09,0,front,-1.09,h,front,1.09,h,front],3));geo.setIndex([0,1,5,0,5,4,0,4,2,1,3,5,2,4,5,2,5,3,0,2,3,0,3,1]);geo.computeVertexNormals();b.put(geo,p.deck,0,0,0);geo.dispose();
    const angle=Math.atan2(h,length);
    for(const s of [-1,1])b.put('box',p.sun,s*1.03,h/2+.025,front+length/2,.085,.05,Math.hypot(h,length),angle);
    for(let j=1;j<=4;j++)for(const s of [-1,1])b.put('box',p.tip,s*.21,h*j/5+.035,tip-length*j/5+.1,.075,.045,.66,angle,s*.70);
   }
  }else if(kind==='sign'){
   for(const s of [-1,1])b.put('box',p.seam,s*1.22,1.3,0,.065,2.6,.10);
   b.put('box',p.gate,0,2.22,0,2.42,1.06,.42);
   b.put('box',p.tip,0,1.695,0,2.42,.07,.44);
   if(p.key==='tide')for(let i=-2;i<=2;i++)b.put('dome',p.plant,i*.45,1.99,.211,.43,.55,.19);
   if(p.key==='kiln')for(const side of [-1,1])b.put('ring',p.sun,side*.84,2.20,.221,.42,.42,.27);
   if(p.key==='candy')for(let i=-2;i<=2;i++)stripe(i*.48,2.20,.221,.13,.93,-.32);
   if(p.key==='mobile'){b.put('disc',p.ink,-.79,2.23,.226,.54,.035,.54,Math.PI/2);stripe(.78,2.24,.226,.50,.05,.4);}
   b.put('box',p.gate,0,2.18,.233,.62,.7,.02);
   for(const s of [-1,1])stripe(s*.13,2.18,.255,.095,.39,-s*.78);
  }else{
   const width=kind==='case'?1.72:2.12,h=kind==='case'?.56:.60;
   b.put('box',p.hazard,0,h/2,0,width,h,depth);
   b.put('box',p.tip,0,h-.035,0,width+.015,.07,depth+.01);
   if(p.key==='tide')for(let j=0;j<3;j++)b.put('dome',p.tip,(j-1)*.49,.18,depth/2,.40,.43,.13);
   if(p.key==='kiln')for(const y of [.14,.21])b.put('box',p.sun,0,y,depth/2+.001,width,.022,.035);
   if(p.key==='candy')for(let j=-2;j<=2;j++)stripe(j*width*.18,h*.46,depth/2+.01,.10,h*.79,-.43);
   if(p.key==='mobile')b.put('disc',p.ink,0,h*.45,depth/2+.01,.25,.03,.25,Math.PI/2);
   for(const pos of [-.52,.52])for(const s of [-1,1])stripe(pos+s*.08,h*.47,depth/2+.013,.07,.24,s*.76);
  }
  const mesh=b.mesh();mesh.castShadow=true;mesh.receiveShadow=true;
  if(kind!=='train'){mesh.geometry.userData.shared=true;this.obstacleSurfaces.set(kind,mesh.clone());}
  group.add(mesh);return depth;
 }
}
