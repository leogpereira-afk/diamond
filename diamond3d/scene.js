import * as T from './vendor/three.module.min.js'
import {architecture,shopFittings,manifest,L4,H} from './architecture.js?v=104'
import {facadeMarks} from './diamond-marks.js?v=104'
import {finishes,horizonVisible} from './finishes.js?v=104'
import {createSection} from './section.js?v=104'
import {streetDetails,streetParts,luminaires} from './street.js?v=104'

const rad=Math.PI/180, clamp=T.MathUtils.clamp
const vector=(...xyz)=>new T.Vector3(...xyz)
const direction=(az,el)=>vector(Math.sin(az*rad)*Math.cos(el*rad),Math.sin(el*rad),-Math.cos(az*rad)*Math.cos(el*rad))
const lime=0xefff52

export function nightGlass(unit,filtered,match){
  if(unit?.status==='Vendido')return 0xffc679
  return filtered&&!match?0x091524:0x1d3344
}

export function createScene(container,{onPick,onPreview,onError,onMove,onSpinChange}={}){
  let gl
  try{
    gl=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  }catch(err){
    onError?.(err)
    throw err
  }
  const canvas=gl.domElement
  canvas.setAttribute('aria-label','Diamond em 3D. Arraste para girar, use a roda ou pinça para aproximar e toque em uma unidade.')
  canvas.tabIndex=0
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab'
  container.appendChild(canvas)
  const world=new T.Scene(), camera=new T.PerspectiveCamera(31,1,.22,630)
  const finish=finishes(world)
  world.fog=new T.Fog(0xe3ebef,130,315)
  const key=new T.DirectionalLight(0xfff0d5,2.36), sky=new T.HemisphereLight(0xf1f8ff,0xc7bbb3,1.94)
  key.target.position.y=19
  world.add(key,key.target,sky)
  gl.shadowMap.enabled=true
  gl.shadowMap.type=T.PCFSoftShadowMap
  gl.shadowMap.autoUpdate=false
  key.castShadow=true
  const mapSize=window.innerWidth<780?1536:2048
  key.shadow.mapSize.set(mapSize,mapSize)
  Object.assign(key.shadow.camera,{left:-50,right:50,top:50,bottom:-50,near:1,far:228})
  key.shadow.normalBias=.032
  key.shadow.bias=-.00010
  const cells=manifest(), batches=new Map(), groups=new Map(), proxy=[]
  const cube=new T.BoxGeometry(), sphere=new T.IcosahedronGeometry(.5,2)
  const round=new T.CylinderGeometry(.5,.5,1,14), frond=new T.SphereGeometry(.5,22,7)
  // Prisma triangular com a cumeeira no eixo Z, normalizado como os volumes dos lotes.
  const roof=new T.CylinderGeometry(.5,.5,1,3).rotateX(-Math.PI/2).translate(0,-.125,0).scale(2/Math.sqrt(3),4/3,1)
  const urban=streetParts()
  const parts={leaf:sphere,round,palm:frond,roofs:roof,...urban}
  const verts=sphere.attributes.position
  for(let i=0;i<verts.count;i++){
    const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i)
    const a=1+.145*Math.sin(x*41+y*68-z*13)
    verts.setXYZ(i,a*x,a*y,a*z)
    sphere.attributes.normal.setXYZ(i,2*x,2*y,2*z)
  }
  const blades=frond.attributes.position
  for(let i=0;i<blades.count;i++){
    const x=blades.getX(i),z=blades.getZ(i)
    const tip=x+.5
    blades.setY(i,blades.getY(i)*.069+.59*(1.-4*x*x)-x*.32-.23*Math.abs(z)-.22*tip**3)
    blades.setZ(i,z*(1.12-.77*tip))
  }
  frond.computeVertexNormals()
  const scratch=new T.Object3D()
  function box(x,y,z,w,h,d,color,kind='trim',number=null,rot=0){
    if(!batches.has(kind))batches.set(kind,[])
    batches.get(kind).push({x,y,z,w,h,d,color,number,rot})
  }
  architecture(box,cells)
  // A paisagem compartilha materiais com a torre; só as instâncias do edifício
  // participam do corte. O índice original continua válido no raycast da fachada.
  const buildingCounts=new Map([...batches].map(([kind,rows])=>[kind,rows.length]))
  const cutContext={value:0},contextTone={value:new T.Color()}
  landscape(box)
  streetDetails(box)
  for(const [kind,rows] of batches){
    const material=surface(kind)
    finish.apply(material,kind)
    if(!buildingCounts.has(kind)||['ground','garden','leaf','round','palm'].includes(kind)){
      const setup=material.onBeforeCompile
      material.customProgramCacheKey=()=>kind+'-section-context'
      material.onBeforeCompile=shader=>{
        setup.call(material,shader)
        shader.uniforms.cutContext=cutContext
        shader.uniforms.contextTone=contextTone
        shader.fragmentShader='uniform float cutContext; uniform vec3 contextTone;\n'+shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          'outgoingLight=mix(outgoingLight,contextTone,.69*cutContext);\n#include <opaque_fragment>')
      }
    }
    const mesh=new T.InstancedMesh(parts[kind]||cube,material,rows.length)
    mesh.name=kind
    mesh.castShadow=!['ground','window','shopglass','rail','water','horizon','accent','blocks','roofs','street','runningLight','borderPlant'].includes(kind)
    mesh.receiveShadow=kind!=='window'&&kind!=='shopglass'
    rows.forEach(({x,y,z,w,h,d,color,rot},i)=>{
      scratch.position.set(x,y,z)
      scratch.scale.set(w,h,d)
      scratch.rotation.set(0,rot,kind==='palm' ? .21+.42*Math.sin(rot*.55) : 0,'YXZ')
      scratch.updateMatrix()
      mesh.setMatrixAt(i,scratch.matrix)
      mesh.setColorAt(i,new T.Color(color))
    })
    groups.set(kind,mesh)
    world.add(mesh)
  }
  const signage=facadeMarks()
  const lights=luminaires()
  world.add(signage.group,lights)
  const shopCenter=vector(.9,1.6,24.6)
  let fittings=null
  function showFittings(visible){
    if(visible&&!fittings){
      fittings=new T.Group()
      const rows={box:[],round:[]}
      shopFittings((x,y,z,w,h,d,color,shape='box')=>rows[shape].push({x,y,z,w,h,d,color}))
      for(const [shape,items] of Object.entries(rows)){
        const mesh=new T.InstancedMesh(shape==='round'?round:cube,groups.get('shopfinish').material,items.length)
        items.forEach(({x,y,z,w,h,d,color},i)=>{
          scratch.position.set(x,y,z)
          scratch.rotation.set(0,0,0)
          scratch.scale.set(w,h,d)
          scratch.updateMatrix()
          mesh.setMatrixAt(i,scratch.matrix)
          mesh.setColorAt(i,new T.Color(color))
        })
        fittings.add(mesh)
      }
      world.add(fittings)
    }
    if(fittings)fittings.visible=visible
  }
  for(const cell of cells.values()){
    for(const [x,y,z,w,h,d] of cell.volumes){
      proxy.push({number:cell.number,bounds:new T.Box3().setFromCenterAndSize(vector(x,y,z),vector(w,h,d))})
    }
  }
  const edges=new T.EdgesGeometry(cube),outline=new T.Group()
  const markerMat=new T.MeshBasicMaterial({color:lime,transparent:true,opacity:.12,depthWrite:false})
  const lineOnly=markerMat.clone()
  lineOnly.visible=false
  const borderMat=new T.LineBasicMaterial({color:lime})
  for(let i=0;i<3;i++){
    const fill=new T.Mesh(cube,markerMat)
    fill.add(new T.LineSegments(edges,borderMat))
    outline.add(fill)
  }
  world.add(outline)
  const previewMat=new T.MeshBasicMaterial({color:0x57dfb1,transparent:true,opacity:.20,depthWrite:false})
  const previewBorder=new T.LineBasicMaterial({color:0x91ffdd,toneMapped:false})
  let previewId=null,hoverFrame=0,hoverEvent=null
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let state={units:[],night:false,available:false,selected:null,surroundings:false,sun:null,spin:false,sectionFloor:null}
  let byNumber=new Map(), byId=new Map(), frame=0, paused=false, disposed=false, stopped=false
  let motion=null, w=0,h=0,cam,home=true,framed=true,previous=0,quality=1,slow=0, inset=0
  let section=null,departingSection=null,exterior=null,sectionFramed=false,cutMotion=null,cutHeight=51
  function sectionView(){
    const landscape=w/h>1.17
    const base=landscape?94:176,elevation=landscape?65:72
    const azimuth=Math.cos((cam.azimuth-base)*rad)>=0?base:base+180
    const out=direction(azimuth,elevation)
    const right=vector(0,1,0).cross(out).normalize(),up=out.clone().cross(right)
    const slope=Math.tan(camera.fov*rad/2)
    const roomX=clamp(1-(w<550?94:125)/w,.68,.90)
    const roomY=clamp(1-(h<440?88:100)/h,.58,.88)
    let distance=0
    for(const x of [-6,6])for(const z of [-22.6,22.6])for(const y of [0,1.6]){
      const p=vector(x,y,z)
      distance=Math.max(distance,p.dot(out)+Math.max(Math.abs(p.dot(right))/(slope*camera.aspect*roomX),Math.abs(p.dot(up))/(slope*roomY)))
    }
    return {x:0,y:section.group.position.y,z:.48,azimuth,elevation,distance}
  }
  function cutBuilding(height){
    signage.cut(height)
    for(const [kind,count] of buildingCounts){
      const mesh=groups.get(kind),rows=batches.get(kind)
      let first=count,last=-1
      for(let i=0;i<count;i++){
        const {x,y,z,w,h,d,rot}=rows[i]
        const bottom=y-h/2,visibleHeight=clamp(height-bottom,0,h)
        if(visibleHeight===clamp(cutHeight-bottom,0,h))continue
        first=Math.min(first,i)
        last=i
        scratch.position.set(x,bottom+visibleHeight/2,z)
        // Não degenerar a matriz normal das instâncias removidas.
        if(!visibleHeight)scratch.position.y=-1000
        scratch.scale.set(w,visibleHeight||h,d)
        scratch.rotation.set(0,rot,0)
        scratch.updateMatrix()
        mesh.setMatrixAt(i,scratch.matrix)
      }
      if(last>=first){
        mesh.instanceMatrix.addUpdateRange(first*16,(last-first+1)*16)
        mesh.instanceMatrix.needsUpdate=true
      }
    }
    cutHeight=height
    if(section){
      const above=height-section.group.position.y
      section.group.visible=above>=-.035&&above<1.35
    }
    if(departingSection&&height>departingSection.group.position.y+1.35){
      departingSection.destroy()
      departingSection=null
    }
    gl.shadowMap.needsUpdate=true
  }
  function cutTo(to,duration){
    cutMotion=null
    const tone=section?1:0
    if(reduced.matches||paused||Math.abs(cutHeight-to)<.05){
      cutContext.value=tone
      cutBuilding(to)
      return
    }
    if(section)section.group.visible=Math.abs(cutHeight-section.group.position.y)<.04
    cutMotion={from:cutHeight,to,fromTone:cutContext.value,tone,start:performance.now(),duration}
  }
  function switchSection(floor){
    const previousCut=section && {
      height:section.group.position.y,
      camera:{...(motion?.to||cam)},
      framed:sectionFramed
    }
    departingSection?.destroy()
    departingSection=null
    if(floor===null&&section?.group.visible)departingSection=section
    else section?.destroy()
    section=null
    sectionFramed=false
    if(floor!==null){
      if(!exterior)exterior=motion?.restore||{camera:{...cam},home,framed}
      const cut=L4+(floor-4)*H+.12
      section=createSection(floor,cut+.016)
      world.add(section.group)
      section.sync(byNumber,state)
      outline.visible=false
      const duration=previousCut?clamp(340+Math.abs(cut-cutHeight)*10,370,680):790
      cutTo(cut,duration)
      if(previousCut){
        const target=previousCut.camera
        target.y+=section.group.position.y-previousCut.height
        fly(target,false,duration)
        sectionFramed=previousCut.framed
      }else{
        fly(sectionView(),false,850,undefined,'enter')
        sectionFramed=true
      }
    }else{
      outline.visible=true
      cutTo(51,660)
      if(exterior){
        const saved=exterior
        exterior=null
        fly(saved.camera,false,730,()=>{home=saved.home;framed=saved.framed},'leave')
        if(motion)motion.restore=saved
      }
    }
  }
  function fit(az=camera.aspect<.8?197:205,el=5.15){
    // Reserva o espaço dos controles fixos acima e abaixo da maquete.
    const y=h<435?20.8:22.15,z=-4*Math.cos(az*rad)
    const room=clamp(1-114/h,.50,.862)
    const out=direction(az,el),right=vector(0,1,0).cross(out).normalize(), up=out.clone().cross(right)
    const slope=Math.tan(camera.fov*rad/2)
    let dist=0
    for(const [sx,sy,sz,cz] of [[7.5,8.7,28,0],[5.8,44.5,22.7,0],[5,48.12,3,11]]){
      for(const x of [-sx,sx])for(const level of [sy,sy===8.7?0:10.6])for(const depth of [-sz,sz]){
        const p=vector(x,level-y,depth+cz-z)
        dist=Math.max(dist,p.dot(out)+Math.max(Math.abs(p.dot(right))/(slope*camera.aspect*.88),Math.abs(p.dot(up))/(slope*room)))
      }
    }
    return {azimuth:az,elevation:el,distance:dist,x:0,y,z}
  }
  function resize(){
    if(disposed)return
    clearPreview()
    w=Math.max(1,container.clientWidth)
    h=Math.max(1,container.clientHeight)
    gl.setPixelRatio(Math.min(2.2,Math.max(1.18,window.devicePixelRatio||1),Math.sqrt(4200000/(w*h)))*quality)
    gl.setSize(w,h,false)
    camera.aspect=w/h
    const controls=container.parentElement?.querySelector('.d-camera')
    inset=controls&&w<520&&h<440 ? Math.min(w*.11,controls.offsetWidth*.43) : 0
    camera.updateProjectionMatrix()
    if(section&&sectionFramed&&!motion)cam=sectionView()
    else if(!cam||home){cam=fit();motion=null}
    else if(framed&&!motion)cam=fit(cam.azimuth,cam.elevation)
    request()
  }
  let captureFrame=null
  function request(){
    if(!frame&&!paused&&!disposed&&!document.hidden)frame=requestAnimationFrame(draw)
  }
  function draw(t){
    frame=0
    if(disposed||paused||document.hidden)return
    try{
      const dt=previous?t-previous:0
      previous=t
      if(cutMotion){
        const {start,duration,from,to,fromTone,tone}=cutMotion
        const k=clamp((t-start)/duration,0,1)
        const p=T.MathUtils.smootherstep(k,0,1)
        cutContext.value=T.MathUtils.lerp(fromTone,tone,p)
        const level=T.MathUtils.lerp(from,to,p)
        if(k===1){cutBuilding(to);cutMotion=null}
        else if(Math.abs(level-cutHeight)>=.06)cutBuilding(level)
      }
      if(motion){
        const k=clamp((t-motion.start)/motion.duration,0,1),p=T.MathUtils.smootherstep(k,0,1)
        const {from,to,stage}=motion
        for(const field of Object.keys(cam))cam[field]=T.MathUtils.lerp(from[field],to[field],p)
        cam.distance=from.distance*Math.pow(to.distance/from.distance,p)
        if(stage==='enter'||stage==='leave'){
          const tilt=stage==='enter'?T.MathUtils.smootherstep(k,0,.84):T.MathUtils.smootherstep(k,.16,1)
          cam.elevation=T.MathUtils.lerp(from.elevation,to.elevation,tilt)
        }
        if(k>=1){const finishMotion=motion.done;cam={...to};motion=null;finishMotion?.()}
      }else if(state.spin&&!stopped){
        orbit(Math.min(dt,60)*.009)
      }
      if(framed&&!motion)cam=fit(cam.azimuth,cam.elevation)
      const {x,y,z,azimuth,elevation,distance}=cam
      // Desloca o ponto visado ao abrir a ficha em telas pequenas, liberando o canto dos botões.
      if(section&&inset)camera.setViewOffset(w,h,inset*.65,0,w,h)
      else if(inset&&state.selected&&!section&&distance<75)camera.setViewOffset(w,h,inset,0,w,h)
      else if(camera.view?.enabled)camera.clearViewOffset()
      const target=vector(x,y,z)
      camera.position.copy(direction(azimuth,elevation)).multiplyScalar(distance).add(target)
      showFittings(!section&&camera.position.z>20&&camera.position.distanceToSquared(shopCenter)<110**2)
      lights.visible=state.night&&!section&&!departingSection
      camera.lookAt(target)
      section?.scaleLabels(camera,w,h)
      world.fog.near=Math.max(48,distance+6)
      world.fog.far=world.fog.near+136
      const roofOpen=y>39&&elevation>34
      const canopy=groups.get('canopy')
      if(canopy.visible===roofOpen){canopy.visible=!roofOpen;gl.shadowMap.needsUpdate=true}
      gl.render(world,camera)
      // Copiar antes de o WebGL liberar o buffer, sem reter quadros na navegação normal.
      captureFrame?.(canvas,state.night)
      onMove?.({...cam},{spin:state.spin&&!stopped})
      if(motion||cutMotion||(state.spin&&!stopped)){
        if(dt>40&&dt<250&&quality>.65&&++slow>=12){
          quality*=.8
          slow=0
          resize()
        }
        request()
      }else{
        previous=0
        // A resolução adaptativa só se aplica em movimento. Restaura o detalhe ao parar.
        if(quality<1){quality=1;slow=0;resize()}
      }
    }catch(e){
      paused=true
      onError?.(e)
    }
  }
  function updateColors(){
    const night=state.night, active=state.available||state.units.some(u=>u.match===false)
    finish.setFilter(active&&!night)
    for(const kind of ['window','rail']){
      const mesh=groups.get(kind)
      batches.get(kind).forEach(({color,number},i)=>{
        const u=byNumber.get(number), match=u&&u.match!==false&&(!state.available||(u.status==='Disponível'&&!u.pending))
        const tinted=new T.Color(color).multiplyScalar(.72+(i*97%13)/23)
        // No escuro o vermelho máximo é reservado à janela vendida. Um filtro
        // só escurece as demais unidades, sem converter uma reserva em luz.
        if(night)tinted.setHex(nightGlass(u,active,match))
        else if(active&&match){
          const accent=u.pending||u.status==='Reservado'?0xf8b641:u.status==='Vendido'?0xe77562:u.status==='Disponível'?0x99db83:0xb5bfc8
          tinted.setHex(accent)
        }else if(active)tinted.multiplyScalar(.52)
        mesh.setColorAt(i,tinted)
      })
      mesh.instanceColor.needsUpdate=true
    }
    updateOutline()
    section?.sync(byNumber,state)
  }
  function updateOutline(){
    const selected=byId.get(previewId??state.selected)
    const chosen=selected&&selected.status!=='Vendido'?cells.get(selected.number):null
    outline.children.forEach((m,i)=>{
      const v=chosen?.volumes[i]
      m.visible=!!v
      if(!v)return
      m.material=previewId?previewMat:chosen.number==='LOJA'?lineOnly:markerMat
      m.children[0].material=previewId?previewBorder:borderMat
      const [x,y,z,w,h,d]=v
      m.position.set(x,y,z)
      m.scale.set(w+.21,h+.018,d+.21)
    })
  }
  function light(){
    const n=state.night,s=state.sun||{azimuth:200,altitude:31}
    const sunUp=clamp(s.altitude/20,0,1)
    key.position.copy(direction(s.azimuth,Math.max(.1,s.altitude))).multiplyScalar(107).add(key.target.position)
    finish.setLight(n,direction(s.azimuth,s.altitude))
    key.intensity=n ? 1.10 : 2.72*sunUp
    key.color.setHex(n?0x91b2eb:s.altitude<18?0xffc383:0xffe4c6)
    sky.intensity=n ? .72 : .92+sunUp*.48
    sky.color.setHex(n?0x7391ca:0xdcedff)
    sky.groundColor.setHex(n?0x61546d:0xbdb5b4)
    world.fog.color.setHex(n?0x232f44:0xb4c4cf)
    contextTone.value.setHex(n?0x344459:0xd3d6d0)
    canvas.style.background=n?'linear-gradient(#071321,#1b2d43 24%,#1b2d43)':'linear-gradient(#99bad6,#e6eff3 27%,#e6eff3)'
    const city=groups.get('city')
    // Mantém os volumes como oclusores solares mesmo quando ocultos.
    city.visible=city.castShadow=!!state.sun||state.surroundings
    city.material.colorWrite=city.material.depthWrite=state.surroundings
    // A base urbana é um desenho de contexto sem projeção de sombras.
    groups.get('blocks').visible=!state.surroundings&&!state.sun
    groups.get('roofs').visible=groups.get('blocks').visible
    gl.shadowMap.needsUpdate=true
  }
  function set(patch){
    if(disposed)return
    const prev=state
    state={...state,...patch}
    const floor=state.sectionFloor
    state.sectionFloor=Number.isInteger(floor)&&floor>=4&&floor<=14?floor:null
    if(state.units!==prev.units){
      byId=new Map(state.units.map(u=>[u.id,u]))
      byNumber=new Map(state.units.map(u=>[u.number,u]))
    }
    if(!state.previewEnabled||!selectable(byId.get(previewId))||state.spin)clearPreview()
    if(prev.spin!==state.spin){
      stopped=false
      if(state.spin){
        home=false
        motion=null
        if(reduced.matches)stop()
      }
    }
    if(prev.night!==state.night||prev.surroundings!==state.surroundings||prev.sun!==state.sun)light()
    if(prev.sectionFloor!==state.sectionFloor)switchSection(state.sectionFloor)
    if(prev.units!==state.units||prev.night!==state.night||prev.available!==state.available||prev.selected!==state.selected)updateColors()
    request()
  }
  function stop(){
    motion=null
    home=false
    if(state.spin&&!stopped){state.spin=false;stopped=true;onSpinChange?.(false)}
  }
  // Na tomada de rua, o olhar sobe a partir da altura do pedestre.
  // Limite pela altura do observador, também ao afastar a câmera com pinça.
  function tiltLimit(pose){
    if(section)return 30
    if(pose.y>7||Math.hypot(pose.x,pose.z)<21)return 1
    return Math.asin(clamp((1.54-pose.y)/pose.distance,-.24,1))/rad
  }
  function fly(to,instant=false,duration=440,done,stage){
    clearPreview()
    stop()
    framed=false
    sectionFramed=false
    const end={...cam}
    for(const k of Object.keys(cam))if(Number.isFinite(to?.[k]))end[k]=to[k]
    end.distance=clamp(end.distance,section?6:7,250)
    end.elevation=clamp(end.elevation,tiltLimit(end),86)
    const turn=T.MathUtils.euclideanModulo(end.azimuth-cam.azimuth+180,360)-180
    if(instant||reduced.matches||paused){cam=end;done?.()}
    else{
      cam.azimuth=end.azimuth-turn
      motion={from:{...cam},to:end,start:performance.now(),duration,done,stage}
    }
    request()
  }
  function focus(id,{ground=false}={}){
    if(container.clientWidth!==w||container.clientHeight!==h)resize()
    const c=cells.get(ground?'LOJA':byId.get(id)?.number),portrait=Math.max(1,1/camera.aspect)
    if(section){
      if(c?.floor!==state.sectionFloor)return false
      const pose=motion?.to||cam
      fly({...pose,x:c.s*2.45,y:section.group.position.y,z:c.mid,
        distance:Math.min(pose.distance,Math.max(27,32/camera.aspect))},false,450)
      return true
    }
    // A perspectiva arquitetônica vê a placa do hall e o interior da loja na mesma tomada.
    if(ground){
      const distance=Math.max(23.4,34.6/camera.aspect)
      const y=Math.max(4.08,.173*distance-1.)
      fly({azimuth:168,elevation:Math.asin((2.58-y)/distance)/rad,distance,x:-.48,y,z:26})
    }
    else if(id==='pool')fly({azimuth:98,elevation:74,distance:31*portrait,x:2.12,y:42.43,z:-1.88})
    else if(id==='sun')fly({azimuth:223,elevation:46,distance:Math.max(134,fit().distance*1.3),x:0,y:12,z:0})
    else if(c){
      const [x,y,z]=c.anchor
      const shop=c.floor===0
      const distance=shop?Math.max(22,32/camera.aspect):Math.max(22,28/camera.aspect)
      fly({azimuth:c.azimuth,elevation:shop?2:7,distance,x:shop?0:x,y:shop?2.86:y,z:c.d&&!c.front?z+.4*(c.mid-z):z})
    }else return false
    return true
  }
  function zoom(factor,point,instant=false){
    if(!Number.isFinite(factor)||factor<=0)return
    const base=motion?.stage==='zoom'&&!instant?motion.to.distance:cam.distance
    const minimum=section?6:cam.y>40||Math.abs(cam.x)>3||cam.z>21?8:Math.min(32,cam.distance)
    const to={distance:clamp(base/factor,minimum,245)}
    if(section&&point){
      pointRay(point.x,point.y)
      const floorPlane=new T.Plane(vector(0,1,0),-section.group.position.y)
      const aim=ray.ray.intersectPlane(floorPlane,vector())
      if(aim){
        const amount=1-to.distance/cam.distance
        to.x=clamp(cam.x+(aim.x-cam.x)*amount,-6,6)
        to.z=clamp(cam.z+(aim.z-cam.z)*amount,-22,22)
      }
    }
    fly(to,instant,135,undefined,'zoom')
  }
  function orbit(delta){
    cam.azimuth=T.MathUtils.euclideanModulo(cam.azimuth+delta,360)
    if(section){sectionFramed=false;return}
    // A câmera e o alvo giram juntos para preservar a distância ao edifício
    // e a posição do detalhe na tela desde o primeiro movimento.
    if(framed||(cam.y>=40&&cam.elevation>34))return
    const {x,z}=cam,angle=delta*rad
    cam.x=x*Math.cos(angle)-z*Math.sin(angle)
    cam.z=z*Math.cos(angle)+x*Math.sin(angle)
  }
  const ray=new T.Raycaster()
  const hitPoint=vector(),pointer=new T.Vector2(),towerBounds=new T.Box3()
  for(const p of proxy)towerBounds.union(p.bounds)
  towerBounds.expandByScalar(.35)
  function pointRay(x,y){
    const bounds=canvas.getBoundingClientRect()
    ray.setFromCamera(pointer.set((x-bounds.left)*2/bounds.width-1,1-(y-bounds.top)*2/bounds.height),camera)
  }
  function selectable(unit){
    return unit&&unit.status!=='Vendido'&&unit.match!==false&&(!state.available||unit.status==='Disponível')
  }
  function exteriorTarget(){
    const hits=ray.intersectObjects([...groups.values()].filter(m=>m.visible&&m.material.colorWrite),false)
    const hit=hits.find(h=>h.object.name!=='horizon'||horizonVisible(camera.position,h.point))
    if(!hit)return
    let number=batches.get(hit.object.name)[hit.instanceId].number
    if(!number){
      let nearest=hit.distance+.1
      for(const p of proxy){
        const v=ray.ray.intersectBox(p.bounds,hitPoint)
        if(!v)continue
        const dist=v.distanceTo(camera.position)
        if(dist<nearest){number=p.number;nearest=dist}
      }
    }
    if(number==='pool')return 'pool'
    const unit=byNumber.get(number)
    return selectable(unit)?unit.id:null
  }
  function pick(e){
    if(cutMotion)return
    pointRay(e.clientX,e.clientY)
    if(section){
      const unit=byNumber.get(section.pick(ray))
      if(unit&&unit.floor===state.sectionFloor)onPick?.(unit.id)
      return
    }
    const target=exteriorTarget()
    if(target)onPick?.(target)
  }
  function previewUnit(id){
    const unit=byId.get(id)
    const next=state.previewEnabled&&unit?.floor>0&&selectable(unit)?unit.id:null
    if(next===previewId)return
    previewId=next
    updateOutline()
    const cell=next&&cells.get(unit.number)
    const anchor=cell?vector(...cell.anchor).project(camera):null
    onPreview?.(next,anchor&&{x:(1+anchor.x)*w/2,y:(1-anchor.y)*h/2})
    request()
  }
  function clearPreview(){
    cancelAnimationFrame(hoverFrame)
    hoverFrame=0
    hoverEvent=null
    previewUnit(null)
    if(canvas.style.cursor==='pointer')canvas.style.cursor='grab'
  }
  function hover(){
    hoverFrame=0
    if(!hoverEvent)return
    pointRay(hoverEvent.clientX,hoverEvent.clientY)
    previewUnit(ray.ray.intersectsBox(towerBounds)?exteriorTarget():null)
    canvas.style.cursor=previewId?'pointer':'grab'
  }
  const events=new AbortController()
  const listen=(el,event,callback)=>el.addEventListener(event,callback,{signal:events.signal,passive:false})
  const pointers=new Map()
  let drag=false,span=0,origin
  const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
  listen(canvas,'pointerdown',e=>{
    if(e.button!==0)return
    clearPreview()
    if(state.spin)stop()
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor='grabbing'
    origin={x:e.clientX,y:e.clientY}
    pointers.set(e.pointerId,origin)
    drag=pointers.size>1
    if(drag)span=gap()
  })
  listen(canvas,'pointermove',e=>{
    const old=pointers.get(e.pointerId)
    if(!old){
      if(e.pointerType==='mouse'&&!e.buttons&&!pointers.size&&state.previewEnabled&&!state.spin&&!motion&&!cutMotion&&!paused){
        hoverEvent=e
        if(!hoverFrame)hoverFrame=requestAnimationFrame(hover)
      }
      return
    }
    const curr={x:e.clientX,y:e.clientY}
    if(!drag&&Math.hypot(curr.x-origin.x,curr.y-origin.y)<6)return
    stop()
    drag=true
    pointers.set(e.pointerId,curr)
    if(pointers.size>1){
      const next=gap()
      if(next>8&&span>8){
        const [a,b]=pointers.values()
        zoom(next/span,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},true)
      }
      span=next
    }else{
      orbit((curr.x-old.x)*.34)
      cam.elevation=clamp(cam.elevation+(curr.y-old.y)*.19,tiltLimit(cam),85)
      request()
    }
  })
  function end(e){
    if(!pointers.delete(e.pointerId))return
    if(!pointers.size){
      canvas.style.cursor='grab'
      if(!drag&&e.type==='pointerup'&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)<6)pick(e)
    }
  }
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,evt,end)
  listen(canvas,'pointerleave',clearPreview)
  listen(canvas,'wheel',e=>{e.preventDefault();clearPreview();zoom(Math.exp(-clamp(e.deltaY,-250,250)*.0018),{x:e.clientX,y:e.clientY})})
  listen(canvas,'keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','Home'].includes(e.key))return
    stop()
    e.preventDefault()
    e.stopPropagation()
    if(e.key==='Home')reset()
    else if(e.key==='+'||e.key==='-')zoom(e.key==='+'?1.18:1/1.18)
    else{
      orbit(e.key==='ArrowRight'?10:e.key==='ArrowLeft'?-10:0)
      cam.elevation=clamp(cam.elevation+(e.key==='ArrowUp'?5:e.key==='ArrowDown'?-5:0),tiltLimit(cam),85)
      request()
    }
  })
  listen(reduced,'change',()=>{
    if(!reduced.matches)return
    if(cutMotion){cutContext.value=cutMotion.tone;cutBuilding(cutMotion.to);cutMotion=null}
    if(motion){const {to,done}=motion;stop();cam={...to};done?.()}else stop()
    request()
  })
  listen(document,'visibilitychange',request)
  listen(canvas,'webglcontextlost',e=>{
    e.preventDefault()
    paused=true
    onError?.(new Error('O navegador interrompeu o contexto 3D.'))
  })
  const observer=new ResizeObserver(resize)
  observer.observe(container)
  resize()
  updateColors()
  light()
  const compact=window.innerWidth<780||gl.capabilities.maxTextureSize<4096||navigator.connection?.saveData
  finish.loadHorizon(compact?2048:4096,()=>{
    groups.get('horizon').visible=false
    request()
  })
  function reset(){
    if(section){fly(sectionView());sectionFramed=true}
    else{fly(fit());home=framed=true}
  }
  return {
    set,focus,zoom,reset,previewUnit,getCamera:()=>({...cam}),setCamera:(value,animate=false)=>fly(value,!animate),
    capture(callback){captureFrame=callback;if(callback)request()},
    pause(value){paused=!!value;if(paused)clearPreview();else request()},
    destroy(){
      if(disposed)return
      disposed=true
      clearPreview()
      cancelAnimationFrame(frame)
      events.abort()
      observer.disconnect()
      section?.destroy()
      departingSection?.destroy()
      for(const m of groups.values()){
        m.dispose()
        m.material.map?.dispose()
        m.material.dispose()
      }
      signage.dispose()
      lights.dispose()
      lights.material.dispose()
      lights.geometry.dispose()
      for(const geometry of Object.values(urban))geometry.dispose()
      for(const mesh of fittings?.children||[])mesh.dispose()
      finish.dispose()
      for(const r of [cube,sphere,round,frond,roof,edges,markerMat,lineOnly,borderMat,previewMat,previewBorder,key.shadow,gl])r.dispose()
      gl.forceContextLoss()
      canvas.remove()
    }
  }
}
function landscape(box){
  box(0,-.49,0,730,.6,730,0xb4b4aa,'ground')
  box(0,-.12,0,490,.24,61,0xc4c2bc,'ground')
  for(const s of [-1,1]){
    box(0,-.186,s*35.7,490,.02,10.25,0x50545a,'ground')
    box(0,-.095,s*30.51,490,.18,.23,0xd6d2c6,'ground')
    box(0,-.169,s*30.81,150,.018,.36,0x777770,'ground')
    for(let j=-19;j<=19;j++)if(Math.abs(j)!==5)box(j*5,-.168,s*35.7,2.77,.015,.124,0xe5dfbf,'ground')
  }
  const plaster=[0xd7d2c8,0xb9bfc0,0xd4c1af,0xc9c5ba,0xd2c9b1]
  for(const s of [-1,1]){
    for(let i=0;i<6;i++){
      const x=s*(14+i*14)
      for(let j=-1;j<=1;j++){
        const y=4+(i*7+j*4+13+s)%(i===0?5:10)
        const wall=plaster[(i+2*(j+1)+(s+1))%plaster.length]
        box(x,y/2,j*17,10,y,14,wall,'city')
        box(x+s*2,y+.6,j*17-3,4,1.2,6,wall,'city')
        for(let l=3.28;l<y;l+=3.26)box(x,l,j*17,10.07,.6,14.07,0xb3b4b0,'city')
      }
    }
  }
  // Árvores, quadras e massas ao fundo são referências esquemáticas, sem valor cadastral.
  const random=randomSequence()
  const crowns=[
    [0x597054,0x6d8156,0x74875d], [0x627440,0x7b864e,0x859054],
    [0x476453,0x587565,0x667e67], [0x637652,0x758557,0x81925e]
  ]
  function tree(x,z,height){
    height*=.76
    if(Math.abs(z)>40&&Math.abs(x)<16)height*=.56
    const palette=crowns[Math.floor(random()*crowns.length)],width=.65+random()*.43
    const depth=1.7-width,turn=random()*6.28
    box(x,height*.45,z,.10+.017*height,height*.9,.10+.017*height,0x796953,'round')
    for(let k=0;k<6;k++){
      const angle=k*2.4+turn,radius=height*(.59+random()*.17)
      const offset=k?height*width*.25:0
      box(x+offset*Math.sin(angle),height*(k===0?1.09:.82+random()*.17),z+offset*Math.cos(angle),
        radius*width,k===0?radius*depth:radius*depth*.83,radius*width*1.06,palette[k%3],'leaf',null,angle)
    }
  }
  for(const s of [-1,1])for(const z of [-29,29,-44,44]){
    for(let j=0;j<6;j++){
      tree(s*(13+j*11.7+random()*4.5),z+random()*2.4-1.45,random()*3.9+3.8)
    }
  }
  for(const s of [-1,1]){
    // Lotes esquemáticos. As copas ficam nas divisas e não atravessam os edifícios do estudo.
    for(let i=0;i<6;i++){
      const x=s*(14+i*14)
      for(const z of [-17,0,17]){
        const h=i===0?.48:1.7+random()*2.6
        const w=8+random()*2.5,d=9.2+random()*3.6
        box(x,.025,z,13.8,.05,16.91,i===0?0x868d78:0xb4ac99,'garden')
        const wall=plaster[Math.floor(random()*plaster.length)]
        box(x,.05+h*.5,z,w,h,d,wall,'blocks')
        if(i>0&&random()<.62){
          const rise=.85+random()*.82
          box(x,h+.05+rise*.5,z,w+.38,rise,d+.44,random()>.5?0xad7b62:0x9d7969,'roofs')
          box(x+s*w*.49,h*.26,z+1.3,2.35,h*.52,d*.58,wall,'blocks')
        }else{
          box(x,.12+h,z,w+.31,.16,d+.31,i?0xacaaa2:0xc2beb0,'blocks')
          if(i>0)box(x+1.06,h+.53,z-1.52,w*.65,.7,d*.55,wall,'blocks')
        }
        if(random()>.4||i===0)tree(x+s*6.34,z+random()*10-5,3.36+random()*3.7)
      }
    }
    for(let j=0;j<33;j++){
      const x=(j-16)*5.6,y=3.2+random()**2*12,z=s*(62+random()*13)
      box(x,y/2,z,5+random()*4,y,9+random()*3,[0xcdbfb1,0xadb8b9,0xd4cdba,0xb7babb][j%4],'horizon')
      // Mantém desimpedida a linha de visão da vitrine, inclusive no recuo para telas altas.
      if(j%2&&Math.abs(x)>21)tree(x,s*(49+random()*5),4.6+random()*4)
    }
    for(let j=-24;j<=24;j++){
      const x=j*7.2, y=4+random()**3*28,z=s*(82+random()*24)
      box(x,y/2,z,6+random()*7,y,10+random()*4,0xe2e6e8,'horizon')
      box(s*Math.abs(z),y/2,x,9,y,10,0xd7e0e5,'horizon')
    }
    for(const x of [-2.06,3.17,7.97]){
      const height=(x>7?5.05:4.2)+random()*.56,z=s*29.44
      box(x,height/2,z,.118,height,.118,0x806044,'round')
      box(x,.016,z,.69,.035,.69,0x867d6c,'round')
      box(x,.034,z,.56,.02,.56,0x5e5440,'round')
      for(let j=0;j<14;j++){
        const turn=j*2.39,reach=.43+random()*.53
        box(x+reach*Math.cos(turn),height+Math.sin(turn*.55)*.32,z-reach*Math.sin(turn),reach*2.24,.73,.39,j%2?0x859857:0x5b784a,'palm',null,turn)
      }
    }
  }
  for(const s of [-1,1])for(const pos of [-24,24]){
    for(let k=0;k<9;k++)box(pos,-.148,s*(31.75+.99*k),3.24,.014,.44,0xeeeade,'ground')
  }
  // Faixa plantada no hall recuado, atrás do alinhamento da vitrine.
  box(-6.57,.047,24.97,1.04,.085,4.4,0x645c4a,'garden')
  for(let i=0;i<15;i++){
    const x=-6.74+random()*.38,z=22.91+i*.295
    const h=.69+random()*.69
    box(x,.089,z,.82+random()*.14,h,.87,0xffffff,'lobbyPlant',null,i)
  }
  // Bordas ajardinadas na margem oposta: canteiros baixos, fora da circulação.
  for(const x of [-28,-12,-2.9,6.2,15.3]){
    box(x,-.12,42.15,9.1,.16,1.42,0xa5a091,'ground')
    box(x,-.015,42.15,8.86,.09,1.20,0x7a795b,'garden')
    for(let k=0;k<33;k++){
      const cx=x+(k-16)*.26,cz=41.96+(k%2)*.43+random()*.12,h=.46+random()*.28
      box(cx,.025,cz,.74,h,.75,0xffffff,'borderPlant',null,k)
    }
  }
  // Arborização baixa nas divisas dos lotes esquemáticos, fora das linhas de visada da loja.
  for(const s of [-1,1]){
    for(const z of [-25,-9,8,25]){
      tree(s*(12.6+random()*1.6),z,Math.abs(z)>20?6.7+random()*1.8:3.5+random()*1.3)
      for(let k=0;k<7;k++){
        const h=.53+random()*.63
        box(s*(8.42+k*1.5),h*.47,z+.3*random(),1.75,h,1.18,k%2?0x66804c:0x879857,'leaf',null,k*.34)
      }
    }
  }
}

function randomSequence(){
  let seed=357
  return ()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
}
// As imagens são determinísticas. Cada contexto WebGL cria e libera suas próprias texturas.
const surfaceImages=new Map()
function surfaceImage(kind,unlit){
  if(surfaceImages.has(kind))return surfaceImages.get(kind)
  const canvas=document.createElement('canvas')
  canvas.width=256
  canvas.height=256
  const ctx=canvas.getContext('2d'),random=randomSequence()
  if(unlit){
    ctx.font='bold 71px sans-serif'
    ctx.textBaseline='middle'
    ctx.textAlign='center'
    ctx.fillStyle='#ffffff'
    ctx.scale(1,3.25)
    ctx.fillText('LOJA',128,40,245)
  }else{
    ctx.fillStyle='#f9f9f9'
    ctx.fillRect(0,0,256,256)
    if(kind==='brick'||kind==='deck'||kind==='stone'){
      const w=kind==='brick'?64:kind==='stone'?128:256
      const h=kind==='brick'?16:kind==='stone'?64:20
      ctx.fillStyle=kind==='stone'?'#bebebe':'#828282'
      ctx.fillRect(0,0,256,256)
      for(let j=0;j<256/h;j++)for(let i=-1;i<=256/w;i++){
        const gray=227+Math.floor(random()*28)
        ctx.fillStyle='rgb('+[gray,gray,gray].join(',')+')'
        ctx.fillRect(i*w+(j%2)*w/2,j*h,w-1,h-1)
      }
    }
    const img=ctx.getImageData(0,0,256,256)
    const contrast={stone:52,brick:28,deck:32,facade:17,water:32,ground:19}[kind]
    for(let i=0;i<img.data.length;i+=4){
      const v=img.data[i]-random()*contrast
      img.data[i]=img.data[i+1]=img.data[i+2]=v
    }
    ctx.putImageData(img,0,0)
    if(kind==='water'){
      ctx.fillStyle='#244a6588'
      ctx.fillRect(0,0,256,256)
      ctx.strokeStyle='#f9ffff77'
      for(let i=0;i<46;i++){
        ctx.beginPath()
        ctx.lineWidth=random()*4
        for(let j=0;j<260;j++)ctx.lineTo(j,i*5.7+Math.cos(i+j*.085)*3+Math.sin(j/14)*6)
        ctx.stroke()
      }
    }
  }
  surfaceImages.set(kind,canvas)
  return canvas
}
function surface(kind){
  if(kind==='borderPlant'||kind==='lobbyPlant')return new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  if(kind==='window'||kind==='accent')return new T.MeshBasicMaterial()
  if(kind==='shopglass')return new T.MeshBasicMaterial({transparent:true,depthWrite:false})
  const unlit=kind==='store'
  if(kind==='rail')return new T.MeshLambertMaterial({transparent:true,opacity:.59,depthWrite:false})
  const mat=unlit?new T.MeshBasicMaterial():new T.MeshLambertMaterial()
  const scales={stone:2,brick:2.4,deck:1.8,facade:1.4,water:2.1,ground:3}
  if(!(kind in scales)&&!unlit)return mat
  if(unlit){
    mat.alphaTest=.05
    mat.transparent=true
    mat.depthWrite=false
  }
  const tex=new T.CanvasTexture(surfaceImage(kind,unlit))
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=2
  mat.map=tex
  if(kind in scales){
    const size=scales[kind].toFixed(3)
    mat.customProgramCacheKey=()=>kind
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',[
        '#include <uv_vertex>',
        'vec3 loc = (instanceMatrix * vec4(position, 1.)).xyz;',
        'vMapUv = (abs(normal.x) > .5 ? loc.zy : abs(normal.y) > .5 ? loc.xz : loc.xy) / '+size+';'
      ].join('\n'))
    }
  }
  return mat
}
