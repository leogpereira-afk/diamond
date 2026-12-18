import {facade,plans,levels,tours} from './catalog.js';
import {btn,tool,back,icon,rooms,name,floor} from './ui.js';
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
  if(u.floor===14)return fileId?{fileId,points:[]}:null;
  const local=plans[u.final+'-'+q];
  if(!fileId)return local;
  const url=a.proposal.urlPlantaPublicada(fileId);
  if(url && fileId==='diamond-2q-'+u.final)return local||{src:url,points:[]};
  // Não há como atribuir coordenadas da planta local a uma foto personalizada.
  return {fileId,points:[],alternate:local};
}
const errorText='<p role="status">Imagem indisponível. Tente novamente após atualizar a conexão.</p>';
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
  let start=null;
  const fit=()=>{
    if(!image.naturalWidth||signal.aborted)return;
    const w=box.clientWidth,h=box.clientHeight, scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);
    const zoom=view.rotate?Math.min(h/image.naturalWidth,w/image.naturalHeight):scale;
    const width=image.naturalWidth*zoom*view.z, height=image.naturalHeight*zoom*view.z;
    if(tower)tower.querySelector('span').textContent=view.z>1?'Ver imagem inteira':'Focar no Diamond';
    view.x=clamp(view.x,Math.max(0,((view.rotate?height:width)-w)/2));
    view.y=clamp(view.y,Math.max(0,((view.rotate?width:height)-h)/2));
    wrapper.style.transform=view.rotate?'rotate(90deg)':'';
    for(const dot of wrapper.querySelectorAll('.d-spot'))dot.style.transform='translate(-50%,-50%)'+(view.rotate?' rotate(-90deg)':'');
    Object.assign(wrapper.style,{width:width+'px',height:height+'px',left:((w-width)/2+view.x)+'px',top:((h-height)/2+view.y)+'px'});
  };
  const zoom=(n,pt)=>{
    const z=view.z;
    view.z=Math.max(1,Math.min(6,n));
    if(pt){
      const rect=box.getBoundingClientRect();
      const dx=pt.clientX-rect.left-rect.width/2,dy=pt.clientY-rect.top-rect.height/2;
      view.x=dx-(dx-view.x)*view.z/z;view.y=dy-(dy-view.y)*view.z/z;
    }
    fit();
  };
  const ro=new ResizeObserver(fit);ro.observe(box);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  image.addEventListener('load',fit,{signal});fit();
  root.querySelector('[data-act="zoom-in"]').onclick=()=>zoom(view.z*1.4);
  root.querySelector('[data-act="zoom-out"]').onclick=()=>zoom(view.z/1.4);
  root.querySelector('[data-act="zoom-fit"]').onclick=()=>{view.rotate=false;zoom(1);};
  const rotate=root.querySelector('[data-act="rotate-plan"]');
  if(rotate)rotate.onclick=()=>{view.rotate=!view.rotate;zoom(1);};
  if(tower)tower.onclick=()=>{
    if(view.z>1){zoom(1);return;}
    // Centro da torre na inserção aérea da Domo. Preserva o edifício completo.
    const rect=wrapper.getBoundingClientRect();
    if(!rect.width||!image.naturalWidth)return;
    const scale=Math.min(2.48,box.clientHeight*.85/(rect.height*.42));
    view.x=-rect.width*.117*scale;view.y=0;zoom(scale);
  };
  box.onwheel=e=>{e.preventDefault();zoom(view.z*(e.deltaY>0?.85:1.18),e);};
  const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);};
  box.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    box.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
    start=swipe && pointers.size===1 && view.z===1 ? e : null;
  };
  box.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const before=pointers.size===2?distance():0;
    pointers.set(e.pointerId,e);
    if(before>0){
      const [a,b]=pointers.values();
      zoom(view.z*distance()/before,{clientX:(a.clientX+b.clientX)/2,clientY:(a.clientY+b.clientY)/2});
    }
    else {view.x+=e.clientX-p.clientX;view.y+=e.clientY-p.clientY;fit();}
  };
  box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return;
    const origin=start;start=null;
    if(origin&&e.type==='pointerup'&&Math.abs(e.clientX-origin.clientX)>Math.max(42,Math.abs(e.clientY-origin.clientY)))
      box.querySelector(e.clientX<origin.clientX?'[data-act=next]':'[data-act=previous]').click();
  };
  box.ondblclick=e=>{if(!e.target.closest('button'))zoom(view.z>1?1:2,e);};
  box.onkeydown=e=>{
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
  const failed=()=>{
    if(signal.aborted)return;
    if(fallback){const next=fallback;fallback='';image.src=next;return;}
    status.textContent='Imagem indisponível. Tente novamente ao reconectar.';
    status.hidden=false;image.hidden=true;
  };
  image.onload=()=>{status.hidden=true;};
  image.onerror=failed;
  Promise.resolve(src).then(url=>{if(!signal.aborted)image.src=url;}).catch(failed);
  interactive(root,s.zoom,signal,['album','photo'].includes(s.mode));
}
function stage(label,arrows=true,light=false,aerial=false){
  return `<div class="d-art d-photo${light?' d-paper':''}" tabindex="0" aria-label="Ampliar e explorar a imagem">
    <span class="d-loading" role="status">Carregando imagem…</span>
    <div class="d-img"><img draggable="false" alt="${label}"></div>
    ${aerial?btn('focus-tower','<span>Focar no Diamond</span>','center','d-tower'):''}
    ${arrows?tool('previous','Anterior','prev','d-step')+tool('next','Próximo','next','d-step'):''}
    <div class="d-zooms">${tool('zoom-in','Ampliar','plus')}${tool('zoom-out','Reduzir','minus')}${tool('zoom-fit','Enquadrar','center')}</div>
  </div>`;
}
export function apartmentView(u,q){
  return u&&u.floor>=4&&u.floor<=13&&q===1?perspectivas[u.final]:null;
}
export function renderMedia(root,a,s,u,groups,signal) {
  const mode=s.mode, q=u&&s.rooms[u.id]||1, esc=a.esc;
  const bar=(title,label='Voltar')=>`<div class="d-bar">${back(label)}<h2>${esc(title)}</h2>${tool('close-layer','Fechar visualização','close')}</div>`;
  if(mode==='sheet'){
    const {final,q}=s.sheet;
    const source=u?planFor(a,u,q):plans[final+'-'+q];
    const title='Final '+final+' · '+(q===1?'1 quarto':'2 quartos');
    root.innerHTML=bar(title)+stage(esc(title),false,true);
    showImage(root,s,signal,srcFor(a,source));
    return;
  }
  if(mode==='album'){
    const item=portfolio[s.index];
    root.innerHTML=bar(item.name)+stage(esc(item.name),true,false,item.key==='aerea')+`<div class="d-film">
      <div class="d-series"><b>${String(s.index+1).padStart(2,'0')} / ${portfolio.length}</b>
      <span>${item.key==='aerea'?'Inserção aérea ilustrativa · Montes Claros':item.category+' · Perspectiva ilustrada'}</span></div>
      <div class="d-roll">${portfolio.map((p,i)=>btn('frame',`<img src="${p.thumb}" alt="" draggable="false">`,null,'',
        `data-i="${i}" aria-pressed="${i===s.index}" title="${esc(p.name)}" aria-label="${esc(p.name)}"`)).join('')}</div></div>`;
    showImage(root,s,signal,item.src,item.key==='sauna'?null:item.fallback);
    return;
  }
  const apartment=apartmentView(u,q);
  if(mode==='interior'&&apartment){
    root.innerHTML=bar('Perspectiva · '+name(u))+stage(esc(apartment.title),false,true)+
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
    root.innerHTML=bar(current.name,leisure?'Ver no mapa':'Voltar à planta')+stage(esc(current.name),true,current.src?.includes('interiores/'))+`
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
  root.innerHTML=bar(leisure?'Lazer e áreas comuns':'Planta · '+name(u))+`<div class="d-strip">${leisure?
    groups.map((item,i)=>btn('level',esc(item.name),null,'',`data-i="${i}" aria-pressed="${s.level===i}"`)).join(''):rooms(u,q)+(u.floor>=4&&u.floor<=13?btn('layouts','Comparar plantas','compare','v-compare'):'')}</div>
  ${hasImage?`<div class="d-art" tabindex="0" aria-label="Arraste para mover a planta ampliada">
    <div class="d-img"><img draggable="false" alt="${esc(leisure?group.name:name(u))}">${marked}</div>
    ${!leisure&&apartment?btn('interior','Perspectiva 3D','expand','d-interior'):''}
    <div class="d-zooms">${tool('rotate-plan','Girar planta','rotate')}${tool('zoom-in','Ampliar','plus')}${tool('zoom-out','Reduzir','minus')}${tool('zoom-fit','Enquadrar','center')}</div></div>`:
    `<div class="d-empty"><h2>${esc(group?.name||missing)}</h2>${pts.length?'Selecione uma imagem abaixo.':''}</div>`}
    <div class="d-strip d-points">${source?.alternate?btn('alternate',s.alternate?'Planta cadastrada':'Explorar planta ilustrada','map'):''}${pts.map((p,i)=>btn('point',`<b>${i+1}</b> ${esc(p.name)}`,null,'',`data-i="${i}" aria-pressed="${s.index===i}"`)).join('')||'<span>Planta ilustrada · Diamond</span>'}</div>`;
  if(hasImage){
    const image=root.querySelector('.d-img img');
    image.onerror=()=>{if(!signal.aborted)root.querySelector('.d-art').innerHTML=errorText;};
    interactive(root,s.zoom,signal);
    srcFor(a,group).then(src=>{if(!signal.aborted)image.src=src;}).catch(image.onerror);
  }
}
