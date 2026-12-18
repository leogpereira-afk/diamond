import {stock,match,stamp,eligible,solar,daylight,today,time} from './domain.js';
import {shell,btn,tool,icon,name,status,resultLabel} from './ui.js';
import {inventory,details,footer,comparison,solarPanel,angles} from './panels.js';
import {renderMedia,gallery,planFor} from './media.js';
import {facade} from './catalog.js';
import {portfolio} from './portfolio.js';
import {renderVisit,renderLayouts,showable,lastChapter} from './visita.js';
import {renderWalk} from './tour.js';

const style = document.createElement('link');
style.rel='stylesheet';style.href=new URL('viewer.css?v=89',import.meta.url);document.head.append(style);
const visitStyle=document.createElement('link');
visitStyle.rel='stylesheet';visitStyle.href=new URL('visita.css?v=89',import.meta.url);document.head.append(visitStyle);
const initialZoom=()=>({z:1,x:0,y:0});
const compact=()=>matchMedia('(max-width: 860px)').matches;
const overlays=new Set(['plan','leisure','photo','tour','view','compare','album','interior','guide','layouts','sheet','walk']);
const reservedKeys=new Set(['__proto__','constructor','prototype']);
export function openViewer(api,restore){
  const dialog=document.createElement('dialog');
  dialog.className='d3';dialog.setAttribute('aria-label','Diamond · Espelho em 3D');
  dialog.innerHTML=shell();
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector), action=id=>$('[data-act="'+id+'"]');
  const events=new AbortController(), signal=events.signal, f=api.filters;
  const ctx=restore?.key||Math.random().toString(36).slice(2);
  const frames=restore?.frames||[];
  const s={mode:'grid',origin:'',selected:null,rooms:Object.create(null),compare:[],night:false,city:false,
    spin:false,date:today(),minute:720,play:false,level:0,index:-1,zoom:initialZoom(),size:0,list:false,
    comparedRooms:Object.create(null),zooms:Object.create(null),...restore?.s};
  let theater=false;
  const expanded=matchMedia('(max-width:860px) and (min-height:541px)');
  const syncStage=()=>{$('.d-stage').inert=expanded.matches&&s.size===2;};
  expanded.addEventListener('change',syncStage,{signal});
  function restoreButton(root,data){
    if(!data?.act)return false;
    const button=[...root.querySelectorAll('button[data-act]')].find(b=>b.offsetWidth&&!b.closest('[inert]')&&
      ['act','i','q','id','qtd','final'].every(k=>data[k]===b.dataset[k]));
    if(button)button.focus({preventScroll:true});
    return !!button;
  }
  let alive=true,scene,attempt=0,mediaAbort,toastTimer,clock,busy=false,waiting=false,sceneTimer;
  let units=[],issues=[],online=false,previous='',groups=gallery(api.store.getCfg()||{});
  const changes=new Set(), current=()=>units.find(u=>u.id===s.selected), panel=$('.d-content'),layer=$('.d-overlay');
  const focusAction=(key)=>action(key)?.focus({preventScroll:true});
  const notice=msg=>{
    $('.d-toast').textContent=msg;clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{$('.d-toast').textContent='';},3600);
  };
  const updateHistory=()=>history.pushState({d3:ctx,depth:frames.length+1},'',location.href);
  if(history.state?.d3!==ctx)for(let i=0;i<=frames.length;i++)history.pushState({d3:ctx,depth:i+1},'',location.href);
  function push(mode){
    if(s.mode==='guide')s.guide.playing=false;
    frames.push({mode:s.mode,origin:s.origin,selected:s.selected,size:s.size,level:s.level,index:s.index,
      camera:scene?.getCamera(),scroll:panel.scrollTop,zoom:s.zoom,button:{...document.activeElement?.dataset},
      layerScroll:layer.scrollTop,night:s.night});
    s.mode=mode;s.spin=false;s.play=false;s.zoom=initialZoom();s.index=-1;
    updateHistory();panel.scrollTop=0;
  }
  function exit(){
    if(waiting)return;waiting=true;
    if(history.state?.d3===ctx) history.go(-history.state.depth);
    else api.close();
  }
  function back() {
    if(waiting)return;
    if(history.state?.d3!==ctx)return api.close();
    waiting=true;history.back();
  }
  window.addEventListener('popstate',e=>{
    waiting=false;
    if(location.hash && location.hash!=='#/home')return;
    if(e.state?.d3!==ctx){api.close();return;}
    const depth=e.state.depth;
    if(depth>frames.length+1){history.back();return;}
    let prev;
    while(frames.length>=depth){
      prev=frames.pop();
      if(s.mode==='sun')s.night=prev.night;
      const index=s.mode==='photo'?s.index:prev.index;
      const level=s.mode==='photo'?s.level:prev.level;
      Object.assign(s,{mode:prev.mode,origin:prev.origin,size:prev.size,selected:prev.selected,level,index,
        zoom:prev.zoom,spin:false,play:false});
    }
    if(!prev)return;
    if(s.selected&&!current()){s.selected=null;s.mode='grid';}
    paint();
    if(prev.camera)scene?.setCamera(prev.camera);
    panel.scrollTop=prev.scroll;
    layer.scrollTop=prev.layerScroll||0;
    const spot=layer.querySelector('.d-spot[aria-pressed=true]');
    if(spot)spot.focus({preventScroll:true});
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
  function read(){
    const data=stock(api);
    const key=JSON.stringify([data,api.client&&api.showPrices()]);
    if(key===previous)return false;
    const old=new Map(units.map(u=>[u.id,stamp(u)]));
    units=data.units;issues=data.issues;online=data.online;previous=key;
    markFilters();
    for(const u of units)if(old.has(u.id)&&old.get(u.id)!==stamp(u)&&(s.selected===u.id||s.compare.includes(u.id)))changes.add(u.id);
    s.compare=s.compare.filter(id=>units.some(u=>u.id===id));
    if(s.selected&&!current()){s.selected=null;s.mode='grid';notice('Unidade fora do cadastro atual.');}
    groups=gallery(api.store.getCfg()||{});
    return true;
  }
  function refresh(){
    if(!alive)return;
    if(read()){
      // Atualizações do espelho não podem reiniciar a câmera de um tour em andamento.
      if(s.mode!=='walk'&&(s.mode!=='guide'||s.guide.chapter===lastChapter))paint();
      if(changes.size)notice('Dados atualizados. Confira as condições.');
    }
    else legend();
  }
  const sun=()=>s.mode==='sun'?solar(s.date,s.minute):null;
  function syncScene(){
    if(!scene)return;
    const filtered=f.busca||f.status||f.andar;
    const geometry=units.map(({id,number,floor,status,pending,match})=>({id,number,floor,status,pending,match:!filtered||match}));
    scene.set({units:geometry,selected:s.selected,night:s.night,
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
    el.innerHTML=`<details ${collapsed?'open':''}><summary>${icon('down')} <b>${count('Disponível')} aptos. disponíveis</b><span>${state}</span></summary>
      <div><span class="free">${count('Disponível')} livres</span><span class="held">${count('Reservado')} reservados</span><span class="sold">${count('Vendido')} vendidos</span>${shop?' · Loja · '+status(shop):''}</div>
      </details>${!online?btn('retry-sync','Atualizar','rotate'):''}`;
  }
  function controls(){
    const n=action('night');
    n.innerHTML=icon(s.night?'sun':'night')+(s.night?'Dia':'Noite');
    n.disabled=s.mode==='sun';
    for(const [k,v] of Object.entries({night:s.night,sun:s.mode==='sun',free:f.status==='Disponível',city:s.city,spin:s.spin})){
      action(k).setAttribute('aria-pressed',String(v));
    }
    $('.d-tag').textContent=(document.getElementById('previa-aviso')?'Prévia · Dados fictícios · ':'')+'Perspectiva ilustrada';
    $('.d-compass').hidden=s.mode!=='sun';
    $('.d-showcase').hidden=s.mode==='sun';
    $('.d-hint').textContent=s.night?'Luzes acesas indicam unidades vendidas':s.mode==='sun'?'Estudo ilustrativo de luz':s.selected?'':s.spin?'Toque para parar o giro':'Arraste para girar · Toque na fachada';
    legend();
  }
  function drawPanel(){
    const u=current(), changed=changes.has(s.selected);
    const scroll=panel.scrollTop, input=$('#d-find'),focus=input&&input===document.activeElement;
    const caret=focus?input.selectionStart:0, pay=$('.d-pay')?.open;
    const showSun=s.mode==='sun';
    const title=showSun?'Sol e entorno':u?name(u):'Escolher unidade';
    const sub=showSun?time(s.minute):u?status(u):resultLabel(units.filter(x=>x.match).length);
    $('aside').dataset.size=String(s.size);
    syncStage();
    $('aside').dataset.panel=s.mode;
    $('.d-handle').innerHTML=`${s.size && (u||showSun)?tool('back','Voltar','back'):''}
      ${btn('size',`<strong>${title}</strong> <span>${sub}</span>`,s.size===2?'down':'up')}
      ${s.size && !showSun ? u?tool('locate','Localizar na fachada','pin'):tool('layout',s.list?'Ver por andar':'Ver lista',s.list?'grid':'list'):''}
      ${s.size>0?tool('collapse','Recolher','down'):''}`;
    panel.innerHTML=showSun?solarPanel(s):u?details(api,s,u,units,changed):inventory(api,s,units,issues);
    $('.d-footer').innerHTML=showSun?footer(api,s,null):footer(api,s,u,changed,busy);
    if(pay&&$('.d-pay'))$('.d-pay').open=true;
    panel.scrollTop=scroll;
    if(focus&&$('#d-find')){$('#d-find').focus({preventScroll:true});$('#d-find').setSelectionRange(caret,caret);}
  }
  function paint(){
    if(!alive)return;
    const active=document.activeElement,data=active?.dataset;
    if(!s.play){clearInterval(clock);clock=null;}
    const isOverlay=overlays.has(s.mode);
    dialog.classList.toggle('d-night',s.night);
    layer.hidden=!isOverlay;$('.d-layout').inert=isOverlay;$('.d-head').inert=isOverlay;
    mediaAbort?.abort();
    if(layer.dataset.mode!==s.mode)layer.scrollTop=0;
    layer.dataset.mode=s.mode;
    if(isOverlay){
      $('.d-toast').textContent='';
      mediaAbort=new AbortController();
      if(s.mode==='compare')layer.innerHTML=comparison(api,s,units,changes);
      else if(s.mode==='guide')renderVisit(layer,api,s,units,mediaAbort.signal,advance);
      else if(s.mode==='layouts')renderLayouts(layer,api,s,units,current(),mediaAbort.signal);
      else if(s.mode==='walk')renderWalk(layer,s.walk,mediaAbort.signal);
      else renderMedia(layer,api,s,s.mode==='sheet'?units.find(u=>u.id===s.sheet.id):current(),groups,mediaAbort.signal);
      (layer.querySelector('.d-photo')||layer.querySelector('[aria-current=step]')||layer.querySelector('[data-act=back]'))?.focus({preventScroll:true});
      layer.querySelector('.d-points [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
      layer.querySelector('.d-roll [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
    }else{
      layer.replaceChildren();drawPanel();controls();
    }
    syncScene();
    if(!isOverlay&&!scene&&!attempt)load();
    if(active&&!active.isConnected){
      if(active.id==='v-floor')$('#v-floor')?.focus({preventScroll:true});
      else restoreButton(dialog,data);
    }
  }
  function startVisit(direct=false){
    const list=units.filter(showable);
    const u=list.find(x=>x.id===s.selected)||list.find(x=>x.final==='03')||list[0];
    s.guide={direct,chapter:0,playing:false,id:u?.id||null,final:u?.final||'03',q:s.rooms[u?.id]||1};
    push('guide');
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
    if(id==='pool'){leisure(true);return;}
    const u=units.find(v=>v.id===id);
    if(!u||reservedKeys.has(id))return;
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
      s.selected=id;s.size=1;s.spin=false;panel.scrollTop=0;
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
      case 'exit':return exit();
      case 'back':return back();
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
        const parent=s.mode==='guide'?s.guide:current();
        s.sheet={id:parent.id,final:parent.final,q:+el.dataset.qtd};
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
      case 'size':s.size=(s.size+1)%3;break;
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
        if(s.mode==='view'){frames.at(-1).camera=null;back();}
        scene?.focus(s.selected);return;
      case 'add':case 'remove':{
        const key=id||s.selected;
        if(s.compare.includes(key))s.compare=s.compare.filter(v=>v!==key);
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
    const target=$('.d-canvas'),wait=$('.d-wait'), token=++attempt;
    scene?.destroy();scene=null;wait.hidden=false;
    wait.innerHTML=`<img alt="Perspectiva ilustrada" src="${facade}"><div role="status">Preparando a maquete…</div>`;
    function fail(){
      if(!alive||token!==attempt)return;
      attempt++;clearTimeout(sceneTimer);scene?.destroy();scene=null;
      wait.hidden=false;
      wait.querySelector('div').innerHTML='Modo foto · Selecione pelo andar '+btn('retry','Tentar de novo','rotate');
      $('.d-camera').hidden=true;
      if(compact()&&!s.size){s.size=1;drawPanel();}
    }
    sceneTimer=setTimeout(fail,12000);
    import(token===1?'./scene.js?v=89':'./scene.js?v=89&retry='+token).then(({createScene})=>{
      if(!alive||token!==attempt)return;
      scene=createScene(target,{onPick:select,onError:fail,onSpinChange:v=>{s.spin=v;controls();},
        onMove:c=>{$('.d-compass i').style.transform='rotate('+(180-c.azimuth)+'deg)';}});
      syncScene();if(restore?.camera)scene.setCamera(restore.camera);else if(s.selected)scene.focus(s.selected);
      clearTimeout(sceneTimer);wait.hidden=true;$('.d-camera').hidden=false;
    }).catch(fail);
  }
  read();dialog.showModal();if(api.startVisit&&!restore)startVisit(true);paint();
  return {refresh,allowed:api.allowed,destroy(){
    alive=false;clearTimeout(sceneTimer);clearInterval(clock);clearTimeout(toastTimer);
    if(theater&&document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
    events.abort();mediaAbort?.abort();scene?.destroy();dialog.close();dialog.remove();
  }};
}
