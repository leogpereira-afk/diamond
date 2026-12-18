// Chaves da maquete ≠ identificadores do estoque. A frente corresponde à base da prancha 03.
export const positions = ['LOJA', ...Array.from({length:82},(_,i)=>String((4+Math.floor(i/8))*100+1+i%8))];
const unique = (rows, key) => {
  const count = new Map();
  for (const u of rows) count.set(u[key], (count.get(u[key])||0)+1);
  return value => !!value && count.get(value)===1;
};
export function reconcile(rows) {
  const idOK=unique(rows,'id'), numOK=unique(rows,'number');
  const units=[], issues=[];
  for(const u of rows) {
    const error = !idOK(u.id) ? 'ID ausente ou repetido' : !numOK(u.number) ? 'Número repetido'
      : !positions.includes(u.number) ? 'Sem posição na arquitetura'
      : u.floor !== (u.number==='LOJA' ? 0 : Math.floor(+u.number/100)) ? 'Andar divergente' : '';
    if(error) issues.push({number:u.number,error});
    else units.push(u);
  }
  const known=new Set(units.map(u=>u.number));
  for(const number of positions) if(!known.has(number)) issues.push({number,error:'Sem vínculo inequívoco'});
  return {units,issues};
}
export const match = (u,f) => (!f.busca || u.number.includes(f.busca.trim().toUpperCase()))
  && (f.andar==='' || String(u.floor)===f.andar)
  && (!f.status || f.status===u.status)
  && (f.verVendidas || f.status==='Vendido' || u.status!=='Vendido');
export const stamp = u => u && JSON.stringify([u.number,u.floor,u.area,u.status,u.pending,u.base,u.table,u.version,u.ready]);
export function stock(api) {
  const {store,client,showPrices,base}=api, cfg=store.getCfg()||{};
  const pending=new Set(store.getReservas().map(r=>String(r.unidadeId)));
  const online=store.disponibilidadeConfirmada() && store.status().estado!=='erro';
  const rows=store.getUnidades().map(u=>{
    const id=String(u.id??''),number=String(u.unidade??'').trim().toUpperCase(),floor=Number(u.andar);
    const ready=online && (u.precoVersao||'')===(cfg.tabelaId||'');
    const allowed=ready && !u.precoRestrito && (client ? showPrices()&&u.status==='Disponível' : u.status!=='Reservado'||store.podeVerPainel());
    const price=allowed && u.precoBase>0 ? base(u,cfg) : null;
    return {id,number,floor,area:u.area,final:floor ? number.slice(-2) : '',ready,
      status:['Disponível','Vendido','Reservado'].includes(u.status)?u.status:'Em atualização',
      pending:u.status==='Disponível' && pending.has(id),base:price>0?price:null,
      version:cfg.tabelaId||'',table:[cfg.versao && (/^\d/.test(cfg.versao)?'v':'')+cfg.versao,
        /^\d{2}\/\d{2}\/\d{4}$/.test(cfg.dataTabela)?cfg.dataTabela:api.date(cfg.dataTabela)].filter(x=>x&&x!=='—').join(' · '),
      parking:Number.isInteger(u.qtdVagas) && u.qtdVagas>=0 ? String(u.qtdVagas) : 'A confirmar'};
  });
  return {...reconcile(rows),online};
}
export const amount = (api,u,q) => u.base ? api.proposal.valorComQuartos(u.base,{unidade:u.number},q):null;
export const eligible=(api,u)=>!!(u && !api.client && u.ready && !u.pending && u.status==='Disponível' && u.base);
export function schedule(api,u,q) {
  if(!eligible(api,u)) return null;
  const cfg=api.store.getCfg()||{}, p=api.defaults({unidade:u.number},cfg);
  const opts=api.plan.opcoesParcelasProposta(cfg), n=opts[Math.min(1,opts.length-1)];
  const rules=api.plan.condicoesProposta(n,cfg);
  const params=api.full ? {entradaPct:p.entradaPct/100,finalPct:p.finalPct/100,nParcelas:p.nParcelas,
    chavesMes:p.chavesMes,balQtde:p.balQtde,balValor:p.balValor,arredondamento:p.arredondamento} :
    {entradaPct:Math.round((cfg.planoEntradaPct??.2)*100)/100,finalPct:rules.finalPadraoPct/100,nParcelas:n,
      chavesMes:rules.mesFinal,balQtde:cfg.balQtde??0,balValor:cfg.balValor??0,arredondamento:'decimal-v1'};
  const pl=api.plan.calc({...params,neg:amount(api,u,q),forma:p.forma,balPrimeiro:p.balPrimeiro,
    balIntervalo:p.balIntervalo,correcaoMensal:p.correcaoMensal,correcaoDesde:p.correcaoDesde,
    dataProposta:new Date(p.dataProposta+'T12:00:00'),diaVenc:p.diaVenc});
  return pl.fecha&&!pl.parcelaNegativa&&(!pl.nParc||pl.vParc>=.005)?pl:null;
}

// Instante civil em Montes Claros. Aproximação de Meeus para sol aparente, sem refração.
const rad=Math.PI/180, sin=a=>Math.sin(rad*a), cos=a=>Math.cos(rad*a);
const lat=-(16+42/60+50.402526/3600), lon=-(43+50/60+37.678527/3600);
const civil=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const today=()=>civil.format(new Date()).slice(0,10);
function dateOffset(date) {
  const midday=Date.parse(date+'T12:00Z');
  return Date.parse(civil.format(new Date(midday)).replace(' ','T')+'Z')-midday;
}
export function solar(date,minute){
  const utc=Date.parse(date+'T00:00Z')+minute*60000-dateOffset(date);
  const days=utc/86400000-10957.5;
  const g=357.529+0.98560028*days,L=280.459+0.98564736*days;
  const lambda=L+1.915*sin(g)+.020*sin(2*g),eps=23.439-.00000036*days;
  const ra=Math.atan2(cos(eps)*sin(lambda),cos(lambda))/rad;
  const dec=Math.asin(sin(eps)*sin(lambda))/rad;
  const h=280.46061837+360.98564736629*days+lon-ra;
  const altitude=Math.asin(sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(h))/rad;
  const azimuth=(540+Math.atan2(sin(h),cos(h)*sin(lat)-Math.tan(dec*rad)*cos(lat))/rad)%360;
  return {altitude,azimuth};
}
export function daylight(date) {
  function boundary(morning) {
    let lo=morning?0:720, hi=lo+720;
    while(hi-lo>1){
      const m=Math.floor((lo+hi)/2);
      if((solar(date,m).altitude>-.833)===morning) hi=m; else lo=m;
    }
    return morning?hi:lo;
  }
  return [boundary(true),boundary(false)];
}
export const time=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
