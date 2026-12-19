import {facade,plans,levels,tours} from './catalog.js';
import {btn,tool,back,icon,rooms,name,floor,area} from './ui.js?v=100';
import {portfolio,highResolution} from './portfolio.js';
import {perspectivas} from './interiores.js';

export function gallery(cfg) {
  const groups=levels.slice();
  const add=(name,points)=>{if(points.length)groups.push({name,points});};
  const entry=(name,fileId)=>({name,fileId,caption:'Acervo do empreendimento · Imagem de referência'});
  add('Amenidades',(cfg.empAmenidades||[]).filter(n=>cfg.amenFotos?.[n]).map(n=>entry(n,cfg.amenFotos[n])));
  add('Apartamentos',(cfg.apartamentos||[]).filter(x=>x.fotoId).map(x=>entry(x.nome||'Apartamento',x.fotoId)));
  add('Empreendimento',(cfg.empFotos||[]).filter(Boolean).map((id,i)=>entry('Imagem '+(i+1),id)));
  return groups;
}
export function planFor(a,u,q) {
  if(!u)return null;
  const cfg=a.store.getCfg()||{}, raw=a.store.unidadePorId(u.id);
  const fileId=a.proposal.fotoPlanta(raw,cfg,q);
  if(u.floor===0||u.floor===14)return fileId?{fileId,points:[]}:null;
  const local=plans[u.final+'-'+q];
  if(!fileId)return local;
  const url=a.proposal.urlPlantaPublicada(fileId);
  if(url && fileId==='diamond-2q-'+u.final)return local||{src:url,points:[]};
  // Não há como atribuir coordenadas da planta local a uma foto personalizada.
  return {fileId,points:[],alternate:local};
}
export async function srcFor(a,asset){
  if(asset.src)return asset.src;
  const pic=await a.store.obterFoto(asset.fileId);
  if(!pic?.base64||!/^image\/(jpeg|webp|png)$/i.test(pic.mime))throw Error();
  return 'data:'+pic.mime+';base64,'+pic.base64;
}

// Medir a imagem, nunca o painel com letterbox. A camada de pontos segue a transformação da imagem.
function interactive(root,view,signal,swipe=false){
  const box=root.querySelector('.d-art'), wrapper=box.querySelector('.d-img'),image=wrapper.querySelector('img');
  const clamp=(n,v)=>Math.max(-v,Math.min(v,n));
  const pointers=new Map(),tower=box.querySelector('[data-act=focus-tower]');
  const native=box.querySelector('[data-act=native-size]');
  let start=null,markerStart=null,markerDragged=false;
  // Na planta, preserve pelo menos 78% do menor dos dois lados (prancha ou janela).
  // Nas galerias, as bordas continuam travadas para distinguir arraste de troca de foto.
  const panLimit=(extent,viewport)=>native?
    Math.abs(extent-viewport)/2+Math.min(extent,viewport)*.22:Math.max(0,(extent-viewport)/2);
  const fittedScale=()=>view.rotate?
    Math.min(box.clientHeight/image.naturalWidth,box.clientWidth/image.naturalHeight):
    Math.min(box.clientWidth/image.naturalWidth,box.clientHeight/image.naturalHeight);
  const fit=()=>{
    if(!image.naturalWidth||!box.clientWidth||!box.clientHeight||signal.aborted)return;
    const w=box.clientWidth,h=box.clientHeight, scale=fittedScale();
    const width=image.naturalWidth*scale*view.z, height=image.naturalHeight*scale*view.z;
    if(native)native.disabled=false;
    if(tower)tower.querySelector('span').textContent=view.z>1?'Ver imagem inteira':'Focar no Diamond';
    view.x=clamp(view.x,panLimit(view.rotate?height:width,w));
    view.y=clamp(view.y,panLimit(view.rotate?width:height,h));
    wrapper.style.transform=view.rotate?'rotate(90deg)':'';
    for(const dot of wrapper.querySelectorAll('.d-spot'))dot.style.transform='translate(-50%,-50%)'+(view.rotate?' rotate(-90deg)':'');
    Object.assign(wrapper.style,{width:width+'px',height:height+'px',left:((w-width)/2+view.x)+'px',top:((h-height)/2+view.y)+'px'});
  };
  const zoom=(n,pt,previous=pt)=>{
    const z=view.z;
    const scale=native&&image.naturalWidth?fittedScale():0;
    const nativeZoom=scale>0?1/(scale*(window.devicePixelRatio||1)):1;
    view.z=Math.max(Math.min(1,nativeZoom),Math.min(Math.max(6,nativeZoom),n));
    if(pt){
      const rect=box.getBoundingClientRect();
      const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
      view.x=pt.clientX-cx-(previous.clientX-cx-view.x)*view.z/z;
      view.y=pt.clientY-cy-(previous.clientY-cy-view.y)*view.z/z;
    }
    fit();
  };
  const center=(rotated=false)=>{view.rotate=rotated;view.x=0;view.y=0;zoom(1);};
  const ro=new ResizeObserver(fit);ro.observe(box);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  image.addEventListener('load',fit,{signal});fit();
  root.querySelector('[data-act="zoom-in"]').onclick=()=>zoom(view.z*1.4);
  root.querySelector('[data-act="zoom-out"]').onclick=()=>zoom(view.z/1.4);
  root.querySelector('[data-act="zoom-fit"]').onclick=()=>center();
  if(native)native.onclick=()=>{
    const scale=fittedScale();
    if(!scale)return;
    view.z=1/(scale*(window.devicePixelRatio||1));
    view.x=0;view.y=0;fit();
  };
  const rotate=root.querySelector('[data-act="rotate-plan"]');
  if(rotate)rotate.onclick=()=>center(!view.rotate);
  if(tower)tower.onclick=()=>{
    if(view.z>1){zoom(1);return;}
    // Centro da torre na inserção aérea da Domo. Preserva o edifício completo.
    const rect=wrapper.getBoundingClientRect();
    if(!rect.width||!image.naturalWidth)return;
    const scale=Math.min(2.48,box.clientHeight*.85/(rect.height*.42));
    view.x=-rect.width*.117*scale;view.y=0;zoom(scale);
  };
  box.onwheel=e=>{
    if(!e.deltaY)return;
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?box.clientHeight:1);
    zoom(view.z*(native?Math.exp(-clamp(delta,240)*.0024):e.deltaY>0?.85:1.18),e);
  };
  const pinch=()=>{
    const [a,b]=pointers.values();
    return {clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2,distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};
  };
  box.onpointerdown=e=>{
    const button=e.target.closest('button');
    if(e.button!==0||pointers.size>=2||(button&&!(native&&button.matches('.d-spot'))))return;
    if(!pointers.size){markerStart=button?e:null;markerDragged=false;}
    else markerDragged=true;
    (button||box).setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
    if(native){box.dataset.dragging='true';if(!button)box.focus({preventScroll:true});}
    start=swipe && pointers.size===1 && view.z===1 ? e : null;
  };
  box.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    if(markerStart?.pointerId===e.pointerId&&!markerDragged){
      if(Math.hypot(e.clientX-markerStart.clientX,e.clientY-markerStart.clientY)<=5)return;
      markerDragged=true;
    }
    const before=pointers.size===2?pinch():null;
    pointers.set(e.pointerId,e);
    if(before){
      const after=pinch();
      if(after.distance&&before.distance)zoom(view.z*after.distance/before.distance,after,before);
    }
    else {view.x+=e.clientX-p.clientX;view.y+=e.clientY-p.clientY;fit();}
  };
  box.addEventListener('click',e=>{
    if(markerDragged&&e.detail&&e.target.closest('.d-spot')){e.preventDefault();e.stopPropagation();}
  },{capture:true,signal});
  box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(!pointers.size)delete box.dataset.dragging;
    const origin=start;start=null;
    if(origin&&e.type==='pointerup'&&Math.abs(e.clientX-origin.clientX)>Math.max(42,Math.abs(e.clientY-origin.clientY)))
      box.querySelector(e.clientX<origin.clientX?'[data-act=next]':'[data-act=previous]').click();
  };
  box.ondblclick=e=>{if(!e.target.closest('button')){if(view.z>1)center(view.rotate);else zoom(2,e);}};
  box.onkeydown=e=>{
    if(e.target!==box)return;
    if(native&&e.key==='Home'){e.preventDefault();center();return;}
    if(e.key==='+'||e.key==='-'){e.preventDefault();zoom(view.z*(e.key==='+'?1.4:1/1.4));return;}
    if(swipe&&view.z===1)return;
    const delta={ArrowUp:[0,32],ArrowDown:[0,-32],ArrowLeft:[32,0],ArrowRight:[-32,0]}[e.key];
    if(delta){e.preventDefault();view.x+=delta[0];view.y+=delta[1];fit();}
  };
}
// O navegador só solicita a imagem grande em exibição. Uma fonte menor cobre falhas na HD.
function showImage(root,s,signal,src,fallback){
  const image=root.querySelector('.d-img img');
  const status=root.querySelector('.d-loading');
  const retry=root.querySelector('[data-act="retry-image"]');
  const stage=image.closest('.d-art');
  if(retry)retry.onclick=()=>{
    stage.focus({preventScroll:true});
    retry.hidden=true;
    status.textContent='Carregando planta 4K…';
    image.src=src;
  };
  const failed=()=>{
    if(signal.aborted)return;
    if(fallback){const next=fallback;fallback='';image.src=next;return;}
    status.textContent=retry?'Falha ao carregar a planta 4K.':'Imagem indisponível. Tente novamente ao reconectar.';
    status.hidden=false;image.hidden=true;
    if(retry){
      retry.hidden=false;
      if(document.activeElement===stage)retry.focus({preventScroll:true});
    }
  };
  image.onload=()=>{status.hidden=true;image.hidden=false;};
  image.onerror=failed;
  Promise.resolve(src).then(url=>{if(!signal.aborted)image.src=url;}).catch(failed);
  interactive(root,s.zoom,signal,['album','photo'].includes(s.mode));
}
// As coordenadas dos ambientes valem para as duas cópias registradas da mesma prancha.
// Enquanto o original decodifica, a cópia leve continua disponível para mover e ampliar.
function showPlan(root,a,s,signal,asset){
  const original=!a.portable && (asset?.original || (asset?.publishedId && a.proposal?.urlPlantaPublicada(asset.publishedId)));
  if(!original)return showImage(root,s,signal,srcFor(a,asset));
  const image=root.querySelector('.d-img img'),status=root.querySelector('.d-loading');
  const upgrade=async event=>{
    image.onload=image.onerror=null;
    const previewReady=event.type==='load';
    if(previewReady)status.hidden=true;
    const master=new Image();
    master.decoding='async';
    master.src=original;
    const cancel=()=>master.removeAttribute('src');
    signal.addEventListener('abort',cancel,{once:true});
    try{
      await master.decode();
      if(signal.aborted)return;
      image.src=master.src;
      status.hidden=true;
    }catch{
      if(!signal.aborted&&!previewReady){
        status.textContent='Planta indisponível. Tente novamente ao reconectar.';
        root.querySelector('.d-img').hidden=true;
      }
    }finally{signal.removeEventListener('abort',cancel);}
  };
  interactive(root,s.zoom,signal);
  image.onload=image.onerror=event=>{if(!signal.aborted)upgrade(event);};
  image.src=asset.src;
}
const nativeControl=()=>btn('native-size','1:1',null,'','disabled aria-label="Ver no tamanho original" title="Um pixel da imagem por pixel da tela"');
const rotateControl=()=>btn('rotate-plan','<span>Girar</span>','rotate','','aria-label="Girar planta" title="Girar planta"');
const planGestures='Planta interativa. Arraste ou use as setas para mover. Amplie com a roda ou pinça. Pressione Home para enquadrar.';
function stage(label,{arrows=true,light=false,aerial=false,plan=false,retry=false}={}){
  const loading='<span class="d-loading" role="status">Carregando imagem…</span>';
  return `<div class="d-art d-photo${light?' d-paper':''}" tabindex="0" aria-label="${plan?planGestures:'Ampliar e explorar a imagem'}">
    ${retry?`<div class="d-image-recovery">${loading}${btn('retry-image','Tentar novamente','rotate','','hidden')}</div>`:loading}
    <div class="d-img"><img draggable="false" alt="${label}"></div>
    ${aerial?btn('focus-tower','<span>Focar no Diamond</span>','center','d-tower'):''}
    ${arrows?tool('previous','Anterior','prev','d-step')+tool('next','Próximo','next','d-step'):''}
    <div class="d-zooms">${plan?rotateControl()+nativeControl():''}${tool('zoom-in','Ampliar','plus')}${tool('zoom-out','Reduzir','minus')}${tool('zoom-fit','Enquadrar','center')}</div>
  </div>`;
}
export function apartmentView(u,q){
  return u&&u.floor>=4&&u.floor<=13&&q===1?perspectivas[u.final]:null;
}
export function orbitPlan(a,u,q,asset,final=u?.final){
  if(a.portable||!asset||asset!==plans[final+'-'+q]||(u&&(u.floor<4||u.floor>13)))return null;
  const texture=q===2?a.proposal?.urlPlantaPublicada?.(asset.publishedId):null;
  if(!(q===1&&asset.render)&&!(q===2&&texture))return null;
  return {final,floor:u?.floor??4,rooms:q,texture,number:u?.number};
}
const orbitButton=()=>btn('orbit-plan','Girar em 3D','rotate','d-orbit-plan');
export function renderMedia(root,a,s,u,groups,signal) {
  const mode=s.mode, q=u&&s.rooms[u.id]||1, esc=a.esc;
  const bar=(title,label='Voltar',meta='')=>`<div class="d-bar">${back(label)}<div class="d-media-heading"><h2>${esc(title)}</h2>${meta?`<small>${esc(meta)}</small>`:''}</div>${tool('close-layer','Fechar visualização','close')}</div>`;
  if(mode==='sheet'){
    const {final,q}=s.sheet;
    const source=u?planFor(a,u,q):plans[final+'-'+q];
    const title='Final '+final+' · '+(q===1?'1 quarto':'2 quartos');
    const orbit=orbitPlan(a,u,q,source,final);
    root.innerHTML=bar(title)+(orbit?'<div class="d-strip">'+orbitButton()+'</div>':'')+stage(esc(title),{arrows:false,light:true,plan:true});
    showPlan(root,a,s,signal,source);
    return;
  }
  if(mode==='album'){
    const item=portfolio[s.index];
    root.innerHTML=bar(item.name)+stage(esc(item.name),{aerial:item.key==='aerea'})+`<div class="d-film">
      <div class="d-series"><b>${String(s.index+1).padStart(2,'0')} / ${portfolio.length}</b>
      <span>${item.key==='aerea'?'Inserção aérea ilustrativa · Montes Claros':item.category+' · Perspectiva ilustrada'}</span></div>
      <div class="d-roll">${portfolio.map((p,i)=>btn('frame',`<img src="${p.thumb}" alt="" draggable="false">`,null,'',
        `data-i="${i}" aria-pressed="${i===s.index}" title="${esc(p.name)}" aria-label="${esc(p.name)}"`)).join('')}</div></div>`;
    showImage(root,s,signal,item.src,item.key==='sauna'?null:item.fallback);
    return;
  }
  const apartment=apartmentView(u,q);
  if(mode==='render-plan'&&apartment){
    const title='Planta 4K · '+name(u);
    root.innerHTML=bar(title,'Voltar à planta',floor(u)+' · Final '+u.final+' · 1 quarto')+stage(esc(title),{arrows:false,light:true,plan:true,retry:true});
    showImage(root,s,signal,plans[u.final+'-1'].render);
    return;
  }
  if(mode==='interior'&&apartment){
    root.innerHTML=bar('Perspectiva · '+name(u))+stage(esc(apartment.title),{arrows:false,light:true})+
      `<div class="d-caption"><div><b>Final ${esc(u.final)} · 1 quarto</b> <span>Perspectiva ilustrada do apartamento</span></div></div>`;
    showImage(root,s,signal,apartment.src);
    return;
  }
  if(mode==='tour'){
    root.innerHTML=bar('Tour 3D')+`<div class="d-tour">${tours.map((t,i)=>`<article>
      <img alt="" src="${portfolio.find(p=>p.key===(i?'piscina':'sala-central')).fallback}"><div>
      <small>TOUR 3D · DIAMOND</small><h2>${esc(t.name)}</h2><p>${esc(t.caption)}</p>
      <footer>${btn('walk','Entrar no tour 3D','tour','primary','data-i="'+i+'"')}
      <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" class="v-ext">Abrir em outra aba ${icon('ext')}</a></footer>
      </div></article>`).join('')}</div>`;
    return;
  }
  if(mode==='view'){
    root.innerHTML=bar('Vista · '+name(u))+`<div class="d-view"><img src="${facade}" alt="Perspectiva ilustrada da fachada do Diamond">
      <div><small>${floor(u)} · FACHADA ILUSTRADA</small><h2>Vista deste andar ainda não disponível</h2>
      <p>A imagem mostra o edifício por fora. Ainda não há fotografia confirmada a partir desta unidade.</p>
      ${btn('locate','Localizar na fachada','pin','primary')} ${btn('album','Galeria do edifício','photo')}</div></div>`;
    return;
  }
  const leisure=s.origin==='leisure', source=leisure?groups[s.level]:planFor(a,u,q);
  const group=s.alternate&&source?.alternate?source.alternate:source, pts=group?.points||[];
  if(mode==='photo'&&pts.length){
    const current=pts[s.index]||pts[0];
    root.innerHTML=bar(current.name,leisure?'Ver no mapa':'Voltar à planta')+stage(esc(current.name),{light:current.src?.includes('interiores/')})+`
    <div class="d-caption"><div><b>${s.index+1} / ${pts.length} · ${esc(leisure?group.name:name(u))}</b> <span>${esc(current.caption)}</span></div>${btn('tour','Tours','tour')}</div>`;
    const hd=highResolution(current.src);
    const interior=current.src?.endsWith('/interior-'+u?.final+'.webp')&&apartment;
    if(interior)root.querySelector('.d-photo').classList.add('d-paper');
    showImage(root,s,signal,interior?.src||hd||srcFor(a,current),hd?.endsWith('/sauna.webp')?null:(hd||interior)&&current.src);
    return;
  }
  const marked=pts.map((p,i)=>Number.isFinite(p.x)&&Number.isFinite(p.y)?btn('point',i+1,null,'d-spot',`style="left:${p.x*100}%;top:${p.y*100}%" data-i="${i}" aria-label="${esc(p.name)}" aria-pressed="${s.index===i}"`):'').join('');
  const hasImage=group?.src||group?.fileId;
  const missing=u?.floor===14?'Planta específica do 14º andar em validação':q===2?(a.client?'Planta de 2 quartos em preparação':'Planta de 2 quartos a cadastrar'):'Planta em preparação';
  const spatial=(apartment&&group?.render?btn('render-plan','Planta 4K','layers','d-render-plan'):'')+
    (!leisure&&orbitPlan(a,u,q,group)?orbitButton():'');
  root.innerHTML=bar(leisure?'Lazer e áreas comuns':'Planta · '+name(u),'Voltar',leisure?'':floor(u)+' · '+area(u))+`<div class="d-strip">${leisure?
    groups.map((item,i)=>btn('level',esc(item.name),null,'',`data-i="${i}" aria-pressed="${s.level===i}"`)).join(''):rooms(u,q)+spatial+(u.floor>=4&&u.floor<=13?btn('layouts','<span>Comparar plantas</span>','compare','v-compare','aria-label="Comparar plantas" title="Comparar plantas"'):'')}</div>
  ${hasImage?`<div class="d-art" tabindex="0" aria-label="${leisure?'Explorar mapa das áreas comuns':planGestures}">
    <span class="d-loading" role="status">Carregando imagem…</span>
    <div class="d-img"><img draggable="false" alt="${esc(leisure?group.name:name(u))}">${marked}</div>
    ${!leisure&&apartment?btn('interior','Perspectiva 3D','expand','d-interior'):''}
    <div class="d-zooms">${rotateControl()}${leisure?'':nativeControl()}${tool('zoom-in','Ampliar','plus')}${tool('zoom-out','Reduzir','minus')}${tool('zoom-fit','Enquadrar','center')}</div></div>`:
    `<div class="d-empty"><h2>${esc(group?.name||missing)}</h2>${pts.length?'Selecione uma imagem abaixo.':''}</div>`}
    <div class="d-strip d-points">${!leisure&&marked?btn('plan-points','<span>Marcadores</span>','eye','','aria-pressed="true"'):''}${source?.alternate?btn('alternate',s.alternate?'Planta cadastrada':'Explorar planta ilustrada','map'):''}${pts.map((p,i)=>btn('point',`<b>${i+1}</b> ${esc(p.name)}`,null,'',`data-i="${i}" aria-pressed="${s.index===i}"`)).join('')||'<span>Planta ilustrada · Diamond</span>'}</div>`;
  if(hasImage){
    const toggle=root.querySelector('[data-act=plan-points]');
    if(toggle){
      const setPoints=visible=>{
        toggle.setAttribute('aria-pressed',String(visible));
        root.querySelectorAll('.d-spot').forEach(dot=>{dot.hidden=!visible;});
      };
      setPoints(!s.hidePlanPoints);
      toggle.onclick=()=>{s.hidePlanPoints=!s.hidePlanPoints;setPoints(!s.hidePlanPoints);};
    }
    showPlan(root,a,s,signal,group);
  }
}
