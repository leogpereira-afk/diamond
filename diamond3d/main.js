import {stock,match,stamp,eligible,solar,daylight,today,time} from './domain.js';
import {shell,btn,tool,back as backButton,icon,name,status,resultLabel} from './ui.js?v=104';
import {inventory,details,footer,comparison,solarPanel,angles,unitSwitcher,floorSection,groundPanel} from './panels.js?v=104';
import {renderMedia,gallery,planFor,orbitPlan} from './media.js?v=104';
import {facade,plans} from './catalog.js';
import {portfolio} from './portfolio.js';
import {renderVisit,renderLayouts,guideChoice,showable,lastChapter} from './visita.js?v=104';
import {renderWalk} from './tour.js?v=104';
import {renderNearby} from './nearby.js?v=104';
import {videoRecorder} from './recorder.js?v=104';

const style = document.createElement('link');
style.rel='stylesheet';style.href=new URL('viewer.css?v=104',import.meta.url);document.head.append(style);
const visitStyle=document.createElement('link');
visitStyle.rel='stylesheet';visitStyle.href=new URL('visita.css?v=104',import.meta.url);document.head.append(visitStyle);
const initialZoom=()=>({z:1,x:0,y:0});
const compact=()=>matchMedia('(max-width: 860px)').matches;
const overlays=new Set(['plan','leisure','photo','tour','view','compare','album','interior','render-plan','orbit-plan','guide','layouts','sheet','walk','nearby']);
const reservedKeys=new Set(['__proto__','constructor','prototype']);
const canSelectUnit=u=>!!u&&u.status!=='Vendido';
const entranceIndex=portfolio.findIndex(item=>item.key==='entrada');
export function openViewer(api,restore){
  const dialog=document.createElement('dialog');
  dialog.className='d3';dialog.setAttribute('aria-label',api.planId?'Plantas dos apartamentos Diamond':'Diamond · Espelho em 3D');
  dialog.innerHTML=shell();
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector), action=id=>$('[data-act="'+id+'"]');
  const events=new AbortController(), signal=events.signal, f=api.filters;
  const ctx=restore?.key||Math.random().toString(36).slice(2);
  const frames=restore?.frames||[];
  const s={mode:'grid',origin:'',selected:null,rooms:Object.create(null),compare:[],night:false,city:false,
    spin:false,date:today(),minute:720,play:false,level:0,index:-1,zoom:initialZoom(),size:0,list:false,panelClosed:false,
    comparedRooms:Object.create(null),zooms:Object.create(null),browsePlans:false,sectionFloor:null,...restore?.s};
  let theater=false;
  const expanded=matchMedia('(max-width:860px) and (min-height:541px)');
  // No retrato, a alça da ficha inferior continua controlando os três tamanhos.
  const syncStage=()=>{
    const toggle=action('panel'),closed=!expanded.matches&&s.panelClosed
    $('.d-stage').inert=expanded.matches&&s.size===2
    $('aside').hidden=closed
    toggle.hidden=expanded.matches
    toggle.setAttribute('aria-expanded',String(!closed))
    toggle.title=(closed?'Expandir':'Recolher')+' painel lateral'
    toggle.setAttribute('aria-label',toggle.title)
  };
  expanded.addEventListener('change',syncStage,{signal});
  function restoreButton(root,data){
    if(!data?.act)return false;
    const button=[...root.querySelectorAll('button[data-act]')].find(b=>b.offsetWidth&&!b.closest('[inert]')&&
      ['act','i','q','id','qtd','final','mode'].every(k=>data[k]===b.dataset[k]));
    if(button)button.focus({preventScroll:true});
    return !!button;
  }
  let alive=true,scene,attempt=0,mediaAbort,toastTimer,clock,busy=false,waiting=false,sceneTimer;
  let returningToPicker=false, pickerUnit=null, locateOnReturn=null;
  let units=[],issues=[],online=false,previous='',groups=gallery(api.store.getCfg()||{});
  const changes=new Set(), current=()=>units.find(u=>u.id===s.selected), panel=$('.d-content'),layer=$('.d-overlay');
  const previewLabel=$('.d-hover-label');
  let previewButton=null;
  function showPreview(id,anchor){
    previewButton?.classList.remove('d-preview-unit');
    previewButton=null;
    const unit=units.find(u=>u.id===id);
    previewLabel.hidden=!unit;
    if(!unit)return;
    previewLabel.textContent='Apto '+unit.number+' · '+unit.floor+'º andar · '+status(unit);
    const stage=previewLabel.parentElement;
    if(anchor&&anchor.x>=0&&anchor.x<=stage.clientWidth&&anchor.y>=0&&anchor.y<=stage.clientHeight){
      const left=Math.min(stage.clientWidth-previewLabel.offsetWidth-8,anchor.x+16);
      previewLabel.style.left=Math.max(8,left)+'px';
      previewLabel.style.top=Math.max(8,anchor.y-previewLabel.offsetHeight-12)+'px';
    }else{
      previewLabel.style.removeProperty('left');
      previewLabel.style.removeProperty('top');
    }
    previewButton=panel.querySelector('[data-act="pick"][data-id="'+CSS.escape(id)+'"]');
    previewButton?.classList.add('d-preview-unit');
  }
  function previewFromPanel(event){
    if(s.mode!=='grid'||event.pointerType==='touch')return;
    const button=event.target.closest('[data-act="pick"]');
    if(!button)return;
    if(button.contains(event.relatedTarget))return;
    const entering=event.type==='pointerover'||event.type==='focusin';
    scene?.previewUnit(entering?button.dataset.id:null);
  }
  for(const event of ['pointerover','pointerout','focusin','focusout'])panel.addEventListener(event,previewFromPanel,{signal});
  const focusAction=(key)=>action(key)?.focus({preventScroll:true});
  const notice=msg=>{
    $('.d-toast').textContent=msg;clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{$('.d-toast').textContent='';},3600);
  };
  const recording=videoRecorder(dialog,notice,signal);
  const updateHistory=()=>history.pushState({d3:ctx,depth:frames.length+1},'',location.href);
  function push(mode,trigger=document.activeElement){
    if(s.mode==='guide')s.guide.playing=false;
    frames.push({mode:s.mode,origin:s.origin,selected:s.selected,size:s.size,level:s.level,index:s.index,sectionFloor:s.sectionFloor,
      camera:scene?.getCamera(),scroll:panel.scrollTop,zoom:s.zoom,button:{...trigger?.dataset},panelClosed:s.panelClosed,
      layerScroll:layer.scrollTop,night:s.night,filters:mode==='ground'?{...f}:null});
    if(!overlays.has(mode))s.panelClosed=false;
    s.mode=mode;s.spin=false;s.play=false;s.zoom=initialZoom();s.index=-1;
    updateHistory();panel.scrollTop=0;
  }
  function exit(){
    if(recording.finish())return;
    if(waiting)return;waiting=true;
    if(history.state?.d3===ctx) history.go(-history.state.depth);
    else api.close(s.selected);
  }
  function back() {
    if(waiting)return;
    if(history.state?.d3!==ctx)return api.close(s.selected);
    waiting=true;history.back();
  }
  window.addEventListener('popstate',e=>{
    waiting=false;
    if(location.hash && location.hash!=='#/home')return;
    if(e.state?.d3!==ctx){
      if(recording.finish()){updateHistory();return;}
      api.close(s.selected);return;
    }
    const depth=e.state.depth, wasInSection=!!s.sectionFloor;
    if(depth>frames.length+1){history.back();return;}
    let prev;
    while(frames.length>=depth){
      prev=frames.pop();
      if(prev.filters){Object.assign(f,prev.filters);markFilters();}
      if(s.mode==='sun')s.night=prev.night;
      const index=s.mode==='photo'?s.index:prev.index;
      const level=s.mode==='photo'?s.level:prev.level;
      Object.assign(s,{mode:prev.mode,origin:prev.origin,size:prev.size,selected:prev.selected,level,index,panelClosed:!!prev.panelClosed,
        zoom:prev.zoom,spin:false,play:false,sectionFloor:prev.sectionFloor??null});
    }
    if(!prev)return;
    clearUnavailableSelection();
    const picker=returningToPicker;returningToPicker=false;
    if(picker)s.panelClosed=false;
    if(picker&&s.mode==='grid'){
      s.browsePlans=true;
      if(compact())s.size=2;
    }
    paint();
    // O renderizador recompõe suavemente a câmera externa capturada ao abrir o prédio.
    if(prev.camera&&!(wasInSection&&!s.sectionFloor))scene?.setCamera(prev.camera,s.mode==='section');
    if(locateOnReturn){
      if(canSelectUnit(units.find(u=>u.id===locateOnReturn)))scene?.focus(locateOnReturn);
      locateOnReturn=null;
    }
    panel.scrollTop=prev.scroll;
    layer.scrollTop=prev.layerScroll||0;
    const spot=layer.querySelector('.d-spot[aria-pressed=true]');
    if(picker){
      const selected=[...panel.querySelectorAll('[data-act=pick]')].find(el=>el.dataset.id===pickerUnit);
      const target=s.mode==='guide'?$('#v-floor')||layer.querySelector('[data-act=final][aria-pressed=true]'):selected||$('#d-section-floor')||$('#d-find');
      target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest',inline:'nearest'});
    }else if(spot)spot.focus({preventScroll:true});
    else if(!restoreButton(dialog,prev.button)&&!overlays.has(s.mode))$('.d-canvas').focus({preventScroll:true});
  },{signal});
  dialog.addEventListener('cancel',e=>{
    e.preventDefault();
    // O navegador pode encerrar o diálogo nativo mesmo com camadas ainda abertas.
    if(!e.cancelable&&frames.length)queueMicrotask(()=>{if(alive&&!dialog.open)dialog.showModal();});
    back();
  },{signal});
  function markFilters(){
    units=units.map(u=>({...u,match:!!match(u,f)}));
  }
  function clearUnavailableSelection(){
    const sheet=s.mode==='sheet'||(s.mode==='orbit-plan'&&frames.at(-1)?.mode==='sheet');
    const id=(sheet&&s.sheet?.id)||s.selected;
    if(!id)return;
    const unit=units.find(u=>u.id===id);
    if(canSelectUnit(unit))return;
    s.selected=null;
    s.mode=s.sectionFloor?'section':'grid';
    notice(unit?'Esta unidade foi vendida. Escolha outra.':'Unidade fora do cadastro atual.');
  }
  function read(){
    const data=stock(api);
    const key=JSON.stringify([data,api.client&&api.showPrices()]);
    if(key===previous)return false;
    const old=new Map(units.map(u=>[u.id,stamp(u)]));
    units=data.units;issues=data.issues;online=data.online;previous=key;
    markFilters();
    for(const u of units)if(old.has(u.id)&&old.get(u.id)!==stamp(u)&&(s.selected===u.id||s.compare.includes(u.id)))changes.add(u.id);
    s.compare=s.compare.filter(id=>units.some(u=>u.id===id&&canSelectUnit(u)));
    clearUnavailableSelection();
    groups=gallery(api.store.getCfg()||{});
    return true;
  }
  function refresh(){
    if(!alive)return;
    if(read()){
      if(api.planId&&!current()){exit();return;}
      // Atualizações do espelho não podem reiniciar a câmera de um tour em andamento.
      if(!['walk','nearby'].includes(s.mode)&&(s.mode!=='guide'||s.guide.chapter===lastChapter))paint();
      if(changes.has(s.selected)||s.compare.some(id=>changes.has(id)))notice('Dados atualizados. Confira as condições.');
    }
    else legend();
  }
  const sun=()=>s.mode==='sun'?solar(s.date,s.minute):null;
  function syncScene(){
    if(!scene)return;
    const filtered=s.sectionFloor||f.busca||f.status||f.andar;
    const geometry=units.map(({id,number,floor,status,pending,match})=>({id,number,floor,status,pending,match:!filtered||match}));
    scene.set({units:geometry,selected:s.selected,night:s.night,sectionFloor:s.sectionFloor,
      previewEnabled:!s.sectionFloor&&(s.mode==='grid'||s.mode==='unit'),
      surroundings:s.city,available:f.status==='Disponível',sun:sun(),spin:s.spin});
    scene.pause(document.hidden||overlays.has(s.mode));
  }
  function legend(){
    const el=$('.d-legend'),collapsed=el.querySelector('details')?.open??!compact();
    const apartments=units.filter(u=>u.floor),shop=units.find(u=>!u.floor);
    const count=st=>apartments.filter(u=>u.status===st).length;
    const last=api.store.status().ultimaAtualizacao;
    const stamp=last?new Date(last).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
    const state=online?'Atualizado '+stamp:'Atualização pendente';
    const signature=JSON.stringify([units.map(u=>[u.status,u.pending,u.match]),state]);
    if(el.dataset.signature===signature)return;
    el.dataset.signature=signature;
    el.innerHTML=`<details ${collapsed?'open':''}><summary>${icon('down')} <b>${count('Disponível')} aptos. disponíveis no prédio<em class="d-night-info">Janelas acesas indicam unidades vendidas</em></b><span>${state}</span></summary>
      <div><span class="free">${count('Disponível')} livres</span><span class="held">${count('Reservado')} reservados</span><span class="sold">${count('Vendido')} vendidos</span>${shop?' · Loja · '+status(shop):''}</div>
      </details>${!online?btn('retry-sync','Atualizar','rotate'):''}`;
  }
  function controls(){
    const n=action('night');
    n.innerHTML=icon(s.night?'sun':'night')+(s.night?'Dia':'Noite');
    n.disabled=s.mode==='sun';
    const entry=action('section');
    entry.hidden=s.mode==='sun';
    entry.querySelector('span').textContent=s.sectionFloor?'Ver andares':'Abrir prédio';
    entry.setAttribute('aria-expanded',String(!!s.sectionFloor));
    action('sun').disabled=!!s.sectionFloor;
    const atGround=s.mode==='ground',viewingShop=current()?.floor===0;
    action('ground').hidden=atGround||!!s.sectionFloor||s.mode==='sun';
    action('nearby').hidden=!!s.sectionFloor||s.mode==='sun';
    for(const [k,v] of Object.entries({night:s.night,sun:s.mode==='sun',free:f.status==='Disponível',city:s.city,spin:s.spin})){
      action(k).setAttribute('aria-pressed',String(v));
    }
    $('.d-tag').textContent=(document.getElementById('previa-aviso')?'Prévia · Dados fictícios · ':'')+(s.sectionFloor&&scene?s.sectionFloor+'º andar · Corte ilustrado':'Perspectiva ilustrada');
    $('.d-compass').hidden=s.mode!=='sun';
    $('.d-showcase').hidden=atGround||s.mode==='sun'||!!s.sectionFloor;
    $('.d-legend').hidden=atGround||viewingShop;
    if(!scene){
      const fallback=$('.d-wait img');
      if(fallback)fallback.setAttribute('src',atGround||viewingShop?portfolio[entranceIndex].fallback:facade);
    }
    const hint=$('.d-hint');
    if(s.sectionFloor){
      const canPick=units.some(u=>u.floor===s.sectionFloor&&u.match&&canSelectUnit(u));
      hint.textContent=scene?(canPick?'Toque em uma unidade do andar':'Nenhuma unidade selecionável neste andar com os filtros atuais.'):'';
    }else{
      hint.textContent=atGround||viewingShop?'':s.night?'Janelas acesas indicam unidades vendidas':s.mode==='sun'?'Estudo ilustrativo de luz':s.selected?'':s.spin?'Toque para parar o giro':'Arraste para girar · Toque na fachada';
    }
    legend();
  }
  function drawPanel(){
    const u=current(), changed=changes.has(s.selected);
    const scroll=panel.scrollTop, input=$('#d-find'),focus=input&&input===document.activeElement;
    const caret=focus?input.selectionStart:0, pay=$('.d-pay')?.open;
    const showSun=s.mode==='sun',showFloor=s.mode==='section';
    const title=showSun?'Sol e entorno':showFloor?'Explorar andares':u?name(u):'Escolher unidade';
    const sub=showSun?time(s.minute):showFloor?(s.size?'':s.sectionFloor+'º andar'):u?status(u):resultLabel(units.filter(x=>x.match).length);
    $('aside').dataset.size=String(s.size);
    syncStage();
    $('aside').dataset.panel=s.mode;
    if(s.mode==='ground'){
      $('.d-handle').innerHTML='';
      panel.innerHTML=groundPanel(frames.at(-1)?.mode);
      $('.d-footer').innerHTML='';
      return;
    }
    $('.d-handle').innerHTML=showFloor?`${btn('section-exit','Voltar à fachada','back','d-link')}
      ${btn('size',`<strong>${title}</strong> <span>${sub}</span>`,s.size?'down':'up','','aria-expanded="'+!!s.size+'"')}`:
      `${s.size && (u||showSun)?tool('back','Voltar','back'):''}
        ${btn('size',`<strong>${title}</strong> <span>${sub}</span>`,s.size===2?'down':'up','','aria-expanded="'+!!s.size+'" aria-controls="d-commercial-panel"')}
        ${s.size && !showSun && !s.sectionFloor ? u?tool('locate','Localizar na fachada','pin'):tool('layout',s.list?'Ver por andar':'Ver lista',s.list?'grid':'list'):''}
        ${s.size>0?tool('collapse','Recolher','down'):''}`;
    const group=s.sectionFloor?units.filter(x=>x.floor===s.sectionFloor):units;
    panel.innerHTML=showSun?solarPanel(s):showFloor?floorSection(api,s,group,sectionFloors()):u?details(api,s,u,s.sectionFloor?group.filter(x=>x.match):group,changed,frames.at(-1)?.mode==='ground'):inventory(api,s,units,issues);
    $('.d-footer').innerHTML=showSun?footer(api,s,null):footer(api,s,u,changed,busy);
    if(pay&&$('.d-pay'))$('.d-pay').open=true;
    panel.scrollTop=scroll;
    if(focus&&$('#d-find')){$('#d-find').focus({preventScroll:true});$('#d-find').setSelectionRange(caret,caret);}
  }
  function sectionFloors(){
    return [...new Set(units.filter(u=>u.floor>0&&(!f.andar||String(u.floor)===f.andar)).map(u=>u.floor))].sort((a,b)=>a-b);
  }
  function openSection(){
    if(s.mode==='section'){s.panelClosed=false;s.size=1;paint();$('#d-section-floor')?.focus({preventScroll:true});return;}
    if(s.sectionFloor)return chooseUnit();
    const floors=sectionFloors();
    if(!floors.length)return notice('Selecione um pavimento de apartamentos no filtro de andar.');
    const matched=floors.filter(n=>units.some(u=>u.match&&u.floor===n));
    const initial=matched.includes(current()?.floor)?current().floor:matched.includes(8)?8:matched[0]??floors[0];
    push('section');Object.assign(s,{sectionFloor:initial,selected:null,size:1});paint();
    $('#d-section-floor')?.focus({preventScroll:true});
  }
  function neighbors(){
    const filtered=units.filter(u=>canSelectUnit(u)&&u.floor>0&&u.match&&(!s.sectionFloor||u.floor===s.sectionFloor)).sort((a,b)=>
      (api.planId?a.floor-b.floor:b.floor-a.floor)||a.number.localeCompare(b.number));
    const i=filtered.findIndex(u=>u.id===s.selected);
    return i<0?[]:[filtered[i-1],filtered[i+1]];
  }
  function chooseUnit(){
    if(waiting)return;
    if(api.planId)return exit();
    const i=frames.findLastIndex(frame=>['grid','guide','section'].includes(frame.mode));
    if(i<0||history.state?.d3!==ctx)return back();
    const sheet=s.mode==='sheet'||(s.mode==='orbit-plan'&&frames.at(-1)?.mode==='sheet');
    if(frames[i].mode==='grid')s.browseRooms=sheet?s.sheet.q:s.rooms[s.selected]||1;
    returningToPicker=true;pickerUnit=sheet?s.sheet.id:s.selected;
    waiting=true;history.go(i-frames.length);
  }
  function adjacent(id){
    const target=neighbors().find(u=>u?.id===id);
    if(!target)return;
    s.rooms[id]=s.rooms[s.selected]||1;
    s.selected=id;s.index=-1;s.alternate=false;s.zoom=initialZoom();
    const previous=frames.at(-1);
    if(previous?.mode==='unit')Object.assign(previous,{selected:id,scroll:0,camera:null});
    if(previous?.mode==='grid'||previous?.mode==='section')previous.button={act:previous.mode==='section'?'section-plan':'pick',id};
    if(!s.sectionFloor)scene?.focus(id);
  }
  function drawOrbit(signal){
    const plan=s.orbit;
    const title=plan.number?'Unidade '+plan.number:'Final '+plan.final;
    const type=plan.rooms===2?'2 quartos · Alturas ilustrativas':'1 quarto';
    layer.innerHTML=`<div class="d-bar">${backButton('Voltar à planta')}<div class="d-media-heading"><h2><span class="d-orbit-prefix">Planta em 3D · </span>${api.esc(title)}</h2><small><span class="d-orbit-prefix">Final ${api.esc(plan.final)} · </span>${type}</small></div>${tool('close-layer','Fechar visualização','close')}</div>
      <div class="d-art d-unit-orbit"><div class="d-orbit-surface"></div><p class="d-orbit-message" role="status">Abrindo apartamento…</p>
      <div class="d-zooms" role="group" aria-label="Mover apartamento">${tool('orbit-left','Girar para a esquerda','prev')}${tool('orbit-right','Girar para a direita','next')}${tool('orbit-out','Afastar','minus')}${tool('orbit-in','Aproximar','plus')}${tool('orbit-reset','Enquadrar apartamento','center')}</div></div>`;
    const host=layer.querySelector('.d-unit-orbit');
    const message=host.querySelector('[role=status]');
    const unavailable=reason=>{
      if(signal.aborted)return;
      host.querySelector('.d-zooms').hidden=true;
      message.hidden=false;
      message.textContent=reason==='model'?'Não foi possível carregar o apartamento. Volte à planta e tente novamente.':'O 3D está indisponível neste navegador. Use Voltar à planta para continuar.';
    };
    import('./unit-orbit.js?v=104').then(({openUnitOrbit})=>{
      if(signal.aborted)return;
      return openUnitOrbit(host,plan,s.orbitCamera,signal,unavailable);
    }).catch(unavailable);
  }
  function paint(){
    if(!alive)return;
    scene?.previewUnit(null);
    const active=document.activeElement,data=active?.dataset;
    if(!s.play){clearInterval(clock);clock=null;}
    const isOverlay=overlays.has(s.mode);
    if(isOverlay)recording.finish();
    dialog.classList.toggle('d-night',s.night);
    layer.hidden=!isOverlay;$('.d-layout').inert=isOverlay;$('.d-head').inert=isOverlay;
    mediaAbort?.abort();
    if(layer.dataset.mode!==s.mode)layer.scrollTop=0;
    layer.dataset.mode=s.mode;
    if(isOverlay){
      $('.d-toast').textContent='';
      mediaAbort=new AbortController();
      if(s.mode==='orbit-plan')drawOrbit(mediaAbort.signal);
      else if(s.mode==='compare')layer.innerHTML=comparison(api,s,units,changes);
      else if(s.mode==='guide')renderVisit(layer,api,s,units,mediaAbort.signal,advance);
      else if(s.mode==='layouts')renderLayouts(layer,api,s,units,current(),mediaAbort.signal);
      else if(s.mode==='walk')renderWalk(layer,s.walk,mediaAbort.signal);
      else if(s.mode==='nearby')renderNearby(layer,mediaAbort.signal,frames.at(-1)?.mode);
      else renderMedia(layer,api,s,s.mode==='sheet'?units.find(u=>u.id===s.sheet.id):current(),groups,mediaAbort.signal);
      if(s.mode==='sheet'||(current()?.floor&&(['plan','interior','render-plan','orbit-plan','layouts','view'].includes(s.mode)||(s.mode==='photo'&&s.origin==='plan')))){
        layer.insertAdjacentHTML('beforeend',unitSwitcher(api,s.mode==='plan'?neighbors():null,s.sectionFloor));
      }
      (layer.querySelector('.d-photo')||layer.querySelector('[aria-current=step]')||layer.querySelector('[data-act=back]'))?.focus({preventScroll:true});
      layer.querySelector('.d-points [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
      layer.querySelector('.d-roll [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
    }else{
      layer.replaceChildren();drawPanel();controls();
    }
    syncScene();
    if(!isOverlay&&!scene&&!attempt)load();
    if(active&&!active.isConnected){
      if(active.id==='v-floor'||active.id==='d-section-floor')$('#'+active.id)?.focus({preventScroll:true});
      else restoreButton(dialog,data);
    }
  }
  function startVisit(direct=false){
    const list=units.filter(showable);
    const u=list.find(x=>x.id===s.selected)||list.find(x=>x.final==='03')||list[0];
    s.guide={direct,chapter:0,playing:false,id:u?.id||null,final:u?.final||'03',q:s.rooms[u?.id]||1};
    push('guide');s.sectionFloor=null;
  }
  function advance(i,playing=false){
    if(s.mode!=='guide'||!Number.isInteger(i)||i<0||i>lastChapter)return;
    Object.assign(s.guide,{chapter:i,playing:playing&&i<lastChapter});
    layer.scrollTop=0;paint();
  }
  function chooseRoom(q){
    const prev=s.rooms[s.selected]||1,frame=s.mode==='layouts'?frames.at(-1):s;
    if(frame?.mode==='plan'&&prev!==q){
      if(!s.alternate)s.zooms[s.selected+'-'+prev]=frame.zoom;
      frame.index=-1;frame.zoom=s.zooms[s.selected+'-'+q]||initialZoom();s.alternate=false;
    }
    s.rooms[s.selected]=q;
  }
  function syncFullscreen(){
    if(!document.fullscreenElement)theater=false;
    const button=layer.querySelector('.v-fs');
    if(button){
      button.title=document.fullscreenElement?'Sair da tela cheia':'Tela cheia';
      button.setAttribute('aria-label',button.title);
    }
  }
  document.addEventListener('fullscreenchange',syncFullscreen,{signal});
  function select(id){
    if(s.mode==='sun'){notice('Volte à fachada para selecionar a unidade.');return;}
    if(id==='pool'){if(!s.sectionFloor)leisure(true);return;}
    const u=units.find(v=>v.id===id);
    if(!canSelectUnit(u)||reservedKeys.has(id))return;
    if(s.sectionFloor&&(!u.match||u.floor!==s.sectionFloor)){
      notice('Escolha uma unidade do andar exibido.');return;
    }
    if(s.mode==='grid'&&s.browsePlans&&u.floor){
      if(s.browseRooms)s.rooms[id]=s.browseRooms;
      push('plan');s.selected=id;s.origin='plan';s.alternate=false;
      paint();scene?.focus(id);return;
    }
    if(s.mode==='compare'){
      if(s.comparedRooms[id])s.rooms[id]=s.comparedRooms[id];
      const prev=frames.at(-1);
      if(prev.mode==='grid'){
        s.mode='unit';s.selected=id;s.size=1;s.spin=false;panel.scrollTop=0;
        paint();scene?.focus(id);return;
      }
      Object.assign(prev,{mode:'unit',selected:id,size:1,camera:null,scroll:0});
      back();
    }else{
      if(s.mode!=='unit')push('unit');
      s.selected=id;s.size=1;s.spin=false;s.panelClosed=false;panel.scrollTop=0;
      paint();focusAction('back');
    }
    scene?.focus(id);
  }
  function leisure(pool=false){
    push('leisure');s.origin='leisure';s.level=0;
    if(pool){s.index=0;push('photo');s.index=0;}
    paint();
  }
  function simulate(){
    if(recording.finish())return;
    const u=current();
    if(!eligible(api,u)||busy||changes.has(u.id))return;
    const signature=stamp(u),q=s.rooms[u.id]||1;
    busy=true;drawPanel();
    Promise.resolve().then(()=>api.store.pull()).then(()=>{
      if(!alive||!api.allowed())return;
      refresh();
      if(s.mode!=='unit'||u.id!==s.selected||q!==(s.rooms[u.id]||1))return;
      if(stamp(current())!==signature||!eligible(api,current())||changes.has(u.id)){
        notice('A condição mudou. Confira a ficha atualizada.');return;
      }
      api.simulate(u.id,q,{s,frames,camera:scene?.getCamera(),key:ctx});
    }).catch(()=>notice('Não foi possível conferir a tabela. Tente novamente.')).finally(()=>{
      busy=false;if(alive&&!overlays.has(s.mode))drawPanel();
    });
  }
  function setTime(minute){
    const [start,end]=daylight(s.date);
    s.minute=Math.min(end,Math.max(start,Math.round(minute)));
    if(!$('#d-range'))return;
    $('.d-handle span').textContent=time(s.minute);
    $('#d-range').value=s.minute;$('#d-time').textContent=time(s.minute);$('#d-angles').textContent=angles(sun());
    scene?.set({sun:sun()});
  }
  function changeFilter(){
    markFilters();paint();
  }
  function handle(k,el){
    const i=Number(el.dataset.i),id=el.dataset.id;
    switch(k){
      case 'record':return recording.toggle(scene);
      case 'exit':return exit();
      case 'back':return back();
      case 'choose-unit':return chooseUnit();
      case 'panel':
        s.panelClosed=!s.panelClosed;
        syncStage();
        return;
      case 'nearby':push('nearby',el);break;
      case 'ground':
        if(s.mode!=='grid'&&s.mode!=='unit'||s.sectionFloor)return;
        push('ground',el);s.selected=null;s.size=1;
        paint();scene?.focus(null,{ground:true});focusAction('ground-photo');return;
      case 'ground-photo':
        if(s.mode!=='ground'&&!(s.mode==='unit'&&current()?.floor===0&&canSelectUnit(current())))return;
        push('album',el);s.index=entranceIndex;break;
      case 'section':return openSection();
      case 'section-exit':if(s.mode==='section')return back();return;
      case 'section-plan':{
        const u=units.find(x=>x.id===id&&x.match&&x.floor===s.sectionFloor);
        if(s.mode!=='section'||!canSelectUnit(u))return;
        push('plan');s.selected=u.id;s.origin='plan';s.alternate=false;break;
      }
      case 'adjacent':adjacent(id);break;
      case 'pick-mode':s.browsePlans=el.dataset.mode==='plan';s.browseRooms=null;break;
      case 'guide':startVisit();break;
      case 'chapter':return advance(i);
      case 'auto':return advance(s.guide.chapter,!s.guide.playing);
      case 'final':s.guide.final=el.dataset.final;s.guide.id=null;break;
      case 'visit-rooms':s.guide.q=+el.dataset.qtd;break;
      case 'visit-unit':{
        const u=units.find(x=>x.id===id);
        if(s.guide.id!==id||!showable(u)){paint();return;}
        s.rooms[id]=s.guide.q;
        s.mode='unit';s.selected=id;s.size=1;panel.scrollTop=0;
        paint();scene?.focus(id);return;
      }
      case 'layouts':push('layouts');break;
      case 'zoom-sheet':{
        const inGuide=s.mode==='guide';
        const unit=inGuide?guideChoice(units,s.guide).unit:current();
        if(!inGuide&&!canSelectUnit(unit))return;
        s.sheet={id:unit?.id||null,final:unit?.final||s.guide.final,q:+el.dataset.qtd};
        push('sheet');break;
      }
      case 'apply-rooms':chooseRoom(+el.dataset.qtd);return back();
      case 'walk':
        if(i!==0&&i!==1)return;
        if(s.mode!=='walk')push('walk');
        s.walk=i;break;
      case 'theater':
        if(document.fullscreenElement)document.exitFullscreen().catch(syncFullscreen);
        else document.documentElement.requestFullscreen().then(()=>{theater=true;syncFullscreen();})
          .catch(()=>notice('Tela cheia indisponível neste navegador.'));
        return;
      case 'close-layer':{
        // Na apresentação, o X da galeria, da planta e do seletor de tour volta ao roteiro.
        if(frames.at(-1)?.mode==='guide'||frames.at(-1)?.mode==='layouts')return back();
        const dest=frames.findIndex(x=>overlays.has(x.mode));
        if(dest<0)return back();
        return history.go(dest-frames.length-1);
      }
      case 'pick':return select(id);
      case 'size':s.size=s.mode==='section'?(s.size?0:1):(s.size+1)%3;break;
      case 'collapse':s.size=0;break;
      case 'layout':s.list=!s.list;break;
      case 'free':
        f.status=f.status==='Disponível'?'':'Disponível';
        markFilters();
        if(s.mode==='unit'&&!current()?.match)return back();
        if(compact()&&s.mode==='grid')s.size=1;
        break;
      case 'sold':f.verVendidas=!f.verVendidas;return changeFilter();
      case 'clear':Object.assign(f,{status:'',busca:'',andar:''});return changeFilter();
      case 'plus':case 'minus':scene?.zoom(k==='plus'?1.24:1/1.24);return;
      case 'reset':s.spin=false;scene?.reset();break;
      case 'spin':s.spin=!s.spin;break;
      case 'night':s.night=!s.night;break;
      case 'city':s.city=!s.city;break;
      case 'sun':if(s.mode==='sun')return back();push('sun');s.night=false;s.size=1;scene?.focus('sun');break;
      case 'morning':case 'noon':case 'afternoon':s.play=false;setTime({morning:480,noon:720,afternoon:960}[k]);break;
      case 'play':
        s.play=!s.play;
        if(s.play){
          const [start,end]=daylight(s.date);if(s.minute>=end)s.minute=start;
          clock=setInterval(()=>{if(!document.hidden){setTime(s.minute+4);if(s.minute>=end){s.play=false;paint();}}},90);
        }
        break;
      case 'leisure':return leisure();
      case 'room':chooseRoom(Number(el.dataset.q));break;
      case 'alternate':s.alternate=!s.alternate;s.index=-1;s.zoom=initialZoom();break;
      case 'plan':push('plan');s.origin='plan';s.alternate=false;break;
      case 'album':push('album');s.index=Number.isInteger(i)?i:0;break;
      case 'frame':s.index=i;s.zoom=initialZoom();break;
      case 'interior':push('interior');break;
      case 'render-plan':push('render-plan');break;
      case 'orbit-plan':{
        const sheet=s.mode==='sheet';
        if(!sheet&&s.mode!=='plan')return;
        const u=sheet?units.find(item=>item.id===s.sheet.id):current();
        const q=sheet?s.sheet.q:s.rooms[s.selected]||1,final=sheet?s.sheet.final:u?.final;
        const source=u?planFor(api,u,q):plans[final+'-'+q];
        const model=orbitPlan(api,u,q,!sheet&&s.alternate?source?.alternate:source,final);
        if(!model)return;
        push('orbit-plan');s.orbit=model;s.orbitCamera={};break;
      }
      case 'view':case 'tour':case 'compare':push(k);break;
      case 'level':s.level=i;s.index=-1;s.zoom=initialZoom();break;
      case 'point':push('photo');s.index=i;break;
      case 'next':case 'previous':{
        s.zoom=initialZoom();
        if(s.mode==='album'){
          s.index=(s.index+(k==='next'?1:-1)+portfolio.length)%portfolio.length;
          break;
        }
        const source=s.origin==='leisure'?groups[s.level]:planFor(api,current(),s.rooms[s.selected]||1);
        const n=(s.alternate&&source?.alternate?source.alternate:source).points.length;
        s.index=(s.index+(k==='next'?1:-1)+n)%n;break;
      }
      case 'locate':
        if(s.mode==='view'){
          Object.assign(frames.at(-1),{camera:null,sectionFloor:null});
          locateOnReturn=s.selected;return back();
        }
        scene?.focus(s.selected);return;
      case 'add':case 'remove':{
        const key=id||s.selected;
        if(s.compare.includes(key))s.compare=s.compare.filter(v=>v!==key);
        else if(!canSelectUnit(units.find(u=>u.id===key)))return;
        else if(s.compare.length<3){s.comparedRooms[key]=s.rooms[key]||1;s.compare.push(key);notice('Unidade adicionada à comparação.');}
        else return notice('Remova uma opção para comparar outra.');
        if(s.mode==='compare'&&!s.compare.length)return back();break;
      }
      case 'another':return history.go(-frames.length);
      case 'confirm':changes.delete(s.selected);break;
      case 'simulate':return simulate();
      case 'retry-sync':return api.store.pull().then(refresh).catch(()=>notice('Ainda sem conexão.'));
      case 'retry':return load();
      default:return;
    }
    paint();
  }
  dialog.addEventListener('click',e=>{const el=e.target.closest('button[data-act]');if(el&&!el.disabled)handle(el.dataset.act,el);},{signal});
  dialog.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='d-find'){f.busca=el.value.trim().toUpperCase();changeFilter();}
    if(el.id==='d-range'){setTime(+el.value);}
  },{signal});
  dialog.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='d-section-floor'&&s.mode==='section'){
      const n=Number(el.value);
      if(sectionFloors().includes(n)){s.sectionFloor=n;panel.scrollTop=0;paint();}
      return;
    }
    if(el.id==='v-floor'){s.guide.id=el.value;paint();return;}
    if(el.id==='d-floor'||el.id==='d-status'){f[el.id==='d-floor'?'andar':'status']=el.value;changeFilter();}
    if(el.id==='d-day'&&el.value&&el.validity.valid){s.date=el.value;s.play=false;setTime(s.minute);paint();}
  },{signal});
  dialog.addEventListener('keydown',e=>{
    if(e.defaultPrevented)return;
    if(s.mode==='guide'&&!e.target.closest('select,input')&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();return advance(s.guide.chapter+(e.key==='ArrowLeft'?-1:1));
    }
    if(e.key==='Escape'&&!e.isComposing){
      e.preventDefault();
      if(!e.repeat)back();
      return;
    }
    if(['photo','album'].includes(s.mode)&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();handle(e.key==='ArrowLeft'?'previous':'next',dialog);
    }
    if(e.target.closest('.d-canvas')&&scene){
      const c=scene.getCamera();
      if(e.key==='+'||e.key==='-')scene.zoom(e.key==='+'?1.2:.83);
      if(e.key.startsWith('Arrow')){
        e.preventDefault();
        scene.setCamera({...c,azimuth:c.azimuth+(e.key==='ArrowLeft'?-12:e.key==='ArrowRight'?12:0),
          elevation:c.elevation+(e.key==='ArrowUp'?5:e.key==='ArrowDown'?-5:0)});
      }
    }
  },{signal});
  window.addEventListener('offline',refresh,{signal});
  window.addEventListener('online',()=>api.store.pull().then(refresh),{signal});
  document.addEventListener('visibilitychange',()=>scene?.pause(document.hidden||overlays.has(s.mode)),{signal});
  function load(){
    clearTimeout(sceneTimer);
    recording.finish();action('record').disabled=true;
    const target=$('.d-canvas'),wait=$('.d-wait'), token=++attempt;
    scene?.destroy();scene=null;wait.hidden=false;
    wait.innerHTML=`<img alt="Perspectiva ilustrada" src="${facade}"><div role="status">Preparando a maquete…</div>`;
    function fail(){
      if(!alive||token!==attempt)return;
      recording.finish();action('record').disabled=true;
      attempt++;clearTimeout(sceneTimer);scene?.destroy();scene=null;
      wait.hidden=false;
      wait.querySelector('div').innerHTML='Modo foto · Selecione pelo andar '+btn('retry','Tentar de novo','rotate');
      $('.d-camera').hidden=true;controls();
      if(compact()&&!s.size){s.size=1;drawPanel();}
    }
    sceneTimer=setTimeout(fail,12000);
    import(token===1?'./scene.js?v=104':'./scene.js?v=104&retry='+token).then(({createScene})=>{
      if(!alive||token!==attempt)return;
      scene=createScene(target,{onPick:select,onPreview:showPreview,onError:fail,onSpinChange:v=>{s.spin=v;controls();},
        onMove:c=>{$('.d-compass i').style.transform='rotate('+(180-c.azimuth)+'deg)';}});
      if(s.sectionFloor){
        const external=frames.findLast(frame=>!frame.sectionFloor&&frame.camera);
        if(external)scene.setCamera(external.camera);
      }
      syncScene();
      if(restore?.camera)scene.setCamera(restore.camera);
      else if(s.mode==='ground')scene.focus(null,{ground:true});
      else if(s.selected&&!s.sectionFloor)scene.focus(s.selected);
      clearTimeout(sceneTimer);wait.hidden=true;$('.d-camera').hidden=false;action('record').disabled=false;controls();
    }).catch(fail);
  }
  read();
  if(api.planId){
    if(!units.some(u=>u.id===api.planId&&u.floor>0&&canSelectUnit(u))){
      events.abort();dialog.remove();throw Error('Unidade sem vínculo com a planta');
    }
    Object.assign(s,{mode:'plan',origin:'plan',selected:api.planId,rooms:api.planRooms||s.rooms});
  }
  if(history.state?.d3!==ctx)for(let i=0;i<=frames.length;i++)history.pushState({d3:ctx,depth:i+1},'',location.href);
  dialog.showModal();if(api.startVisit&&!restore)startVisit(true);paint();
  return {refresh,allowed:api.allowed,destroy(){
    alive=false;clearTimeout(sceneTimer);clearInterval(clock);clearTimeout(toastTimer);
    if(theater&&document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
    events.abort();mediaAbort?.abort();scene?.destroy();dialog.close();dialog.remove();
  }};
}
