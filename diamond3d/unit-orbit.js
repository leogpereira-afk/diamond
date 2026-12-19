import * as T from './vendor/three.module.min.js';
export async function openUnitOrbit(host,plan,pose,signal,onError){
  const surface=host.querySelector('.d-orbit-surface');
  const status=host.querySelector('[role=status]');
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
  if(!context){onError();return;}
  const renderer=new T.WebGLRenderer({canvas,context});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,90);
  const pointers=new Map();
  let unit,light,ground,observer,frame=0,closed=false;
  const end=Number(plan.final),side=end===5||end===6?-1:1;
  const initial={yaw:side*Math.PI/2,pitch:1.18,zoom:1};
  const clamp=T.MathUtils.clamp;
  const dispose=()=>{
    if(closed)return;
    closed=true;cancelAnimationFrame(frame);observer?.disconnect();
    unit?.destroy();ground?.geometry.dispose();ground?.material.dispose();
    light?.shadow.dispose();renderer.dispose();
    if(!renderer.getContext().isContextLost())renderer.forceContextLoss();
    canvas.remove();
  };
  const failed=reason=>{if(!closed){dispose();onError(reason);}};
  signal.addEventListener('abort',dispose,{once:true});
  canvas.addEventListener('webglcontextlost',failed,{signal});
  try{
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.NeutralToneMapping;
    renderer.toneMappingExposure=.98;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate=false;
    scene.background=new T.Color(0xf4f3ed);
    if(plan.rooms===2){
      const {createTwoBedroomModel}=await import('./two-bedroom-model.js');
      if(signal.aborted)return;
      unit=await createTwoBedroomModel(end,plan.texture,signal);
      if(signal.aborted){unit.destroy();return;}
      initial.pitch=1.1;
    }else{
      const {createSection}=await import('./section.js?v=100');
      if(signal.aborted)return;
      unit=createSection(plan.floor,0,{unitEnd:end});
    }
    const homePose=()=>{
      if(plan.rooms===2)initial.yaw=unit.group.userData.orbitYaw+(surface.clientHeight>surface.clientWidth?Math.PI/2:0)-.14;
      return initial;
    };
    if(!Number.isFinite(pose.yaw))Object.assign(pose,homePose());
    scene.add(unit.group);
    unit.group.traverse(object=>{if(object.isMesh)object.receiveShadow=true;});
    const bounds=new T.Box3().setFromObject(unit.group,true);
    const center=bounds.getCenter(new T.Vector3());
    const corners=[];
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])corners.push(new T.Vector3(x,y,z));
    const sky=new T.HemisphereLight(0xf5f7ff,0xd3c7af,1.27);
    light=new T.DirectionalLight(0xffeed9,2.05);
    light.position.copy(center).add(new T.Vector3(-5*side,14,7.8*side));light.target.position.copy(center);
    light.castShadow=true;light.shadow.mapSize.set(1536,1536);
    Object.assign(light.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:1,far:40});
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.normalBias=.007;light.shadow.bias=-.00007;light.shadow.intensity=.63;
    ground=new T.Mesh(new T.PlaneGeometry(180,180),new T.ShadowMaterial({opacity:.12}));
    ground.rotation.x=-Math.PI/2;ground.position.y=bounds.min.y-.004;ground.receiveShadow=true;
    scene.add(sky,light,light.target,ground);
    renderer.shadowMap.needsUpdate=true;
    canvas.tabIndex=0;canvas.setAttribute('role','group');
    canvas.setAttribute('aria-label','Apartamento em 3D. Arraste ou use as setas para girar. Use a pinça, a roda ou as teclas mais e menos para ampliar. Início restaura a vista.');
    surface.append(canvas);

    function draw(){
      frame=0;
      const w=surface.clientWidth,h=surface.clientHeight;
      if(closed||!w||!h)return;
      renderer.setSize(w,h,false);
      const {yaw,pitch,zoom}=pose;
      camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(26).add(center);
      camera.lookAt(center);camera.updateMatrixWorld();
      const projected=new T.Box3();
      for(const p of corners)projected.expandByPoint(p.clone().applyMatrix4(camera.matrixWorldInverse));
      const mid=projected.getCenter(new T.Vector3());
      const span=Math.max(projected.max.y-projected.min.y,(projected.max.x-projected.min.x)*h/w)*1.15/zoom;
      Object.assign(camera,{left:mid.x-span*w/h/2,right:mid.x+span*w/h/2,top:mid.y+span/2,bottom:mid.y-span/2});
      camera.updateProjectionMatrix();
      try{renderer.render(scene,camera);status.hidden=true;}catch{failed();}
    }
    function update(){if(!frame&&!closed)frame=requestAnimationFrame(draw);}
    const zoomBy=ratio=>{pose.zoom=clamp(pose.zoom*ratio,.75,5);update();};
    function rotate(horizontal,vertical){
      pose.yaw=(pose.yaw+horizontal)%(2*Math.PI);
      pose.pitch=clamp(pose.pitch+vertical,.32,1.53);update();
    }
    function command(key){
      switch(key){
        case 'orbit-left':rotate(-Math.PI/8,0);break;
        case 'orbit-right':rotate(Math.PI/8,0);break;
        case 'orbit-in':zoomBy(1.25);break;
        case 'orbit-out':zoomBy(.8);break;
        case 'orbit-reset':Object.assign(pose,homePose());update();break;
        default:return false;
      }
      return true;
    }
    host.querySelector('.d-zooms').addEventListener('click',e=>{
      if(command(e.target.closest('button')?.dataset.act))e.stopPropagation();
    },{signal});
    canvas.addEventListener('keydown',e=>{
      const key={ArrowLeft:'orbit-left',ArrowRight:'orbit-right','+':'orbit-in','=':'orbit-in','-':'orbit-out',Home:'orbit-reset'}[e.key];
      if(command(key))e.preventDefault();
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){rotate(0,e.key==='ArrowUp'?.12:-.12);e.preventDefault();}
    },{signal});
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?surface.clientHeight:1),-220,220)*.002));
    },{passive:false,signal});
    const distance=()=>{
      const [a,b]=pointers.values();
      return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
    };
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0||pointers.size>=2)return;
      canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.classList.add('moving');
    },{signal});
    canvas.addEventListener('pointermove',e=>{
      const old=pointers.get(e.pointerId);
      if(!old)return;
      const before=distance();
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pointers.size===1)rotate((old.x-e.clientX)*.008,(e.clientY-old.y)*.006);
      else if(before>2&&distance()>2)zoomBy(distance()/before);
    },{signal});
    const release=e=>{pointers.delete(e.pointerId);if(!pointers.size)canvas.classList.remove('moving');};
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release,{signal});
    observer=new ResizeObserver(update);observer.observe(surface);draw();
  }catch{failed('model');}
}
