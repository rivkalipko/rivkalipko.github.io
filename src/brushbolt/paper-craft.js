import * as T from './vendor/three.module.js';

let stock,contactMap;
export function paperStock(){
 if(typeof document==='undefined')return null;
 if(!stock){
  stock=new T.TextureLoader().load('./assets/washi-stock.webp');
  stock.wrapS=stock.wrapT=T.RepeatWrapping;stock.anisotropy=4;
 }
 return stock;
}

// An elliptical optical contact shadow grounds props even at the lowest graphics setting.
export function contactTexture(){
 if(contactMap)return contactMap;
 const size=64,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,r2=((x+.5-size/2)/(size/2))**2+((y+.5-size/2)/(size/2))**2;
  pixels[i]=pixels[i+1]=pixels[i+2]=255;pixels[i+3]=Math.round(255*Math.max(0,1-r2)**3);
 }
 const map=new T.DataTexture(pixels,size,size);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;contactMap=map;return map;
}

// A rolled sheet reads as bark along the grain; the lighter folds show the sawn ends.
export function fallenLog(b,width,height,depth){
 const y=height*.5,rz=depth*.45;
 b.put('tube','#996044',0,y,0,height,width,rz*2,0,0,Math.PI/2);
 for(const side of [-1,1]){
  b.put('disc','#e7b67c',side*(width/2+.004),y,0,height*.88,.025,rz*1.8,0,0,Math.PI/2);
  b.put('disc','#b97d50',side*(width/2+.019),y,0,height*.56,.012,rz*1.14,0,0,Math.PI/2);
  b.put('disc','#ebc49a',side*(width/2+.026),y,0,height*.34,.013,rz*.72,0,0,Math.PI/2);
  b.put('shard','#648755',side*width*.30,height*.91,0,.57,.12,.33,0,side*.32);
 }
 for(let i=0;i<5;i++)b.put('shard',i%2?'#ce9163':'#744c3d',(i-2)*width*.17,y+(i%2)*.095,rz*.91,.34,.05,.05,0,0,i%2?.13:-.1);
 for(const side of [-1,1])b.put('box','#ffdf9b',side*.095,y,rz+.012,.065,.27,.032,0,0,side*.73);
}

export function flowerBough(b){
 for(const side of [-1,1]){
  b.put('tube','#81644e',side*1.22,1.32,0,.085,2.64,.10,0,0,-side*.025);
  b.put('box','#c69a73',side*.96,2.42,0,.10,.73,.11,0,0,-side*.7);
 }
 // A solid canopy from the lower hem up makes its clearance visible at running speed.
 b.put('box','#4c7b61',0,2.22,0,2.40,1.02,.30);
 for(let i=0;i<7;i++){
  const x=(i-3)*.32,y=2.21+Math.sin(i*2)*.12;
  b.put('shard',i%2?'#759559':'#386d56',x,y,.12,.62,.70,.20,0,0,-.34+i*.13);
  if(i%2===0)for(let k=0;k<5;k++){
   const a=k*2*Math.PI/5;
   b.put('shard',k%2?'#ffcdac':'#e79d89',x+Math.cos(a)*.095,y+Math.sin(a)*.095,.205,.17,.17,.07,0,0,a);
  }
 }
 b.put('box','#c9d399',0,1.70,.01,2.39,.08,.36);
 for(const s of [-1,1])b.put('box','#fff2c8',s*.115,1.99,.225,.087,.33,.035,0,0,-s*.76);
}

export function thicket(b,edition){
 const forest=edition.key==='paper';
 for(const [i,x] of [-.54,-.23,.18,.52].entries()){
  const h=[1.85,2.65,2.84,2.10][i];
  b.put('tube',forest?'#685340':edition.dark,x,h*.36,0,.15,h*.72,.20,0,0,(i-1.5)*.075);
  for(let j=0;j<3;j++)b.put(forest?'peak':'shard',forest?['#395e55','#547965','#80916b'][j]:j===1?edition.leaf:edition.plant,x,h*(.31+j*.24),Math.sin(i)*.09,1.1-j*.25,h*(.48-j*.05),.85-j*.14,0,i*.6);
 }
 b.put('shard',forest?'#4c7058':edition.dark,0,.40,.24,1.88,.85,.62);
}

function propShadows(props,geometry,material){
 const mesh=new T.InstancedMesh(geometry,material,props.length);const m=new T.Object3D();
 props.forEach((p,i)=>{m.position.set(p.x+.14,(p.base||0)+.048,p.z+.08);m.scale.set(p.width*1.05,1,p.width*.54);m.updateMatrix();mesh.setMatrixAt(i,m.matrix);});
 return mesh;
}

export function addIllustrations(game,chunks,props){
 if(!game.renderer.isWebGLRenderer)return;
 const loader=new T.TextureLoader();
 loader.load('./assets/forest-props.webp',map=>{
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  const mat=new T.MeshBasicMaterial({map,alphaTest:.45,side:T.DoubleSide,fog:true});
  const shadowGeometry=new T.PlaneGeometry(1,1);shadowGeometry.rotateX(-Math.PI/2);
  const shadowMaterial=new T.MeshBasicMaterial({map:contactTexture(),color:'#3a4144',transparent:true,opacity:.58,depthWrite:false});
  // Each section has a single atlas draw with cutout depth, including its flowers.
  for(let i=0;i<chunks.length;i++){
   const pos=[],uv=[],indices=[],items=props[i];let n=0;
   for(const p of items){
    const w=p.width/2,h=p.height;
    // Fixed shallow turn adds depth as the player passes, without billboard spinning.
    const dx=w*Math.cos(p.turn),dz=w*Math.sin(p.turn),base=p.base||0;
    pos.push(p.x-dx,base-.012,p.z-dz,p.x+dx,base-.012,p.z+dz,p.x+dx,h+base-.012,p.z+dz,p.x-dx,h+base-.012,p.z-dz);
    const col=p.cell%2,row=Math.floor(p.cell/2),u0=col*.5+.002,u1=(col+1)*.5-.002,v0=(1-row)*.5+.002,v1=(2-row)*.5-.002;
    uv.push(u0,v0,u1,v0,u1,v1,u0,v1);
    indices.push(n,n+1,n+2,n,n+2,n+3);n+=4;
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeBoundingSphere();
   const art=new T.Mesh(g,mat);art.castShadow=true;chunks[i].add(art);
   chunks[i].add(propShadows(items,shadowGeometry,shadowMaterial));
   const fallback=chunks[i].userData.fallback;
   if(fallback){chunks[i].remove(fallback);fallback.geometry.dispose();delete chunks[i].userData.fallback;}
  }
 });
}
