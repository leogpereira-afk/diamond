import {amount,eligible,schedule,time,daylight,solar} from './domain.js';
import {apartmentView,planFor} from './media.js?v=100';
import {portfolio} from './portfolio.js';
import {btn,tool,icon,back,status,kind,area,badge,floor,name,rooms,resultLabel} from './ui.js?v=100';

const cash=(a,v)=>v?a.fmt(v, v%1 ? 2 : 0):'Sob consulta';
const label=(a,u,q)=>cash(a,amount(a,u,q));
const info=(key,value)=>`<div><span>${key}</span><b>${value}</b></div>`;
const table=(api,u)=>u.base?`<small>Tabela ${api.esc(u.table||'vigente')}</small>`:'';
const options=(items,val)=>items.map(([v,l])=>`<option value="${v}" ${String(val)===String(v)?'selected':''}>${l}</option>`).join('');
function pick(api,u,cls,html){
  const attributes=`data-id="${api.esc(u.id)}" aria-label="${name(u)}, ${status(u)}"`;
  if(u.status==='Vendido')return `<button type="button" class="${cls}" ${attributes} disabled>${html}</button>`;
  return btn('pick',html,null,cls,attributes);
}
export function inventory(api,s,units,issues){
  const f=api.filters, rows=units.filter(u=>u.match);
  const floors=[...new Set(units.map(u=>u.floor))].sort((a,b)=>b-a);
  const grouped=floors.map(n=>{
    const items=units.filter(u=>u.floor===n).sort((a,b)=>a.number.localeCompare(b.number));
    if(!items.some(u=>u.match))return '';
    return s.list?items.filter(u=>u.match).map(u=>pick(api,u,'d-item',`<span><b>${name(u)}</b>${badge(u)}</span><span>${area(u)}<b>${u.base?cash(api,u.base):'—'}</b></span>`)).join(''):
      `<div class="d-floor"><b>${n?n+'º':'T'}</b>${items.map(u=>u.match?pick(api,u,'d-cell '+kind(u),u.number):'<span class="d-gap" aria-hidden="true">·</span>').join('')}</div>`;
  }).join('');
  return `<div class="d-title"><div><small>ESPELHO DE UNIDADES</small><h2>Escolha uma unidade</h2></div>
  ${tool('layout',s.list?'Ver por andar':'Ver lista',s.list?'grid':'list')}</div>
  <div class="d-filters">
    <label>${icon('search')}<input type="search" id="d-find" aria-label="Buscar unidade" placeholder="Nº" value="${api.esc(f.busca)}"></label>
    <select aria-label="Andar" id="d-floor">${options([['','Andar'],...floors.map(x=>[x,x?x+'º andar':'Térreo'])],f.andar)}</select>
    <select aria-label="Situação" id="d-status">${options([['','Situação'],['Disponível','Disponíveis'],['Reservado','Reservadas'],['Vendido','Vendidas']],f.status)}</select>
  </div>
  <div class="d-line"><strong>${resultLabel(rows.length)}</strong>
  ${!f.status?btn('sold',f.verVendidas?'Ocultar vendidas':'Ver vendidas','eye','d-link'):btn('clear','Limpar filtros','close','d-link')}</div>
  <div class="d-pick-mode" role="group" aria-label="Ao escolher uma unidade"><span>Abrir</span>
    ${btn('pick-mode','Ficha','list','','data-mode="unit" aria-pressed="'+!s.browsePlans+'"')}
    ${btn('pick-mode','Planta','map','','data-mode="plan" aria-pressed="'+!!s.browsePlans+'"')}</div>
  ${issues.length?'<p class="d-note">Há posições em revisão. Consulte a lista original para conferir o cadastro.</p>':''}
  ${grouped||'<p class="d-note">Nenhuma unidade corresponde à busca.</p>'+btn('clear','Limpar filtros','rotate','primary')}
  <p class="d-mute">${s.list?'Valores para a configuração inicial.':'Os números seguem os finais de cada andar.'}${rows.some(u=>u.status==='Vendido')?' Unidades vendidas estão bloqueadas.':''}</p>`;
}
export function floorSection(api,s,floorUnits,floors){
  const rows=floorUnits.filter(u=>u.match).sort((a,b)=>a.number.localeCompare(b.number));
  const count=(rows.length<floorUnits.length?rows.length+' de ':'')+resultLabel(floorUnits.length);
  const sold=floorUnits.filter(u=>kind(u)==='sold');
  const unknown=floorUnits.filter(u=>kind(u)==='unknown').length;
  const hidden=sold.filter(u=>!u.match).map(u=>u.number).sort();
  const salesLabel=unknown||!floorUnits.length?(sold.length===1?'venda informada':'vendas informadas'):
    sold.length===1?'vendida no andar':'vendidas no andar';
  return `<section class="d-section-panel" data-floor="${s.sectionFloor??''}" aria-label="Unidades do pavimento">
    <div class="d-section-top">${btn('section-exit','Voltar à fachada','back','d-link')}<span>${icon('layers')} Corte do edifício</span></div>
    <div class="d-section-select"><label for="d-section-floor">Pavimento</label>
      <select id="d-section-floor" ${floors.length?'':'disabled'}>${options(floors.map(n=>[n,n+'º andar']),s.sectionFloor)}</select>
    </div>
    <div class="d-section-count"><b>Unidades do andar</b><span>${count}</span></div>
    <div class="d-floor-sales${sold.length?' has-sales':''}">
      <strong>${sold.length} ${salesLabel}</strong>
      ${unknown?`<span>${resultLabel(unknown)} em atualização</span>`:''}
      ${hidden.length?`<span class="d-hidden-sales">${hidden.length===1?'Vendida oculta':'Vendidas ocultas'} pelos filtros · ${hidden.map(n=>api.esc(n)).join(', ')}</span>`:''}
    </div>
    <div class="d-section-rows">${rows.map(u=>`<article class="d-section-row" data-status="${kind(u)}">
      ${pick(api,u,'d-section-unit',`<span><strong>${api.esc(u.number)}</strong><small>${area(u)}</small></span>${badge(u)}`)}
      ${u.status==='Vendido'?'':btn('section-plan','Planta','map','d-section-plan',`data-id="${api.esc(u.id)}" aria-label="Ver planta da unidade ${api.esc(u.number)}"`)}
    </article>`).join('')}</div>
    ${rows.length?'':`<p class="d-note">Nenhuma unidade corresponde aos filtros neste andar.</p>${btn('clear','Limpar filtros','rotate','d-link')}`}
  </section>`;
}
export function unitSwitcher(a,neighbors,sectionFloor=null){
  const swap=btn('choose-unit',sectionFloor?'Voltar ao '+sectionFloor+'º andar':'Trocar unidade',sectionFloor?'layers':'grid','d-swap');
  const arrow=(neighbor,next)=>{
    const unit=neighbor?.status==='Vendido'?null:neighbor;
    const label=next?'Próxima':'Anterior', iconName=next?'next':'prev';
    const attributes=unit?`data-id="${a.esc(unit.id)}" aria-label="${next?'Próxima unidade':'Unidade anterior'}, ${unit.number}"`:`disabled aria-label="${label}"`;
    return btn('adjacent',`<span><small>${label}</small><b>${unit?.number||'—'}</b></span>`,iconName,'d-neighbor'+(next?' d-next':''),attributes);
  };
  return `<nav class="d-unit-switch" aria-label="Navegar entre apartamentos">${neighbors?arrow(neighbors[0],false):''}${swap}${neighbors?arrow(neighbors[1],true):''}</nav>`;
}
function payment(a,u,q){
  const p=schedule(a,u,q);
  if(!p)return '';
  const when=k=>p.cronograma.filter(x=>x[k]>0).map(x=>a.date(x.data));
  const range=k=>{const dates=when(k);return dates.length>1 ? dates[0]+' a '+dates.at(-1):dates[0]||'';};
  return `<details class="d-pay"><summary>Condições de pagamento ${icon('down')}</summary>
    ${info('Sinal · '+range('entrada'),cash(a,p.ent))}
    ${info('Mensais · '+range('parcela'),a.plan.resumoMensais(p,a.fmt))}
    ${p.balQtde?info('Intermediárias · '+range('balao'),p.balQtde+' × '+cash(a,p.balValor)):''}
    ${p.fin?info('Saldo final · '+range('chaves'),cash(a,p.fin)):''}
    ${info('Total nominal',cash(a,p.totalNominal))}
    ${p.ganhoCorrecao?info('Com correção estimada',cash(a,p.totalCorrigido)):''}
    <small>Condições iniciais. Ajustes e confirmação no simulador.</small>
  </details>`;
}
const entryPerspective=portfolio.find(item=>item.key==='entrada');
function entranceLink(cover=false){
  const sizes=cover?`srcset="${entryPerspective.thumb} 192w, ${entryPerspective.fallback} 1560w" sizes="(max-width: 860px) 82px, 430px"`:'';
  return btn('ground-photo',`<img src="${entryPerspective.thumb}" ${sizes} decoding="async" alt=""><span>Ver entrada e vitrine</span>${icon('expand')}`,null,'d-entrance-photo');
}
export function groundPanel(previous){
  return `<section class="d-ground-panel">
    ${back(previous==='unit'?'Voltar à unidade':'Voltar ao espelho')}
    <h2>Térreo</h2>
    ${entranceLink(true)}
  </section>`;
}
export function details(a,s,u,units,changed,fromGround=false){
  const q=s.rooms[u.id]||1, active=s.compare.includes(u.id);
  const perspective=apartmentView(u,q);
  const others=units.filter(x=>x.id!==u.id&&x.status==='Disponível'&&!x.pending&&x.ready);
  const related=(title,arr)=>!arr.length?'':`<div class="d-related"><strong>${title}</strong><div>${arr.slice(0,5).map(x=>pick(a,x,'',x.number)).join('')}</div></div>`;
  return `<div class="d-line${s.sectionFloor?' d-section-detail':''}">${back(s.sectionFloor?s.sectionFloor+'º andar':fromGround?'Voltar ao térreo':'Unidades')}${badge(u)}</div>
    <div class="d-title"><h2>${name(u)}</h2>${s.sectionFloor?'':tool('locate','Localizar na fachada','pin')}</div>
    ${u.floor?'':entranceLink()}
    <div class="d-attrs">${info('Pavimento',floor(u))}${info('Área',area(u))}${u.floor?info('Final',u.final):''}${info('Vagas',u.parking)}</div>
    <div class="v-choices">${rooms(u,q)}${u.floor>=4&&u.floor<=13?btn('layouts','<span>Comparar</span>','compare','v-compare','aria-label="Comparar plantas"'):''}</div>
    <div class="d-price"><b>${label(a,u,q)}</b>${table(a,u)}</div>
    ${!u.ready?'<p class="d-note">Atualização pendente. Consulte novamente ao conectar.</p>':changed?'<p role="alert" class="d-note">A condição mudou. Confira o valor e a situação atualizados.</p>':''}
    ${u.floor===14?'<p class="d-note">Configuração própria do 14º andar. Planta em validação.</p>':''}
    ${u.floor?`<div class="d-actions">${btn('plan','Planta','map')}${btn('view','Vista','eye')}${btn('tour','Tour 360°','tour')}</div>`:planFor(a,u,q)?btn('plan','Ver planta da loja','map'):''}
    ${perspective?btn('interior',`<img src="${perspective.src}" alt=""><span>Ver apartamento em 3D<small>Perspectiva ilustrada · Final ${u.final}</small></span>${icon('expand')}`,null,'d-room-view'):''}
    ${!changed?payment(a,u,q):''}
    ${btn('add',active?'Remover da comparação':'Adicionar à comparação','compare','d-link')}
    ${u.floor?related('Mesmo final em outro andar',others.filter(x=>x.final===u.final).sort((x,y)=>Math.abs(x.floor-u.floor)-Math.abs(y.floor-u.floor)))+related('Mesmo andar, outra planta',others.filter(x=>x.floor===u.floor)):''}`;
}
export function footer(a,s,u,changed,busy) {
  const compare=btn('compare','Comparar ('+s.compare.length+'/3)','compare','d-compare');
  if(s.mode==='sun')return btn('back','Voltar à fachada','back','primary');
  if(s.mode==='section')return '';
  if(!u)return s.compare.length?compare:`<span class="d-suggest">${icon('compare')}Selecione até 3 unidades para comparar.</span>`;
  const action=eligible(a,u)?btn(changed?'confirm':'simulate',changed?'Confirmar nova condição':busy?'Conferindo…':'Simular proposta',changed?'free':'more','primary',busy?'disabled':''):'';
  return (s.compare.length?compare:'')+action+(!action&&!s.compare.length?`<small>${a.client?'Consulta de unidades':u.pending?'Aguardando confirmação da reserva.':!u.ready?'Aguarde a atualização da tabela.':'Simulação indisponível para esta unidade.'}</small>`:'');
}
export function comparison(a,s,units,changed){
  const rows=s.compare.map(id=>units.find(u=>u.id===id)).filter(Boolean);
  const first=rows[0], q=u=>s.comparedRooms?.[u.id]||s.rooms[u.id]||1, price=u=>amount(a,u,q(u));
  const same=new Set(rows.map(u=>u.version+'|'+u.table)).size===1;
  return `<div class="d-bar">${back()}<h2>Comparar unidades</h2>${tool('back','Fechar','close')}</div>
    <div class="d-compare-grid">
    ${rows.map(u=>{
      const p=schedule(a,u,q(u));
      const diff=price(first)&&price(u)&&u!==first&&same?price(u)-price(first):null;
      const deltaArea=Number(u.area)-Number(first.area);
      const areaDiff=u!==first&&u.area&&first.area?' ('+(deltaArea>0?'+':'')+deltaArea.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' m²)':'';
      return `<article><div class="d-title"><h2>${name(u)}</h2>${tool('remove','Remover '+u.number,'close','').replace('data-act=',`data-id="${a.esc(u.id)}" data-act=`)}</div>${badge(u)}
      ${changed.has(u.id)?'<p class="d-note">Condição alterada durante a visita.</p>':''}
      ${info('Área',area(u)+areaDiff)}${info('Pavimento',floor(u))}${info('Vagas',u.parking)}
      ${info('Configuração',u.floor?(q(u)===1?'1 quarto':'2 quartos'):'Loja')}
      ${info('Orientação','Em validação')}
      ${same?info('Valor',label(a,u,q(u)))+table(a,u):'<p>Tabelas em atualização</p>'}
      ${diff!=null?info('Em relação à '+first.number,(diff<0?'− ':diff>0?'+ ':'')+a.fmt(Math.abs(diff),2)):info('Comparação',u===first?'Referência':'A confirmar')}
      ${p&&same?info('Sinal',cash(a,p.ent))+info('Mensais',a.plan.resumoMensais(p,a.fmt))+info('Intermediárias',a.fmt(p.somaBaloes,2))+info('Saldo final',a.fmt(p.fin,2)):''}
      ${u.status==='Vendido'?'':pick(a,u,'primary','Ver na torre')}</article>`;
    }).join('')}
    ${rows.length<3?btn('another','Escolher outra unidade','plus'):''}</div>`;
}
export function solarPanel(s) {
  const sun=solar(s.date,s.minute), [start,end]=daylight(s.date);
  return `<div class="d-line">${back('Fachada')}</div><h2>Sol e entorno</h2>
    <p class="d-note">Estudo ilustrativo de luz. Norte e vizinhos aproximados. A sombra na fachada não indica sol dentro do apartamento.</p>
    <label class="d-day">Data em Montes Claros<input id="d-day" type="date" value="${s.date}" min="2020-01-01" max="2050-12-31"></label>
    <div class="d-line"><strong id="d-time">${time(s.minute)}</strong>${tool('play',s.play?'Pausar':'Reproduzir o dia',s.play?'pause':'play','primary')}</div>
    <input type="range" id="d-range" aria-label="Horário do sol" value="${s.minute}" min="${start}" max="${end}">
    <div class="d-line"><small>${time(start)} · Nascer</small><small>Pôr do sol · ${time(end)}</small></div>
    <div class="d-actions">${btn('morning','Manhã')}${btn('noon','Meio-dia')}${btn('afternoon','Tarde')}</div>
    <p id="d-angles">${angles(sun)}</p>
    <p class="d-mute">O norte provisório aponta para o fundo da planta. A seta indica a posição da câmera. As sombras dos vizinhos ilustrativos permanecem ao ocultar o entorno.</p>`;
}
export const angles=sun=>'Azimute '+Math.round(sun.azimuth)+'° · Altura solar '+Math.round(sun.altitude)+'°';
