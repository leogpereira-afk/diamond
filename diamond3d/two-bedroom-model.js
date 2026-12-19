import * as T from './vendor/three.module.min.js';
import {widePlans} from './two-bedroom-wide.js';
import {tallPlans} from './two-bedroom-tall.js';

const finishes={
  wall:0xd2cabe, tile:0xc4bbb0, trim:0x99958c, glass:0xa4bab7,
  bed:0xd4c8b6, sofa:0xc6b69e, rug:0xc3baa7, chair:0xb5ab87,
  wood:0xaf8966, table:0xb49777, door:0xa78660, plant:0x758358,
  metal:0x777b78, counter:0x4e4c48, fixture:0xd2d3cb
};

// A origem da textura é a própria prancha comercial. Recortar o quadro do
// apartamento elimina a legenda e economiza memória de vídeo no celular.
async function readFinish(src,plan,bounds,signal){
  signal.throwIfAborted();
  const response=await fetch(src,{signal});
  if(!response.ok)throw new Error('Falha ao carregar a planta de dois quartos.');
  const blob=await response.blob();
  signal.throwIfAborted();
  const photo=new Image(),url=URL.createObjectURL(blob);
  try{
    photo.src=url;
    await photo.decode();
    signal.throwIfAborted();
    if(photo.naturalWidth!==plan.width||photo.naturalHeight!==plan.height){
      throw new Error('A prancha não corresponde ao traçado deste apartamento.');
    }
    const canvas=document.createElement('canvas');
    canvas.width=bounds.w;canvas.height=bounds.h;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.drawImage(photo,-bounds.x,-bounds.y);
    const sampler=document.createElement('canvas');
    const ratio=Math.min(1,320/Math.max(bounds.w,bounds.h));
    sampler.width=Math.max(1,Math.round(bounds.w*ratio));
    sampler.height=Math.max(1,Math.round(bounds.h*ratio));
    const small=sampler.getContext('2d',{willReadFrequently:true});
    small.drawImage(canvas,0,0,sampler.width,sampler.height);
    const pixels=small.getImageData(0,0,sampler.width,sampler.height).data;
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.flipY=false;
    texture.anisotropy=4;
    return {
      texture,
      sample(x,y){
        const u=T.MathUtils.clamp(Math.floor((x-bounds.x)*sampler.width/bounds.w),0,sampler.width-1);
        const v=T.MathUtils.clamp(Math.floor((y-bounds.y)*sampler.height/bounds.h),0,sampler.height-1);
        const i=4*(v*sampler.width+u);
        return new T.Color().setRGB(pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255,T.SRGBColorSpace);
      }
    };
  }finally{
    photo.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

export async function createTwoBedroomModel(end,src,signal){
  const final=String(end).padStart(2,'0');
  const plan=widePlans[final]||tallPlans[final];
  if(!plan||!src)throw new Error('Planta de dois quartos indisponível.');
  const xs=plan.outline.map(p=>p[0]),ys=plan.outline.map(p=>p[1]);
  const x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys));
  const bounds={x,y,w:Math.ceil(Math.max(...xs))-x,h:Math.ceil(Math.max(...ys))-y};
  const scale=plan.pixelsPerMeter;
  const worldX=x=>(x-bounds.x-bounds.w/2)/scale;
  const worldZ=y=>(y-bounds.y-bounds.h/2)/scale;
  const {texture,sample}=await readFinish(src,plan,bounds,signal);
  const group=new T.Group();
  group.name='Apartamento '+final+' · dois quartos';
  group.userData.orbitYaw=bounds.w>=bounds.h?0:Math.PI/2;
  const tops=[],uv=[],triangles=[];
  const opaque={xyz:[],rgb:[],indices:[]},glazing={xyz:[],rgb:[],indices:[]};
  let disposed=false;
  function destroy(){
    if(disposed)return;
    disposed=true;
    group.removeFromParent();
    group.traverse(object=>{if(object.isMesh){object.geometry.dispose();object.material.dispose();}});
    texture.dispose();
    texture.image.width=1;texture.image.height=1;
  }

  function extrude(points,base,height,kind){
    const vertices=points.map(([x,y])=>new T.Vector2(x,y));
    // Ordenação comum para as normais externas das faces verticais.
    if(T.ShapeUtils.isClockWise(vertices))vertices.reverse();
    const offset=tops.length/3;
    const faces=T.ShapeUtils.triangulateShape(vertices,[]);
    for(const p of vertices){
      tops.push(worldX(p.x),height,worldZ(p.y));
      uv.push((p.x-bounds.x)/bounds.w,(p.y-bounds.y)/bounds.h);
    }
    for(const [a,b,c] of faces)triangles.push(offset+a,offset+c,offset+b);
    const neutral=new T.Color(finishes[kind]??finishes.trim);
    const center=vertices.reduce((v,p)=>v.add(p),new T.Vector2()).multiplyScalar(1/vertices.length);
    const textile=kind==='bed'||kind==='sofa'||kind==='chair';
    // O topo segue o contorno exato da foto. As bordas dos estofados
    // ganham uma curvatura de até dois centímetros na face lateral.
    const outward=vertices.map((p,i)=>{
      if(!textile)return new T.Vector2();
      const prev=vertices[(i+vertices.length-1)%vertices.length],next=vertices[(i+1)%vertices.length];
      const n1=new T.Vector2(p.y-prev.y,prev.x-p.x).normalize();
      const n2=new T.Vector2(next.y-p.y,p.x-next.x).normalize();
      return n1.add(n2).normalize();
    });
    const bands=textile?[[0,.65,0],[.17,.65,0],[.17,.91,0],[.25,.99,.016],[.85,1,.019],[.97,1.04,.009],[1,1.06,0]]:
      kind==='wood'||kind==='counter'?[[0,.61],[.08,.65],[.08,.94],[1,1]]:
      kind==='glass'?[[0,.76],[.12,.88],[.975,1],[1,.83]]:[[0,.89],[1,1]];
    for(let i=0;i<vertices.length;i++){
      const next=(i+1)%vertices.length,a=vertices[i],b=vertices[next];
      const inside=a.clone().lerp(b,.5).lerp(center,.10);
      const color=neutral.clone();
      if(kind!=='wall'&&kind!=='trim')color.lerp(sample(inside.x,inside.y),textile?.51:.31);
      // A base dos estofados e o rodapé dos armários recebem um acabamento
      // próprio. As paredes conservam sua superfície contínua de corte.
      for(let j=1;j<bands.length;j++){
        const [lo,lower,d0=0]=bands[j-1],[hi,upper,d1=0]=bands[j];
        if(lo===hi)continue;
        const batch=kind==='glass'&&j===2?glazing:opaque;
        const ix=batch.xyz.length/3,low=base+(height-base)*lo,high=base+(height-base)*hi;
        const ax=worldX(a.x),az=worldZ(a.y),bx=worldX(b.x),bz=worldZ(b.y);
        const normalA=outward[i],normalB=outward[next];
        batch.xyz.push(ax+normalA.x*d0,low,az+normalA.y*d0,ax+normalA.x*d1,high,az+normalA.y*d1,
          bx+normalB.x*d1,high,bz+normalB.y*d1,bx+normalB.x*d0,low,bz+normalB.y*d0);
        for(const shade of [lower,upper,upper,lower])batch.rgb.push(color.r*shade,color.g*shade,color.b*shade);
        batch.indices.push(ix,ix+1,ix+2,ix,ix+2,ix+3);
      }
    }
  }
  function addMesh(positions,indices,attribute,name,material){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute(name,new T.Float32BufferAttribute(attribute,name==='uv'?2:3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=!material.transparent;mesh.receiveShadow=true;
    group.add(mesh);
  }
  try{
    signal.throwIfAborted();
    extrude(plan.outline,-.12,0,'trim');
    for(const {polygon,height,kind} of plan.solids)extrude(polygon,0,height,kind);
    // A imagem tem iluminação própria. Uma contribuição difusa pequena
    // acrescenta as sombras da geometria preservando as cores do original.
    addMesh(tops,triangles,uv,'uv',new T.MeshLambertMaterial({
      map:texture,color:new T.Color().setScalar(.23),emissive:0xffffff,
      emissiveMap:texture,emissiveIntensity:.77,toneMapped:false
    }));
    addMesh(opaque.xyz,opaque.indices,opaque.rgb,'color',new T.MeshStandardMaterial({
      vertexColors:true,roughness:.85,metalness:.025
    }));
    if(glazing.indices.length)addMesh(glazing.xyz,glazing.indices,glazing.rgb,'color',new T.MeshStandardMaterial({
      vertexColors:true,roughness:.19,metalness:.10,transparent:true,opacity:.35,depthWrite:false
    }));
    return {group,destroy};
  }catch(error){destroy();throw error;}
}
