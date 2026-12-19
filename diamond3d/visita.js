import {btn,tool,icon,area} from './ui.js?v=100';
import {portfolio} from './portfolio.js';
import {amount} from './domain.js';
import {plans} from './catalog.js';
import {planFor,srcFor} from './media.js?v=100';

// Cada cena usa a imagem comercial inteira no ampliador. Os focos só valem para a capa.
export const chapters=[
  {label:'Localização',key:'aerea',position:'69% 53%',kicker:'Montes Claros · MG',
   title:'Ao lado do<br>Parque Municipal.',text:'O Diamond fica de frente para a Avenida Mestra Fininha. Veja como a torre se insere na cidade.',
   next:'Conhecer a entrada',credit:'Inserção aérea'},
  {label:'Chegada',key:'entrada',position:'51% 67%',kicker:'Acesso ao edifício',
   title:'Da rua<br>ao hall.',text:'A entrada da garagem é independente da portaria. No térreo, o acesso de pedestres fica ao lado da loja.',
   next:'Entrar no apartamento',credit:'Entrada e loja',extra:['hall','Ver o hall']},
  {label:'Apartamento',key:'sala-central',walk:0,position:'65% 58%',kicker:'Interiores · Decorado',
   title:'Da bancada<br>à sala.',text:'Passeie pelo decorado em 360°. Depois, compare como a sala muda de posição na opção de dois quartos.',
   next:'Ver o coworking',credit:'Decorado de referência',extra:['quarto','Ver o quarto']},
  {label:'Trabalho',key:'coworking',position:'51% 56%',kicker:'14º andar · Áreas comuns',
   title:'Trabalho<br>no rooftop.',text:'O coworking e a sala de reuniões ficam no alto do edifício. Dois espaços para trabalhar sem ocupar a mesa de casa.',
   next:'Conhecer a piscina',credit:'Coworking',extra:['reuniao','Ver sala de reuniões']},
  {label:'Rooftop',key:'piscina',walk:1,position:'61% 62%',kicker:'14º andar · Lazer',
   title:'Fim de tarde<br>na piscina.',text:'O deck molhado acompanha a piscina. No mesmo pavimento ficam a sauna, a academia e o espaço gourmet.',
   next:'Comparar plantas',credit:'Piscina e deck',extra:['gourmet','Ver o gourmet']},
  {label:'Plantas',key:'sala-bancada'}
];
export const lastChapter=chapters.length-1;
const byKey=key=>portfolio.find(x=>x.key===key);
const num=i=>String(i+1).padStart(2,'0');
const viewPhoto=(key,text,iconName='expand')=>btn('album',text,iconName,'v-ghost',`data-i="${portfolio.indexOf(byKey(key))}"`);
const tag=a=>a.portable?'Prévia local':document.getElementById('previa-aviso')?'Prévia · Dados fictícios':'Domo Construtora';
const wordmark=a=>`<img class="v-word" alt="Diamond" src="${a.wordmark||'wordmark.png'}">`;
function header(a,s,plansMode){
  return `<div class="v-top">
    <div>${wordmark(a)}<span>${tag(a)}</span></div>
    <div>
    ${btn('tour','Tour 3D','tour','v-link v-tour-link')}
    ${!plansMode?btn('chapter','Plantas','map','v-link','data-i="'+lastChapter+'"'):btn('chapter','Visita','back','v-link','data-i="0"')}
    ${a.portable?'':btn('back','Maquete 3D','city','v-link')}
    ${document.fullscreenEnabled?tool('theater',document.fullscreenElement?'Sair da tela cheia':'Tela cheia','expand','v-fs'):''}
    ${a.portable?'':tool(s.guide.direct?'exit':'back','Fechar visita','close','v-close')}
    </div></div>`;
}
function rail(s){
  const v=s.guide;
  return `<nav class="v-rail" aria-label="Capítulos da visita">${chapters.map((item,i)=>btn('chapter',
     `<img alt="" src="${byKey(item.key).thumb}"><span><small>${num(i)}</small>${item.label}</span>`,null,'v-scene',
     `data-i="${i}" aria-current="${v.chapter===i?'step':'false'}" aria-label="${i+1}. ${item.label}"`)).join('')}</nav>`;
}
function chapter(root,a,s,signal,advance){
  const v=s.guide,i=v.chapter,c=chapters[i],photo=byKey(c.key);
  root.innerHTML=`<section class="v-guide v-story" aria-label="Visita guiada ao Diamond">
    <div class="v-photo" style="--aim:${c.position}"><img alt="${photo.name}" src="${photo.fallback}" draggable="false"></div>
    ${header(a,s,false)}
    <div class="v-center"><div class="v-caption" aria-live="polite" aria-atomic="true">
      <div class="v-kicker"><i></i>${c.kicker}</div>
      <h2>${c.title}</h2><p>${c.text}</p>
      <div class="v-cta">${c.walk!==undefined?btn('walk','Entrar no tour 3D','tour','v-action','data-i="'+c.walk+'"'):btn('chapter',c.next,'more','v-action','data-i="'+(i+1)+'"')}
      ${c.extra?viewPhoto(c.extra[0],c.extra[1],'photo'):viewPhoto(c.key,'Ver imagem inteira')}</div>
    </div></div>
    <div class="v-tools">
      <div class="v-controls">
        ${tool('chapter','Cena anterior','prev','v-prev').replace('data-act=',`data-i="${Math.max(0,i-1)}" ${i===0?'disabled':''} data-act=`)}
        ${btn('auto',v.playing?'Pausar':'Reproduzir',v.playing?'pause':'play','v-auto','aria-pressed="'+v.playing+'"')}
        ${tool('chapter','Próxima cena','next','v-next').replace('data-act=',`data-i="${i+1}" data-act=`)}
        <span>${num(i)} <i>/</i> ${num(lastChapter)}</span>
      </div>
      <div class="v-credit"><span>${c.credit} · </span>Perspectiva ilustrada</div>
      ${tool('album','Ampliar '+photo.name,'expand','v-zoom').replace('data-act=',`data-i="${portfolio.indexOf(photo)}" data-act=`)}
    </div>
    ${rail(s)}
  </section>`;
  const stage=root.querySelector('.v-story'),image=stage.querySelector('.v-photo img');
  const target=stage.querySelector('[aria-current=step]');
  const nav=stage.querySelector('.v-rail');
  nav.scrollLeft=target.offsetLeft-(nav.clientWidth-target.offsetWidth)/2;
  let ready=false,stopped=false,timer,started,remaining=9000;
  const pause=()=>{
    if(!timer)return;
    clearTimeout(timer);timer=null;remaining=Math.max(0,remaining-(performance.now()-started));
    stage.classList.remove('v-running');
  };
  const run=()=>{
    if(!v.playing||!ready||document.hidden||timer||signal.aborted)return;
    stage.classList.add('v-running');started=performance.now();
    timer=setTimeout(()=>{if(!signal.aborted)advance(i+1,true);},remaining);
  };
  const loaded=()=>{if(!ready){ready=true;run();}};
  image.addEventListener('load',loaded,{once:true,signal});
  if(image.complete&&image.naturalWidth)loaded();
  const hd=new Image();
  const failed=()=>{
    if(signal.aborted||stopped)return;
    if(image.naturalWidth||!image.complete||!hd.complete||hd.naturalWidth)return;
    stopped=true;
    const note=stage.querySelector('.v-credit');
    note.textContent='Imagem indisponível';
    image.hidden=true;loaded();
  };
  image.addEventListener('error',failed,{signal});
  if(!a.portable){
    hd.onload=()=>{if(!signal.aborted){image.src=photo.src;loaded();}};
    hd.onerror=failed;
    hd.src=photo.src;
  }
  if(image.complete&&!image.naturalWidth)failed();
  document.addEventListener('visibilitychange',()=>document.hidden?pause():run(),{signal});
  signal.addEventListener('abort',()=>{pause();hd.onload=hd.onerror=null;},{once:true});
  let start;
  stage.onpointerdown=e=>{start=e.isPrimary&&!e.target.closest('button,nav')?e:null;};
  stage.onpointercancel=()=>{start=null;};
  stage.onpointerup=e=>{
    if(!start||e.pointerId!==start.pointerId)return;
    const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>Math.max(55,Math.abs(dy)*1.35))advance(i+(dx>0?-1:1),false);
  };
}
export const typical=u=>!!u&&u.floor>=4&&u.floor<=13&&/^0[1-8]$/.test(u.final);
export const showable=u=>typical(u)&&u.match&&u.ready&&!u.pending&&u.status==='Disponível';
export function guideChoice(units,guide){
  const live=units.filter(showable).sort((u,v)=>u.floor-v.floor||u.final.localeCompare(v.final));
  const preferred=live.find(u=>u.id===guide.id);
  const final=preferred?.final||guide.final||'03';
  const options=live.filter(u=>u.final===final);
  return {live,final,options,unit:preferred||(!guide.id&&options[0])||null};
}
function choices(a,s,u,options,final){
  const v=s.guide,removed=v.id&&!u;
  const list=Array.from({length:8},(_,i)=>num(i));
  const filters=a.filters;
  const filtered=filters&&(filters.busca||filters.andar||filters.status);
  const desc=a.portable?'Do 4º ao 13º andar':filtered?'Com os filtros do Espelho':'Do 4º ao 13º andar';
  const selector=`<div class="v-id"><small>${desc}</small><h2>Compare as plantas</h2></div>
     <div class="v-types" role="group" aria-label="Final do apartamento">${list.map(n=>btn('final',n,null,'',
      `data-final="${n}" aria-pressed="${final===n}" aria-label="Final ${n}"`)).join('')}</div>`;
  if(a.portable)return selector;
  return selector+`<div class="v-select">${options.length?`<label><span>Unidade disponível</span><select id="v-floor">${!u?'<option value="" disabled selected>Escolher</option>':''}${options.map(o=>`<option value="${a.esc(o.id)}" ${u?.id===o.id?'selected':''}>${o.number} · ${o.floor}º andar</option>`).join('')}</select></label>`:''}
  ${u?`<div class="v-area"><span>Área privativa</span><b>${area(u)}</b></div>`:
    `<p role="status">${removed?'A disponibilidade mudou. Escolha outra unidade.':!a.store.disponibilidadeConfirmada()?'Sem confirmação de disponibilidade.':'Sem unidades disponíveis neste final'+(filtered?' com estes filtros.':'.')}</p>`}</div>`;
}
export function renderLayouts(root,a,s,units,u,signal){
  const guide=s.mode==='guide',v=s.guide;
  const choice=guide?guideChoice(units,v):{unit:u,final:u?.final,options:[]};
  const chosen=choice.unit,final=choice.final;
  if(guide&&chosen){v.id=chosen.id;v.final=final;}
  const sources=[1,2].map(k=>chosen?planFor(a,chosen,k):plans[final+'-'+k]);
  if(guide&&v.q===2&&!sources[1])v.q=1;
  const q=guide?v.q:s.rooms[u?.id]||1;
  const price=k=>chosen?amount(a,chosen,k):null;
  const showPrice=chosen?.base&&chosen.ready&&!chosen.pending&&price(1)>0&&price(2)>0;
  const title=guide?header(a,s,true):`<div class="d-bar">${btn('back','Voltar','back','d-link')}<h2>Plantas · ${u?u.number:''}</h2>${tool('back','Fechar','close')}</div>`;
  const diff=showPrice?price(2)-price(1):0;
  const detail=diff>0?'A opção de 2 quartos acrescenta '+a.fmt(diff,2)+' na mesma unidade.':'As duas opções preservam a área do apartamento.';
  const cards=sources.map((source,i)=>{
    const k=i+1,label=k===1?'1 quarto':'2 quartos';
    return `<div class="v-plan${q===k?' chosen':''}">
     <div class="v-ptop"><strong>${label}</strong>${showPrice&&source?`<b>${a.fmt(price(k),2)}</b>`:''}</div>
     ${source?btn('zoom-sheet',`<img alt="Planta do final ${final} com ${label}">${icon('expand')}`,null,'v-sheet',`data-qtd="${k}" aria-label="Ampliar planta de ${label}"`):'<div class="v-miss">Planta de 2 quartos em preparação</div>'}
     ${a.portable||!chosen||!source?'':btn(guide?'visit-rooms':'apply-rooms',guide?(q===k?'Selecionada':'Escolher '+label):'Usar '+label,q===k?'free':'more','v-choose',`data-qtd="${k}" aria-pressed="${q===k}"`)}
     </div>`;
  }).join('');
  root.innerHTML=`<section class="v-guide v-layouts">
   ${title}
   <div class="v-room">
   <div class="v-form">${guide?choices(a,s,chosen,choice.options,final):`<div class="v-id"><small>Final ${final} · ${area(u)}</small><h2>Um ou dois quartos?</h2></div>`}</div>
   <div class="v-pair">${cards}</div>
   <div class="v-base"><div><b>Final ${final} · Perspectiva ilustrada</b><p>${sources[1]?detail:'A imagem de 2 quartos ainda não está disponível.'} ${showPrice?'Tabela '+a.esc(chosen.table||'vigente')+'.':''}</p></div>
   ${guide?(a.portable?btn('chapter','Rever visita','rotate','v-action','data-i="0"'):chosen?btn('visit-unit','Ver '+chosen.number+' na torre','more','v-action','data-id="'+a.esc(chosen.id)+'"'):btn('back','Consultar o espelho','grid','v-action')):''}</div>
   </div>
  </section>`;
  for(const el of root.querySelectorAll('.v-sheet')){
    const k=+el.dataset.qtd,img=el.querySelector('img');
    const fail=()=>{if(!signal.aborted){el.innerHTML='Imagem indisponível';el.disabled=true;}};
    img.onerror=fail;
    srcFor(a,sources[k-1]).then(src=>{if(!signal.aborted)img.src=src;}).catch(fail);
  }
}
export function renderVisit(root,a,s,units,signal,advance){
  if(s.guide.chapter===lastChapter)renderLayouts(root,a,s,units,null,signal);
  else chapter(root,a,s,signal,advance);
}
