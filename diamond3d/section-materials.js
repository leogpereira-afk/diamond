// Texturas locais em escala métrica. Os bitmaps são compartilhados entre andares;
// cada renderizador pode liberar suas texturas de GPU ao fechar o edifício.
import * as T from './vendor/three.module.min.js'

const swatches=new Map()
function canvas(width,height=width){
  const image=document.createElement('canvas')
  image.width=width
  image.height=height
  return image
}
function generator(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}
function oak(ctx,size,random){
  const row=size/8,board=size/2
  ctx.fillStyle='#ac9c8a'
  ctx.fillRect(0,0,size,size)
  for(let j=0;j<8;j++){
    const offset=(j*3%8)*board/8
    for(let i=-1;i<2;i++){
      const x=i*board+offset, y=j*row
      const value=Math.round(234+random()*16)
      ctx.save()
      ctx.beginPath()
      ctx.rect(x+1,y+1,board-1,row-1)
      ctx.clip()
      ctx.fillStyle='rgb('+[value,value-4,value-11].join(',')+')'
      ctx.fillRect(x,y,board,row)
      const phase=random()*6, knot=board*(.22+.54*random())
      for(let n=0;n<40;n++){
        const lineY=(n+random())*row/40
        ctx.beginPath()
        for(let step=0;step<=24;step++){
          const px=step*board/24
          const swell=(1-lineY/row)*5*Math.exp(-((px-knot)**2)/580)
          const py=y+lineY+swell+1.35*Math.sin(px/37+phase+lineY*.09)
          if(step===0)ctx.moveTo(x+px,py);else ctx.lineTo(x+px,py)
        }
        ctx.strokeStyle=n%4===0?'rgba(65,36,19,.12)':'rgba(110,77,50,.07)'
        ctx.lineWidth=.45+random()
        ctx.stroke()
      }
      ctx.restore()
    }
  }
}
function porcelain(ctx,size,random){
  const tile=size/2
  ctx.fillStyle='#bcb9ad'
  ctx.fillRect(0,0,size,size)
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
    const x=i*tile,y=j*tile,v=242+Math.round(random()*8)
    ctx.fillStyle='rgb('+[v,v-1,v-4].join(',')+')'
    ctx.fillRect(x+1,y+1,tile-2,tile-2)
    for(let k=0;k<1400;k++){
      ctx.fillStyle=k%3?'rgba(111,106,96,.08)':'rgba(255,255,255,.28)'
      ctx.fillRect(x+2+random()*(tile-4),y+2+random()*(tile-4),random()*2.5+.5,.8)
    }
  }
}
function textile(ctx,size,random){
  ctx.fillStyle='#f3f0e9'
  ctx.fillRect(0,0,size,size)
  for(let i=0;i<size;i+=4){
    ctx.fillStyle='rgba(86,74,62,'+(.12+random()*.12)+')'
    ctx.fillRect(i,0,1,size)
    ctx.fillStyle='rgba(110,90,75,'+(.09+random()*.14)+')'
    ctx.fillRect(0,i,size,1)
  }
  for(let i=0;i<size;i+=4)for(let j=0;j<size;j+=8){
    ctx.fillStyle='rgba(255,255,255,.46)'
    ctx.fillRect(i,j+(i%8),2,3)
  }
}
function granite(ctx,size,random){
  ctx.fillStyle='#c5c8c4';ctx.fillRect(0,0,size,size)
  for(let i=0;i<22000;i++){
    const x=random()*size,y=random()*size,flake=.4+random()**3*2.5
    ctx.fillStyle=i%5===0?'rgba(255,255,248,.62)':i%3===0?'rgba(83,92,90,.52)':'rgba(130,139,136,.32)'
    ctx.fillRect(x,y,flake,flake*.7)
  }
  for(let i=0;i<9;i++){
    const y=random()*size
    ctx.beginPath();ctx.moveTo(-10,y)
    ctx.bezierCurveTo(size*.30,y+43,size*.58,y-11,size+12,y+40)
    ctx.strokeStyle='rgba(245,242,225,.19)'
    ctx.lineWidth=.5+random()*1.6;ctx.stroke()
  }
}
function pool(ctx,size){
  const pixels=ctx.createImageData(size,size)
  // Ondulações periódicas sobre a paginação da piscina. A textura estática
  // conserva o detalhe com a câmera parada e não mantém o WebGL redesenhando.
  const phase=2*Math.PI/size
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const a=x*phase,b=y*phase
    const wave=Math.sin(3*a+2*b+1.4*Math.sin(2*b-a))+.73*Math.cos(3*b-2*a+.9*Math.cos(a+2*b))
    const glint=Math.max(0,1-Math.abs(wave)*8)**2
    const grout=x%(size/8)<2||y%(size/8)<2?-9:0
    const v=6*Math.sin(a-b)+4*Math.cos(2*a+3*b)+grout+glint*30
    const i=(x+y*size)*4
    pixels.data.set([144+v,207+v*.67,207+v*.62,255],i)
  }
  ctx.putImageData(pixels,0,0)
}
export function swatch(kind){
  if(!swatches.has(kind)){
    const size=kind==='textile'?128:kind==='pool'?256:512
    const image=canvas(size),ctx=image.getContext('2d')
    const draw={oak,porcelain,textile,granite,pool}[kind]
    draw(ctx,size,generator(7023))
    swatches.set(kind,image)
  }
  const map=new T.CanvasTexture(swatches.get(kind))
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}

// Uma máscara de oclusão estática para todo o pavimento. O canal UV secundário
// mantém a sombra de contato no lugar quando o azimute da câmera muda.
const minX=-1.5,minZ=-2,extentX=13,extentZ=48,px=32
export const contactUV=(x,z)=>[(x-minX)/extentX,(z-minZ)/extentZ]
const contactImages=new Map()
// Projeção de uma caixa por uma luz ampla. A altura realça a diferença entre
// pés de cadeira, marcenaria e paredes, inclusive em GPUs sem sombras dinâmicas.
function projectedShadow(ctx,rect,height){
  const [x,z,x2,z2]=rect
  const dx=height*.56,dz=-height*.48
  const hull=[[x,z],[x+dx,z+dz],[x2+dx,z+dz],[x2+dx,z2+dz],[x2,z2],[x,z2]]
  ctx.beginPath()
  hull.forEach(([vx,vz],i)=>{
    const u=(vx-minX)*px,v=(vz-minZ)*px
    if(i===0)ctx.moveTo(u,v);else ctx.lineTo(u,v)
  })
  ctx.closePath();ctx.fill()
}
function windowLight(parts,image){
  // O canal verde contém a contribuição das janelas da própria planta. O
  // recorte por cômodo impede que a mesma luz atravesse uma parede adjacente.
  const field=canvas(image.width,image.height),ctx=field.getContext('2d')
  ctx.fillStyle='#707070';ctx.fillRect(0,0,field.width,field.height)
  ctx.scale(px,px);ctx.translate(-minX,-minZ)
  ctx.globalCompositeOperation='lighten'
  for(const unit of parts)for(const [ax,az,bx,bz] of unit.glazing){
    const alongX=bx-ax>bz-az,cx=(ax+bx)/2,cz=(az+bz)/2
    const reach=2.5,spread=Math.max(bx-ax,bz-az)*.58+.85
    for(const [,poly] of unit.rooms){
      const borders=poly.some(([x,z],i)=>{
        const [nx,nz]=poly[(i+1)%poly.length]
        return alongX?Math.abs(nz-z)<.01&&Math.abs(z-cz)<.19&&
          Math.min(x,nx)<=cx+.02&&Math.max(x,nx)>=cx-.02:
          Math.abs(nx-x)<.01&&Math.abs(x-cx)<.19&&Math.min(z,nz)<=cz+.02&&Math.max(z,nz)>=cz-.02
      })
      if(!borders)continue
      ctx.save();ctx.beginPath()
      poly.forEach(([x,z],i)=>{if(i===0)ctx.moveTo(x,z);else ctx.lineTo(x,z)})
      ctx.closePath();ctx.clip()
      ctx.translate(cx,cz);ctx.scale(alongX?spread:reach,alongX?reach:spread)
      const glow=ctx.createRadialGradient(0,0,0,0,0,1)
      glow.addColorStop(0,'#ffffff');glow.addColorStop(.32,'#f5f5f5')
      glow.addColorStop(.72,'#adadad');glow.addColorStop(1,'#707070')
      ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore()
    }
  }
  const target=image.getContext('2d'),map=target.getImageData(0,0,image.width,image.height)
  const light=ctx.getImageData(0,0,field.width,field.height).data
  for(let i=0;i<map.data.length;i+=4)map.data[i+1]=light[i]
  target.putImageData(map,0,0)
}

export function contactMap(floor,parts,core,roof,{studio=false}={}){
  const isRoof=floor===14
  const key=[isRoof,studio].join('/')
  if(!contactImages.has(key)){
    const silhouette=canvas(extentX*px,extentZ*px)
    const mask=silhouette.getContext('2d')
    mask.fillStyle='#121212'
    const paint=([x,z,x2,z2],inset=0)=>{
      mask.fillRect((x-minX+inset)*px,(z-minZ+inset)*px,(x2-x-inset*2)*px,(z2-z-inset*2)*px)
    }
    if(isRoof){roof.walls.forEach(wall=>paint(wall))}
    else{
      for(const unit of parts){
        unit.walls.forEach(wall=>paint(wall))
        for(const [kind,x,z,x2,z2] of unit.furniture){
          if(kind!=='shower')paint([x,z,x2,z2],Math.min(.08,(x2-x)*.12,(z2-z)*.12))
        }
      }
      core.walls.forEach(wall=>paint(wall))
    }
    const image=canvas(silhouette.width,silhouette.height),ctx=image.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,image.width,image.height)
    // A planta individual já recebe sombras no estúdio do renderizador 4K.
    if(!studio){
      const projection=canvas(image.width,image.height),shadow=projection.getContext('2d')
      shadow.fillStyle='#313938'
      if(isRoof)roof.walls.forEach(rect=>projectedShadow(shadow,rect,.67))
      else{
        core.walls.forEach(rect=>projectedShadow(shadow,rect,.67))
        const heights={bed:.41,sofa:.46,counter:.49,refrigerator:.67,sliding_wardrobe:.54,bedside:.31,
          vanity:.44,tv_console:.34,laundry:.46,laundry_sink:.44,toilet:.25,coffee_table:.28}
        for(const unit of parts){
          unit.walls.forEach(rect=>projectedShadow(shadow,rect,.67))
          for(const [kind,x,z,x2,z2] of unit.furniture){
            if(heights[kind])projectedShadow(shadow,[x,z,x2,z2],heights[kind])
          }
        }
      }
      ctx.filter='blur(2.5px)'
      ctx.globalAlpha=.40
      ctx.drawImage(projection,0,0)
    }
    // A mancha larga simula luz difusa junto aos móveis; a segunda deixa
    // uma penumbra curta no sentido oposto ao principal vão de luz.
    ctx.filter='blur(6px)'
    ctx.globalAlpha=.40
    ctx.drawImage(silhouette,4,5)
    for(const [blur,opacity] of [[10,.43],[3,.60]]){
      ctx.filter='blur('+blur+'px)'
      ctx.globalAlpha=opacity
      ctx.drawImage(silhouette,0,0)
    }
    if(!studio&&!isRoof)windowLight(parts,image)
    contactImages.set(key,image)
  }
  const map=new T.CanvasTexture(contactImages.get(key))
  map.flipY=false
  map.channel=1
  return map
}

// Almofadas e colchões compartilham uma malha com raio e abaulamento suaves.
export function paddedGeometry(){
  const geometry=new T.BoxGeometry(1,1,1,8,4,8)
  const p=geometry.attributes.position,n=geometry.attributes.normal
  const v=new T.Vector3(),centre=new T.Vector3(),normal=new T.Vector3()
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    centre.set(T.MathUtils.clamp(v.x,-.36,.36),T.MathUtils.clamp(v.y,-.22,.22),T.MathUtils.clamp(v.z,-.37,.37))
    normal.copy(v).sub(centre).normalize()
    v.set(centre.x+normal.x*.14,centre.y+normal.y*.28,centre.z+normal.z*.13)
    if(v.y>.2){
      v.y+=.05*Math.max(0,1-4*v.x*v.x)*Math.max(0,1-4*v.z*v.z)
      normal.x+=.2*v.x;normal.z+=.2*v.z;normal.normalize()
    }
    p.setXYZ(i,v.x,v.y,v.z)
    n.setXYZ(i,normal.x,normal.y,normal.z)
  }
  return geometry
}

// O tecido desce pelas laterais do colchão. As ondulações têm poucos centímetros
// em escala de apartamento e continuam legíveis sob qualquer posição de câmera.
export function duvetGeometry(){
  const geometry=new T.BoxGeometry(1,1,1,26,2,20)
  const p=geometry.attributes.position
  const smooth=T.MathUtils.smoothstep
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const hem=Math.max(smooth(Math.abs(x),.43,.5),smooth(z,.42,.5))
    const pleats=.075*Math.cos(31*x+3*Math.sin(4*z))+
      .075*Math.cos(18*z+3*x+1.7*Math.sin(6*x))+
      .19*Math.exp(-((z+.16+.14*Math.sin(5*x))**2)/.0017)
    const h=y>.4?.30+.11*Math.cos(x*5)*Math.cos(z*4)+pleats:y*.46
    p.setY(i,h-hem*(.58+.12*Math.sin(22*z+5*x)))
  }
  geometry.computeVertexNormals()
  return geometry
}

// Rebaixo contínuo de cuba. A borda capta luz, enquanto as faces internas
// curvas deixam ver a profundidade da louça ou do aço no corte e no render.
export function basinGeometry(){
  const positions=[],indices=[],colors=[],corners=48
  const rings=[[.5,.5,1],[.475,.36,.97],[.425,.27,.84],[.375,-.29,.71],[.25,-.45,.77],[.075,-.47,.81],[0,-.47,.81]]
  for(const [radius,y,v] of rings){
    for(let i=0;i<corners;i++){
      const a=2*Math.PI*i/corners,c=Math.cos(a),s=Math.sin(a)
      positions.push(Math.sign(c)*Math.abs(c)**.48*radius,y,Math.sign(s)*Math.abs(s)**.48*radius)
      colors.push(v,v,v)
    }
  }
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<corners;i++){
    const a=j*corners+i,b=j*corners+(i+1)%corners
    indices.push(a,a+corners,b,b,a+corners,b+corners)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Folha arqueada com nervura e duas faces inclinadas, legível também de cima.
export function leafGeometry(){
  const p=[],colors=[],idx=[]
  for(let j=0;j<=9;j++){
    const t=j/9,width=Math.max(.007,Math.sin(Math.PI*t)**.8)*.5
    const height=-.45+1.82*t-1.08*t*t
    p.push(-width,height-.12*width,t-.5,0,height+.1*width,t-.5,width,height-.24*width,t-.5)
    colors.push(.56,.70,.47,.90,.99,.75,.74,.87,.66)
    if(j===9)continue
    const a=j*3
    idx.push(a,a+3,a+1,a+1,a+3,a+4,a+1,a+4,a+2,a+2,a+4,a+5)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  return geo
}
