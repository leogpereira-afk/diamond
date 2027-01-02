const shapes={
 video:'M3 6h12v12H3zM15 10l6-4v12l-6-4',
 panel:'M3 4h18v16H3zM15 4v16M8 9l3 3-3 3',
 back:'M19 12H4m7-7-7 7 7 7',close:'m6 6 12 12M6 18 18 6',down:'m5 9 7 7 7-7',up:'m5 15 7-7 7 7',
 prev:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',more:'M4 12h16m-7-7 7 7-7 7',
 night:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10ZM18 3v5m-2.5-2.5h5',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 leisure:'M3 15q2-2 4.5 0t4.5 0 4.5 0 4.5 0M3 20q2-2 4.5 0t4.5 0 4.5 0 4.5 0M7 13V5a2 2 0 1 1 4 0m3 8V5a2 2 0 1 1 4 0M7 8h7M7 11h7',
 city:'M2 21h20M4 20V9l6-2v13m0-14 9-3v17M14 8h1m-1 4h1m-1 4h1M7 12v1m0 3v1',
 storefront:'M3 10 5 4h14l2 6M3 10q2 4 4.5 0 2.2 4 4.5 0 2.2 4 4.5 0 2.5 4 4.5 0M4 13v7h16v-7m-10 7v-5h4v5',
 free:'M21 11a9 9 0 1 1-5-7M8 11l4 4 9-10',
 tour:'M8 11a4 4 0 1 1 8 0 4 4 0 1 1-8 0M5 10c-6 2-3 8 7 8 10 0 13-6 7-8m-9 5 3 3-3 3',
 rotate:'M4 11a8 8 0 1 1 2 6M4 5v6h6',
 center:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5m12-3a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 map:'M3 3h18v18H3V3Zm0 8h9V3m-4 8v5m4-1h9m-7 0v6',
 eye:'M2 12Q12-4 22 12 12 28 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 compare:'M3 4h7v16H3Zm11 0h7v16h-7Z',list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
 grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
 layers:'m2 8 10-5 10 5-10 5L2 8Zm1 5 9 4.5 9-4.5M3 17l9 4.5 9-4.5',
 search:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-1 5 6 6',
 play:'M7 4v16l13-8Z',pause:'M8 5v14M16 5v14',
 ext:'M15 3h6v6M21 3 10 14M9 5H4v15h15v-6',
 photo:'M3 4h18v16H3ZM3 17l5-5 4 4 4-5 5 6M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 expand:'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4',
};
export const icon=n=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${shapes[n]}"/></svg>`;
export const btn=(action,label,symbol,cls='',attributes='')=>`<button type="button" class="${cls}" data-act="${action}" ${attributes}>${symbol?icon(symbol):''}${label}</button>`;
export const tool=(action,label,symbol,cls='')=>btn(action,'',symbol,cls,`title="${label}" aria-label="${label}"`);
export const kind=u=>u.pending?'pending':({'Disponível':'free','Reservado':'held','Vendido':'sold'})[u.status]||'unknown';
export const status=u=>u.pending?'Reserva solicitada':u.status;
export const area=u=>Number(u.area)>0?Number(u.area).toLocaleString('pt-BR',{minimumFractionDigits:2})+' m²':'A confirmar';
export const badge=u=>`<span class="d-badge ${kind(u)}">${status(u)}</span>`;
export const floor=u=>u.floor?u.floor+'º andar':'Térreo';
export const name=u=>u.floor?'Unidade '+u.number:'Loja';
export const rooms=(u,q)=>u?.floor?`<div class="d-rooms">${[1,2].map(n=>btn('room',n===1?'1 quarto':'2 quartos',null,'',`data-q="${n}" aria-pressed="${n===q}"`)).join('')}</div>`:'';
export const back=(label='Voltar')=>btn('back',label,'back','d-link');
export const resultLabel=n=>n===1?'1 unidade':n+' unidades';
export function shell(){
  return `<div class="d-head">
    <div class="d-brand"><img src="wordmark.png" alt="Diamond">${btn('guide','Apresentar','play','v-open')}</div>
    <nav aria-label="Explorar o edifício">${btn('section','<span>Abrir prédio</span>','layers','d-section-entry','aria-expanded="false" aria-controls="d-commercial-panel"')}${[['night','Noite','night'],['sun','Sol','sun'],['leisure','Lazer','leisure'],['city','Entorno','city'],['free','Livres','free'],['tour','Tour','tour']].map(([id,label,s])=>btn(id,label,s)).join('')}</nav>
    ${btn('record','<span>Gravar</span>','video','d-record','disabled aria-label="Gravar vídeo da maquete" title="Gravar vídeo da maquete sem áudio"')}
    ${btn('exit','<span>Voltar à lista</span>','back','d-exit','aria-label="Voltar à lista"')}
  </div>
  <div class="d-layout">
    <section class="d-stage" aria-label="Perspectiva do edifício">
      <div class="d-canvas" tabindex="0" role="group" aria-label="Girar com as setas e ampliar com mais. A seleção também está disponível em Unidades."></div>
      <div class="d-wait"></div>
      <div class="d-tag">Perspectiva ilustrada</div>
      <div class="d-stage-links">
        ${btn('ground','Ver térreo','storefront','d-ground-entry','aria-controls="d-commercial-panel"')}
        ${btn('nearby','Proximidades','pin','d-nearby-entry','aria-controls="d-explore"')}
      </div>
      <button type="button" class="d-showcase" data-act="album" aria-label="Galeria HD do Diamond">
        <img src="./diamond3d/media/hd/thumb/aerea.webp" alt=""><span>Galeria HD</span>${icon('expand')}
      </button>
      <div class="d-compass" hidden><span>N</span><i></i></div>
      <div class="d-camera">${tool('plus','Aproximar','plus')}${tool('minus','Afastar','minus')}${tool('reset','Recentrar','center')}${tool('spin','Girar','rotate')}</div>
      <div class="d-hint"></div>
      <div class="d-hover-label" hidden></div>
      <div class="d-legend"></div>
      ${btn('panel','','panel','d-panel-toggle','aria-controls="d-sidebar" aria-expanded="true" aria-label="Recolher painel lateral" title="Recolher painel lateral"')}
    </section>
    <aside id="d-sidebar" aria-label="Informações da maquete">
      <div class="d-handle"></div><div class="d-content" id="d-commercial-panel"></div><div class="d-footer"></div>
    </aside>
  </div>
  <section id="d-explore" class="d-overlay" hidden></section>
  <div class="d-toast" role="status"></div>`;
}
