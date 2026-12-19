// Vista em corte registrada na mesma origem da maquete externa.
import * as T from './vendor/three.module.min.js'
import {W,Z} from './architecture.js'
import {typical,core,roof} from './section-plans.js'
import {basinGeometry,contactMap,contactUV,duvetGeometry,leafGeometry,paddedGeometry,swatch} from './section-materials.js'

const widthScale=W/10
const worldX=x=>(x-5)*widthScale
const wood=0xb78d6a, plaster=0xeae3d9, stone=0xb9b6ac
const rectangle=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]]

function contains(points,x,z){
  let inside=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}

// O realce é uma faixa com largura métrica. Segue cada reentrância da R07
// e mantém piso, paredes, aberturas e mobiliário visíveis durante a seleção.
function selectionBorder(outline){
  const path=outline.map(([x,z])=>new T.Vector2(worldX(x),z-Z))
  const positions=[],offsets=[],colors=[],triangles=[]
  const paint=new T.Color(),n=path.length
  const normals=path.map((point,i)=>{
    const edge=path[(i+1)%n].clone().sub(point).normalize()
    return new T.Vector2(-edge.y,edge.x)
  })
  for(const [halfWidth,level,tone] of [[.110,.716,0x424932],[.061,.720,0xd6ed64]]){
    const start=positions.length/3
    paint.setHex(tone)
    path.forEach((point,i)=>{
      const direction=normals[i].clone().add(normals[(i+n-1)%n]).normalize()
      const extent=halfWidth/Math.max(.32,direction.dot(normals[i]))
      for(const side of [-1,1]){
        positions.push(point.x,level,point.y)
        offsets.push(side*extent*direction.x,side*extent*direction.y)
        colors.push(paint.r,paint.g,paint.b)
      }
      const a=start+2*i,b=start+2*((i+1)%n)
      triangles.push(a,a+1,b,a+1,b+1,b)
    })
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('edgeOffset',new T.Float32BufferAttribute(offsets,2))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(triangles)
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const width={value:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.edgeWidth=width
    shader.vertexShader='attribute vec2 edgeOffset; uniform float edgeWidth;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.xz += edgeOffset * edgeWidth;')
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.userData.width=width
  mesh.visible=false
  return mesh
}

const perimeterColors={
  selected:[0x424932,0xd6ed64],
  sold:[0x65283b,0xd87681],
  excluded:[0x72555d,0xb8838b],
  soldSelected:[0x77263e,0xe1ef6b]
}
function markBorder(mesh,style){
  mesh.visible=!!style
  if(!style||mesh.userData.style===style)return
  const colors=mesh.geometry.getAttribute('color'),tones=perimeterColors[style].map(hex=>new T.Color(hex))
  for(let i=0;i<colors.count;i++){
    const tone=tones[i<colors.count/2?0:1]
    colors.setXYZ(i,tone.r,tone.g,tone.b)
  }
  colors.needsUpdate=true
  mesh.userData.style=style
  mesh.position.y=(style==='selected'||style==='soldSelected') ? .025 : 0
}

function badge(number,unit,selected,enabled){
  const canvas=document.createElement('canvas')
  const sold=unit?.status==='Vendido'
  canvas.width=sold?216:192;canvas.height=sold?140:84
  const ctx=canvas.getContext('2d')
  const status=unit?.pending?'Reservado':unit?.status
  const color=({'Disponível':'#a0edab','Reservado':'#ffc273','Vendido':'#f69c95'})[status]||'#b9c1c4'
  ctx.fillStyle=sold?(enabled?'#70283c':'#69434e'):selected?'#e4f469':enabled?'#243333':'#505758'
  ctx.strokeStyle=sold&&selected?'#ecfc72':selected?'#354023':'#f5f5e9'
  ctx.lineWidth=sold&&selected?7:4
  ctx.beginPath()
  ctx.roundRect(4,4,canvas.width-8,canvas.height-8,20)
  ctx.fill();ctx.stroke()
  ctx.textAlign='center';ctx.textBaseline='middle'
  if(sold){
    ctx.fillStyle='#fff'
    ctx.font='bold 58px system-ui,sans-serif'
    ctx.fillText(number,108,45)
    ctx.font='600 43px system-ui,sans-serif'
    ctx.fillText('Vendida',108,103)
  }else{
    ctx.fillStyle=enabled?color:'#b8bdba'
    ctx.beginPath();ctx.arc(25,42,9,0,Math.PI*2);ctx.fill()
    if(selected){ctx.strokeStyle='#344333';ctx.lineWidth=3;ctx.stroke()}
    ctx.font='bold 46px system-ui,sans-serif'
    ctx.fillStyle=selected?'#162a17':'#ffffff'
    ctx.fillText(number,108,42)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function createSection(floor,y,{unitEnd=null}={}){
  const single=unitEnd===null?null:typical.find(unit=>unit.end===unitEnd)
  if(unitEnd!==null&&(!single||!Number.isInteger(floor)||floor<4||floor>13))
    throw new RangeError('O render individual requer um final de 01 a 08 e um andar de 4 a 13.')
  const group=new T.Group()
  group.position.y=y
  const surfaces=[],items=new Map(),labels=[],footprints=[]
  const positions=[],colors=[],uv=[],uv1=[],indices=[[],[],[],[],[]]
  const vertexColor=new T.Color()
  function surface(points,level,color,pattern=0){
    const start=positions.length/3
    const path=points.map(([x,z])=>new T.Vector2(worldX(x),Z-z))
    vertexColor.setHex(color)
    path.forEach((pt,i)=>{
      positions.push(pt.x,level,-pt.y);colors.push(vertexColor.r,vertexColor.g,vertexColor.b)
      // Taco de 1,36 x 0,17 m, porcelanato de 0,60 m e trama do tapete.
      if(pattern===1)uv.push(-pt.y/2.72,pt.x/1.36)
      else{const repeat=pattern===4?2:pattern===3?.56:1.2;uv.push(pt.x/repeat,-pt.y/repeat)}
      uv1.push(...contactUV(...points[i]))
    })
    for(const tri of T.ShapeUtils.triangulateShape(path,[]))indices[pattern].push(...tri.map(i=>i+start))
  }
  function block(x,z,w,d,h,color,level=0,shape='box',rotation=0){
    if(!items.has(shape))items.set(shape,[])
    items.get(shape).push([worldX(x),level+h/2,z-Z,w*widthScale,h,d,color,rotation])
  }
  function walls(rects){
    for(const [x,z,x2,z2] of rects){
      const w=x2-x,d=z2-z
      block(x+w/2,z+d/2,w,d,.67,plaster)
      if(!single)block(x+w/2,z+d/2,w+.012,d+.012,.052,0xb9ad96,.014)
      block(x+w/2,z+d/2,w+.012,d+.012,.035,0x4f514f,.67)
    }
  }
  function joinery(unit){
    for(const [x,z,x2,z2,sill] of unit.glazing){
      const w=x2-x,d=z2-z,alongX=w>d,len=Math.max(w,d),cx=(x+x2)/2,cz=(z+z2)/2
      const rail=(at,segment,depth,height,tone,base=0,kind='metal')=>
        block(cx+(alongX?at:0),cz+(alongX?0:at),alongX?segment:depth,alongX?depth:segment,height,tone,base,kind)
      // Acima da altura do corte a esquadria aparece como projeção sobre o
      // peitoril. Aberturas baixas conservam seu pano de vidro à vista.
      const low=Math.min(sill??.63,.63),top=.696,center=0x526864
      if(low>.02)rail(0,len,Math.min(w,d),low,plaster,0,'box')
      rail(0,len+.025,Math.min(w,d)+.016,.022,0xcdc8b9,low)
      rail(0,len,.038,.019,center,low+.021)
      rail(0,len,.016,Math.max(.02,top-low-.026),0xa5c5c4,low+.026,'glass')
      rail(0,len,.044,.018,center,top-.015)
      for(const at of [-len/2+.015,len/2-.015])
        rail(at,.033,.045,top-low,center,low)
      if(len>.96)rail(0,.032,.056,top-low,center,low)
    }
    for(const [x,z,dx,dz,length,closedX,closedZ,angle] of unit.doors){
      const theta=T.MathUtils.degToRad(angle)
      const ux=closedX*Math.cos(theta)+dx*Math.sin(theta),uz=closedZ*Math.cos(theta)+dz*Math.sin(theta)
      const rot=-Math.atan2(uz,ux)
      const leaf=(distance,offset,w,d,h,tone,base,kind)=>
        block(x+distance*ux-offset*uz,z+distance*uz+offset*ux,w,d,h,tone,base,kind,rot)
      leaf(length/2,0,length,.045,.59,0xbea07c,.014,'timber')
      leaf(length/2,0,length-.04,.047,.031,0xd6bb98,.548,'timber')
      for(const side of [-1,1]){
        leaf(length-.081,side*.029,.033,.012,.057,0x96998d,.32,'metal')
        leaf(length-.12,side*.040,.11,.014,.018,0xd5d4c8,.351,'metal')
      }
    }
    for(const [x,z,x2,z2] of unit.platforms){
      const w=x2-x,d=z2-z
      block((x+x2)/2,(z+z2)/2,w,d,.075,0xb3b2a7,-.07)
      surface(rectangle(x,z,w,d),.014,0xc2c2b7,2)
      // Platibanda do equipamento técnico, com a cota de vinte centímetros.
      const edge=unit.end%2?x:x2
      block(edge,(z+z2)/2,.06,d,.20,0xc5c5bb)
      for(const zz of [z,z2])block((x+x2)/2,zz,w,.06,.20,0xc5c5bb)
    }
  }
  function rug(room,cx,cz,w,d,tone){
    if(!room)return
    // A tapearia fica inteiramente no cômodo e não atravessa os recortes da R07.
    for(const scale of [1,.91,.81,.7]){
      const rw=w*scale,rd=d*scale,x=cx-rw/2,z=cz-rd/2
      const outline=rectangle(x,z,rw,rd)
      if(![...outline,[cx,z],[cx,z+rd],[x,cz],[x+rw,cz]].every(([a,b])=>contains(room,a,b)))continue
      surface(outline,.029,0xc6b698,3)
      surface(rectangle(x+.042,z+.042,rw-.084,rd-.084),.033,tone,3)
      return
    }
  }
  function item([kind,x,z,x2,z2,angle,appliance,offset=0],rooms){
    const w=x2-x,d=z2-z,cx=x+w/2,cz=z+d/2
    // Eixos locais seguem a orientação de cada peça no modelo R07, inclusive
    // nos apartamentos espelhados. Coordenadas relativas incluem os braços.
    const sin=Math.round(Math.sin(angle)),cos=Math.round(Math.cos(angle))
    const across=sin?d:w,depth=sin?w:d
    function part(right,front,width,length,height,color,level=0,shape='box',twist=0){
      const oriented=shape==='drape'||twist!==0
      block(cx+cos*right*across+sin*front*depth,cz-sin*right*across+cos*front*depth,
        oriented?width*across:sin?length*depth:width*across,oriented?length*depth:sin?width*across:length*depth,
        height,color,level,shape,oriented?angle+twist:0)
    }
    function sink(top,metal){
      const w=.65,d=.64,edge=.075
      const tone=metal?0xaab5b0:0xf4f1e8
      part(0,0,w,d,edge,tone,top-.002,'basin')
      part(.03,.035,.061,.066,.003,0x696f68,top+.002,'round')
      part(.03,.035,.034,.033,.003,0xb1b3a8,top+.006,'round')
      part(0,-.368,.032,.038,.15,0xa5b4b2,top,'metal')
      part(0,-.278,.035,.21,.024,0xd4dbd5,top+.135,'metal')
      part(0,-.19,.035,.04,.041,0xacb6b1,top+.118,'metal')
      part(.07,-.37,.093,.016,.014,0xa2aea9,top+.039,'metal')
    }
    if(kind==='sofa'||kind==='bed'){
      const room=rooms.find(([,poly])=>contains(poly,cx,cz))?.[1]
      const bed=kind==='bed',offset=bed?.22:depth*.82
      const a=across*(bed?1.26:1.07),b=bed?depth:1.40
      rug(room,cx+sin*offset,cz+cos*offset,sin?b:a,sin?a:b,bed?0xddd2ba:0xd7cdb9)
    }
    switch(kind){
      case 'bed':
        part(0,0,.93,.96,.12,0x645444)
        part(0,0,.96,1,.13,0xb89a79,.10,'timber')
        part(0,-.48,1,.04,.51,0xb59172,0,'timber')
        part(0,0,.94,.97,.17,0xf3ecdc,.22,'soft')
        for(const side of [-1,1])part(side*.225,-.31,.40,.21,.108,0xfffaed,.39,'soft')
        part(0,.116,.979,.72,.100,0xe6dfcf,.355,'drape')
        part(0,-.18,.965,.085,.052,0xf6efdf,.411,'soft')
        part(0,.285,.99,.255,.081,0xa59a8b,.400,'drape')

        break
      case 'sofa':
        part(0,0,.91,.89,.11,0x967d64)
        part(0,0,1,.97,.22,0xcdbda7,.11,'soft')
        part(0,-.40,.94,.20,.39,0xd5c7b2,.26,'soft')
        for(const side of [-1,1]){
          part(side*.455,.02,.095,.86,.26,0xe1d4bd,.27,'soft')
          part(side*.203,.10,.392,.61,.14,0xece0cd,.31,'soft')
          part(side*.203,-.265,.397,.14,.23,0xe7d8c3,.37,'soft')
        }
        part(-.267,-.153,.22,.33,.17,0x99a07b,.43,'soft',-.23)
        part(.285,-.17,.17,.29,.15,0xc9ad8f,.43,'soft',.24)
        break
      case 'counter':
        part(0,0,.94,.86,.09,0x514f47)
        part(0,0,.985,.94,.38,wood,.08,'timber')
        for(const side of [-1,1]){
          part(side*.249,.468,.487,.022,.32,0xc3ab8b,.105,'timber')
          part(side*.249,.483,.12,.014,.012,0x726b5f,.374,'metal')
        }
        part(0,0,.999,.992,.042,0x343b38,.458)
        part(0,0,1,1,.034,0x565c58,.477,'stone')
        if(appliance==='hob'){
          const origin=T.MathUtils.clamp(offset/across,-.3,.3),a=Math.min(.59/across,.98)
          part(origin,0,a,.76,.018,0x282e2d,.505)
          for(const sx of [-1,1])for(const sz of [-1,1]){
            part(origin+sx*a*.23,sz*.18,a*.32,.25,.012,0x9b9c8f,.523,'round')
            part(origin+sx*a*.23,sz*.18,a*.23,.17,.014,0x252b2b,.529,'round')
          }
        }else if(appliance==='sink'){
          sink(.515,true)
        }
        break
      case 'tv_console':
        part(0,0,1,1,.34,wood,0,'timber');part(0,-.2,.83,.12,.32,0x343b37,.34)
        break
      case 'shower':
        part(0,0,.98,.98,.035,0xc6cdca)
        part(-.47,0,.016,1,.53,0xb6ccca,.036,'glass')
        part(0,-.47,1,.016,.53,0xb6ccca,.036,'glass')
        part(-.47,0,.024,1,.018,0x81938d,.558,'metal')
        part(0,-.47,1,.024,.018,0x81938d,.558,'metal')
        part(.08,.04,.08,.07,.01,0x7d8983,.038)
        break
      case 'toilet':
        part(0,.07,.68,.62,.12,0xe5e5dd,0,'round')
        part(0,.07,.90,.76,.15,0xf4f2e8,.10,'round')
        part(0,.09,.59,.46,.008,0xaebbb7,.253,'round')
        part(0,.07,.79,.65,.035,0xf9f8ef,.25,'rim')
        part(0,-.36,.91,.25,.47,0xf8f5e9,0,'ceramic')
        part(.18,-.37,.093,.065,.012,0xa6b2ac,.465,'metal')
        break
      case 'laundry_sink':case 'vanity':
        part(0,0,.95,.95,.40,kind==='vanity'?wood:0xdddcd3)
        part(0,0,1,1,.043,0xf6f3e9,.4,'ceramic')
        sink(.447,kind==='laundry_sink')
        break
      case 'laundry':
        part(0,0,.99,.97,.45,0xdadcd7)
        part(0,.068,.75,.71,.022,0x7b817e,.45,'round')
        part(0,.069,.665,.62,.020,0xa6b6b1,.465,'round')
        part(0,.069,.46,.43,.012,0x697c7a,.474,'round')
        part(0,-.377,.87,.15,.039,0xc4c8c1,.45)
        part(.26,-.37,.085,.083,.012,0x858f88,.486,'round')
        part(.08,-.37,.13,.058,.010,0x5b6764,.487)
        break
      case 'plant':
        part(0,0,.50,.50,.22,0x9e7658,0,'pot')
        part(0,0,.47,.47,.018,0x514636,.219,'round')
        for(let i=0;i<7;i++){
          const a=i*2.4,reach=.18+(i%3)*.025
          block(cx+Math.sin(a)*reach*w,cz+Math.cos(a)*reach*d,w*(.30+.06*(i%3)),d*.56,.20+i*.026,
               [0x69864a,0x8eaa66,0x637f52][i%3],.18,'leaf',a)
        }
        break
      case 'refrigerator':
        part(0,0,.99,.99,.67,0xb6bfbd,0,'ceramic')
        part(0,.445,.92,.04,.10,0x8c9a95,.45)
        break
      case 'sliding_wardrobe':
        part(0,0,1,1,.54,0xa68363,0,'timber')
        for(const side of [-1,1])part(side*.248,0,.488,.984,.031,0xc6ac8b,.54,'timber')
        break
      case 'dining':
        part(0,0,.26,.16,.36,0x816b51,0,'round')
        part(0,0,.81,.49,.046,0xc4a88a,.34,'round')
        for(const side of [-1,1]){
          part(0,side*.36,.23,.13,.16,0x7f715a,0,'round')
          part(0,side*.36,.54,.25,.07,0x9b9e76,.16,'soft')
          part(0,side*.46,.49,.054,.20,0x8b926c,.18,'soft')
          if(!single){
            part(0,side*.120,.32,.122,.007,0x776e5d,.386,'round')
            part(0,side*.120,.25,.101,.011,0xf3f1e9,.393,'round')
            part(0,side*.120,.18,.073,.002,0xdeddd4,.404,'round')
            part(side*.195,side*.120,.012,.079,.008,0x868d86,.389,'metal')
            part(side*.168,side*.042,.065,.034,.041,0xb7c5ba,.388,'round')
          }else part(0,side*.116,.23,.102,.011,0xeae8dc,.387,'round')
        }
        part(.20,0,.09,.06,.068,0x637850,.387,'leaf')
        break
      case 'coffee_table':
        part(0,0,.55,.55,.24,0x84765c,0,'round')
        part(0,0,.98,.98,.052,0xcfb398,.24,'round')
        part(-.12,.06,.25,.28,.032,0xe4dbca,.295)
        part(-.10,.055,.24,.25,.017,0x9b916e,.327)
        part(.17,-.12,.16,.16,.077,0x687259,.295,'round')
        break
      case 'bedside':
        part(0,0,1,1,.31,wood,0,'timber')
        part(0,0,.35,.35,.022,0x9a8870,.31,'round')
        part(0,0,.09,.09,.085,0x9a8870,.325,'round')
        part(0,0,.47,.47,.08,0xefe3ca,.39,'round')
        break
      default:block(cx,cz,w,d,.26,0xba9e79)
    }
  }
  function apartment(end,outline,spot){
    const number=String(floor*100+end)
    footprints.push({number,outline})
    const material=new T.SpriteMaterial({transparent:true,depthWrite:false,depthTest:false})
    const sprite=new T.Sprite(material)
    const border=selectionBorder(outline)
    group.add(border);surfaces.push(border)
    sprite.userData.border=border
    sprite.userData.screen=new T.Vector3()
    sprite.scale.set(2.9,1.27,1)
    sprite.position.set(worldX(spot[0]),1.12,spot[1]-Z)
    sprite.renderOrder=10
    sprite.userData.number=number
    labels.push(sprite)
    group.add(sprite)
  }
  // A base cobre também o corredor e as caixas de circulação. As projeções
  // frontais pertencem às respectivas unidades e seguem seu contorno próprio.
  if(single){
    const outline=single.outline.map(([x,z])=>[worldX(x),z-Z])
    group.userData.outline=outline
    const shape=new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z)))
    const edge=new T.ExtrudeGeometry(shape,{depth:.075,bevelEnabled:false})
    edge.rotateX(-Math.PI/2).translate(0,-.077,0)
    const plinth=new T.Mesh(edge,new T.MeshStandardMaterial({color:0xb7b2a8,roughness:.85}))
    plinth.castShadow=true
    group.add(plinth);surfaces.push(plinth)
  }else surface(rectangle(0,0,10,43.145),-.001,0xc5c6bd,2)
  if(floor===14){
    surface(roof.outline,.006,stone)
    for(const [kind,polygon] of roof.rooms)surface(polygon,.018,kind==='exterior'?0xd8bc98:0xdad8ce,2)
    surface(roof.deck,.03,wood,1)
    surface(roof.pool,.045,0xa4e4e7,4)
    walls(roof.walls)
    roof.units.forEach((outline,i)=>{
      surface(outline,.024,0xc4b299)
      apartment(i+1,outline,[i?7.6:2.4,40.2])
    })
  }else{
    for(const unit of single?[single]:typical){
      surface(unit.outline,.009,stone)
      for(const [type,polygon] of unit.rooms)surface(polygon,.022,type==='vinyl'?0xc7a17e:0xe0dcd0,type==='vinyl'?1:2)
      walls(unit.walls)
      for(const furniture of unit.furniture)item(furniture,unit.rooms)
      joinery(unit)
      const min=Math.min(...unit.outline.map(v=>v[1])),max=Math.max(...unit.outline.map(v=>v[1]))
      if(!single)apartment(unit.end,unit.outline,[unit.end%2?2.2:7.8,(min+max)/2])
    }
    if(!single){
      for(const polygon of core.floors)surface(polygon,.025,0xb8beb8,2)
      walls(core.walls)
    }
  }
  // As duas marchas e seu patamar são comuns aos pavimentos residenciais.
  if(!single)for(let i=0;i<9;i++){
    block(.72,30.4+i*.23,1.12,.045,.035,0x828681,.032)
    block(1.96,30.4+i*.23,1.12,.045,.035,0x828681,.032)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2))
  geometry.setIndex(indices.flat())
  let start=0
  indices.forEach((triangles,i)=>{if(triangles.length)geometry.addGroup(start,triangles.length,i);start+=triangles.length})
  geometry.computeVertexNormals()
  const oak=swatch('oak'),tile=swatch('porcelain'),fabric=swatch('textile')
  const linens=swatch('textile'),granite=swatch('granite')
  linens.repeat.set(4.5,5)
  const ao=contactMap(floor,typical,core,roof,{studio:!!single})
  const water=floor===14?swatch('pool'):null
  const maps=[null,oak,tile,fabric]
  if(water)maps.push(water)
  const materials=maps.map((map,i)=>new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,map,aoMap:ao,aoMapIntensity:1.65,roughness:[.86,.7,.58,.98,.23][i]
  }))
  for(const mat of materials){
    // Atenua também a primeira reflexão junto aos rodapés e pés do mobiliário.
    const withWindowLight=!single&&floor!==14
    mat.customProgramCacheKey=()=>withWindowLight?'di-section-janela':'di-section-contato'
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n vec2 roomLight = texture2D(aoMap,vAoMapUv).rg; diffuseColor.rgb *= mix(.46,1.,roomLight.r);'+
        (withWindowLight?'\n diffuseColor.rgb *= mix(vec3(.86,.90,.93),vec3(1.24,1.18,1.09),roomLight.g);':''))
    }
  }
  const slab=new T.Mesh(geometry,materials)
  // A cena externa continua com insolação. No corte mobiliado a cobertura
  // retirada para o observador ainda protege o interior das sombras das copas.
  slab.receiveShadow=floor===14
  group.add(slab);surfaces.push(slab)
  const transform=new T.Object3D()
  for(const [kind,rows] of items){
    let form
    if(kind==='soft'||kind==='ceramic')form=paddedGeometry()
    else if(kind==='drape')form=duvetGeometry()
    else if(kind==='basin')form=basinGeometry()
    else if(kind==='round')form=new T.CylinderGeometry(.5,.48,1,24)
    else if(kind==='leaf')form=leafGeometry()
    else if(kind==='pot')form=new T.CylinderGeometry(.5,.34,1,24)
    else if(kind==='rim')form=new T.LatheGeometry([new T.Vector2(.33,.1),new T.Vector2(.36,.44),new T.Vector2(.42,.5),
      new T.Vector2(.48,.35),new T.Vector2(.5,0),new T.Vector2(.47,-.45),new T.Vector2(.35,-.45),new T.Vector2(.33,.1)],32)
    else form=new T.BoxGeometry()
    const material=new T.MeshStandardMaterial({
      roughness:kind==='metal'?.26:kind==='ceramic'||kind==='rim'?.30:kind==='stone'?.48:kind==='timber'?.64:.91,
      metalness:kind==='metal'?.27:0,vertexColors:kind==='basin'||kind==='leaf',
      side:kind==='leaf'||kind==='basin'?T.DoubleSide:T.FrontSide,
      map:kind==='soft'||kind==='drape'?linens:kind==='timber'?oak:kind==='stone'?granite:null,
      ...(kind==='glass'?{transparent:true,opacity:.24,roughness:.18,depthWrite:false}:{})
    })
    const objects=new T.InstancedMesh(form,material,rows.length)
    rows.forEach(([x,y,z,w,h,d,color,rotation],i)=>{
      transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.y=rotation
      transform.updateMatrix()
      objects.setMatrixAt(i,transform.matrix);objects.setColorAt(i,vertexColor.setHex(color))
    })
    objects.castShadow=kind!=='glass';objects.receiveShadow=floor===14
    group.add(objects);surfaces.push(objects)
  }
  const rayPoint=new T.Vector3(),plane=new T.Plane(new T.Vector3(0,1,0),-y)
  return {
    group,
    sync(byNumber,state){
      for(const sprite of labels){
        const n=sprite.userData.number,u=byNumber.get(n)
        const enabled=!!u&&u.match!==false&&(!state.available||u.status==='Disponível')
        const selected=enabled&&u.id===state.selected,sold=u?.status==='Vendido'
        sprite.userData.enabled=enabled
        sprite.userData.pixelWidth=sold?(selected?56:52):(selected?47:40)
        sprite.userData.pixelHeight=sprite.userData.pixelWidth*(sold?140/216:84/192)
        markBorder(sprite.userData.border,sold?(selected?'soldSelected':enabled?'sold':'excluded'):selected?'selected':null)
        const key=[selected,enabled,u?.status,u?.pending].join('/')
        if(key===sprite.userData.key)continue
        sprite.userData.key=key
        sprite.material.map?.dispose()
        sprite.material.map=badge(n,u,selected,enabled)
        sprite.material.needsUpdate=true
      }
    },
    scaleLabels(camera,w,h){
      if(!group.visible||!labels.length)return
      camera.updateMatrixWorld()
      group.updateWorldMatrix(true,false)
      for(const label of labels){
        const d=label.userData
        const p=d.screen.copy(label.position).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
        d.worldPerPixel=2*Math.max(.01,-p.z)/(h*camera.projectionMatrix.elements[5])
        p.applyMatrix4(camera.projectionMatrix)
        p.x*=w/2;p.y*=h/2
        d.anchorX=p.x;d.anchorY=p.y;d.fit=1
      }
      // Em telas estreitas, aproveitar o lado livre de cada apartamento antes de
      // reduzir a fonte. A âncora da unidade permanece dentro da própria placa.
      for(let pass=0;pass<2;pass++)for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
        const a=labels[i].userData,b=labels[j].userData
        const dx=b.screen.x-a.screen.x,dy=b.screen.y-a.screen.y
        const gapX=(a.pixelWidth+b.pixelWidth)/2+3-Math.abs(dx)
        const gapY=(a.pixelHeight+b.pixelHeight)/2+3-Math.abs(dy)
        if(gapX<=0||gapY<=0)continue
        const horizontal=gapX<=gapY
        const axis=horizontal?'x':'y',anchor=horizontal?'anchorX':'anchorY',size=horizontal?'pixelWidth':'pixelHeight'
        const shift=(horizontal?gapX:gapY)/2*(Math.sign(horizontal?dx:dy)||1)
        a.screen[axis]=T.MathUtils.clamp(a.screen[axis]-shift,a[anchor]-.36*a[size],a[anchor]+.36*a[size])
        b.screen[axis]=T.MathUtils.clamp(b.screen[axis]+shift,b[anchor]-.36*b[size],b[anchor]+.36*b[size])
      }
      // Só em ângulos muito rasantes pode restar uma interseção após o afastamento.
      for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
        const a=labels[i].userData,b=labels[j].userData
        const horizontal=2*Math.max(0,Math.abs(a.screen.x-b.screen.x)-2)/(a.pixelWidth+b.pixelWidth)
        const vertical=2*Math.max(0,Math.abs(a.screen.y-b.screen.y)-2)/(a.pixelHeight+b.pixelHeight)
        const fit=Math.max(horizontal,vertical)
        a.fit=Math.min(a.fit,fit);b.fit=Math.min(b.fit,fit)
      }
      for(const label of labels){
        const d=label.userData,factor=d.worldPerPixel*d.fit
        label.center.set(.5-(d.screen.x-d.anchorX)/Math.max(1,d.fit*d.pixelWidth),
          .5-(d.screen.y-d.anchorY)/Math.max(1,d.fit*d.pixelHeight))
        label.scale.set(d.pixelWidth*factor,d.pixelHeight*factor,1)
        d.border.userData.width.value=T.MathUtils.clamp(d.worldPerPixel*19,.20,1.48)
      }
    },
    pick(raycaster){
      if(!group.visible)return null
      const hit=raycaster.intersectObjects(labels,false)[0]
      if(hit)return hit.object.userData.enabled?hit.object.userData.number:null
      if(!raycaster.ray.intersectPlane(plane,rayPoint))return null
      const x=rayPoint.x/widthScale+5,z=rayPoint.z+Z
      return footprints.find(unit=>contains(unit.outline,x,z))?.number??null
    },
    destroy(){
      group.removeFromParent()
      for(const sprite of labels){sprite.material.map?.dispose();sprite.material.dispose()}
      for(const m of surfaces){
        m.geometry.dispose()
        for(const material of Array.isArray(m.material)?m.material:[m.material]){
          material.dispose()
        }
        m.dispose?.()
      }
      for(const map of [oak,tile,fabric,linens,granite,ao])map.dispose()
      water?.dispose()
    }
  }
}
