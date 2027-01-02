import {btn,icon} from './ui.js?v=104'

// A cor identifica o grupo e o desenho identifica o tipo de destino.
const groups={
  all:['Todos','grid'],lazer:['Lazer','parque'],comida:['Alimentação','restaurante'],
  compras:['Compras','shopping'],saude:['Saúde','clinica'],ensino:['Educação','universidade'],
  esporte:['Esportes','academia'],servicos:['Serviços','loja'],cidade:['Cidade','city']
}
const paths={
  parque:'M12 22v-6M12 2 5 11h3l-5 6h18l-5-6h3z',
  praca:'M4 15h16v3H4zM6 18v3m12-3v3M6 15v-5h12v5M12 10V3M8 6l4-3 4 3',
  pet:'M6 16q6-10 12 0c4 8-3 4-6 4s-10 4-6-4ZM5 10a1.6 2.3 0 1 1-3 0 1.6 2.3 0 1 1 3 0m17 0a1.6 2.3 0 1 1-3 0 1.6 2.3 0 1 1 3 0M11 6a1.7 2.6 0 1 1-3.4 0 1.7 2.6 0 1 1 3.4 0m5.4 0a1.7 2.6 0 1 1-3.4 0 1.7 2.6 0 1 1 3.4 0',
  lago:'M2 14q2-2 5 0t5 0 5 0 5 0M2 19q2-2 5 0t5 0 5 0 5 0M8 10a4 4 0 0 1 8 0M12 2v1m6 2 1-1M6 5 5 4',
  infantil:'M3 21 7 3h10l4 18M5 3h14M10 3v12m4-12v12M8 15h8v2H8z',
  cinema:'M3 9h18v12H3zm0 0L2 5l18-3 1 4zm4-5 3 4m3-5 3 4m-6 5 5 3-5 3z',
  teatro:'M3 3h18v17l-5-2v-5q-4-5-3-10M3 20l5-2v-5q4-5 3-10M3 13h5m8 0h5M9 21h6',
  restaurante:'M4 3v6a3 3 0 0 0 6 0V3M7 3v18M20 3q-6 2-5 11h5m0-11v18',
  cafe:'M3 7h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zm14 1h2a3 3 0 0 1 0 6h-2M2 21h17M7 2v2m5-2v2',
  bar:'M3 4h18l-9 10ZM8 21h8m-4 0v-7M7 8h10',
  pizza:'M12 21 3 6q9-7 18 0zM5 9q7-6 14 0M10 10h.5m3 3h.5',
  padaria:'M4 12a4 4 0 0 1 2-8h12a4 4 0 0 1 2 8v8H4zM10 4 8 8m7-4-2 4',
  sorvete:'m6 12 6 10 6-10M5 12a2 2 0 0 1 0-4 7 7 0 0 1 14 0 2 2 0 0 1 0 4z',
  mercado:'M2 3h3l3 13h11l3-9H6M11 20a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0M20 20a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0',
  shopping:'M5 7h14l2 14H3zM9 10V6a3 3 0 0 1 6 0v4',
  loja:'M3 10 5 4h14l2 6q-2 4-4.5 0-2 4-4.5 0-2 4-4.5 0-2 4-4.5 0M4 13v7h16v-7m-10 7v-5h4v5',
  farmacia:'M4 13 13 4a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7-7ZM9 8l7 7',
  clinica:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  hospital:'M5 21V3h14v18M3 21h18M9 9h6m-3-3v6m-2 9v-5h4v5',
  escola:'M12 7Q6 4 2 6v13q4-2 10 1 6-3 10-1V6q-4-2-10 1v13',
  universidade:'M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7',
  onibus:'M4 6q0-3 8-3t8 3v12H4zM4 12h16M7 18v3m10-3v3M8 15h.5m7 0h.5',
  igreja:'M12 2v6M9 4h6M3 21h18M5 21v-8l7-5 7 5v8m-9 0v-4a2 2 0 0 1 4 0v4',
  banco:'M2 9 12 3l10 6H2zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  carro:'M3 18v-6l3-7h12l3 7v6H3zm1-7h16M6 15h2m8 0h2M5 18v2m14-2v2',
  posto:'M4 21V3h10v18M2 21h14M4 10h10m0 3h2q2 0 2 2v2a1.5 1.5 0 0 0 3 0V8l-4-4M18 6v4h3',
  hotel:'M3 4v16M3 16h18v4m0-4v-5q0-2-3-2h-6v7M9 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  academia:'M2 10v4m20-4v4M5 6h3v12H5zM16 6h3v12h-3zM8 12h8',
  bola:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM12 7l5 4-2 5H9l-2-5zM12 7V2M7 11 3 9m14 2 4-2M9 16l-3 4m9-4 3 4',
  quadra:'M2 5h20v14H2zM12 5v14m3-7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M2 9h3v6H2m20-6h-3v6h3',
  tenis:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 11q8 1 9-9m11 11q-8-1-9 9'
}
const aliases={
  pet:'cães cachorro parcao',infantil:'criança parquinho',clinica:'posto de saúde ubs psf',
  mercado:'supermercado compras',farmacia:'drogaria',universidade:'faculdade ensino superior',
  escola:'colegio ensino',onibus:'transporte rodoviaria ônibus',academia:'fitness musculação',
  bola:'futebol',posto:'gasolina abastecer',banco:'agência',cafe:'cafeteria',padaria:'pão',
  natacao:'piscina',parque:'caminhada',pizza:'pizzaria restaurante'
}
export const placeIcon=kind=>paths[kind]?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[kind]+'"/></svg>':icon(kind==='natacao'?'leisure':kind)
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const rad=Math.PI/180
export function distance([lat,lon],dest){
  const a=Math.sin((lat-dest.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(dest.lat*rad)*Math.sin((lon-dest.lon)*rad/2)**2
  return 12742000*Math.asin(Math.min(1,Math.sqrt(a)))
}
export function measure(m){
  if(m<50)return 'Até 50 m'
  return m<975?Math.round(m/50)*50+' m':(m/1000).toLocaleString('pt-BR',{maximumFractionDigits:1,minimumFractionDigits:1})+' km'
}
export function directions(origin,place){
  const query=new URLSearchParams({api:1,origin:origin.join(','),destination:[place.lat,place.lon].join(',')})
  return 'https://www.google.com/maps/dir/?'+query
}
export function catalogue({places,origin}){
  return places.map(p=>({...p,id:p.id||p.osm,m:distance(origin,p),x:(p.lon-origin[1])*106477,y:(origin[0]-p.lat)*111195,
    words:norm([p.name,p.detail,groups[p.group][0],p.label,p.kind,aliases[p.kind]].join(' '))})).sort((a,b)=>a.m-b.m)
}
export function filterPlaces(rows,category,term){
  const query=norm(term)
  const group=rows.filter(p=>category==='all'||p.group===category)
  if(!query)return group
  const words=query.split(' ')
  const matches=text=>words.every(w=>(' '+text).includes(' '+w))
  const results=group.filter(p=>matches(p.words))
  // Nome ou tipo antes de endereço. Dentro de cada conjunto, vale a distância.
  const direct=p=>matches(norm(p.name+' '+p.kind))
  return results.sort((a,b)=>Number(direct(b))-Number(direct(a)))
}
const loaded=new Map()
async function data(key,signal){
  if(loaded.has(key))return loaded.get(key)
  const response=await fetch(new URL(key+'.json?v=104',import.meta.url),{signal})
  if(!response.ok)throw Error('Mapa indisponível')
  const value=await response.json()
  loaded.set(key,value)
  return value
}

export function renderNearby(layer,signal,from){
  const label=from==='unit'?'Voltar à unidade':from==='ground'?'Voltar ao térreo':'Voltar à maquete'
  layer.innerHTML=`<div class="nb-bar"><img src="./wordmark.png" alt="Diamond"><h2>Proximidades</h2>
      <button type="button" class="nb-toggle" aria-controls="nb-panel" aria-expanded="true" aria-label="Recolher lista" title="Recolher lista">${icon('panel')}<span>Recolher lista</span></button>
      ${btn('back','<span>'+label+'</span>','back','','aria-label="'+label+'"')}</div>
    <div class="nb-body">
      <section class="nb-map" aria-label="Localização em Montes Claros">
        <div class="nb-frame">
          <svg class="nb-base" aria-hidden="true" preserveAspectRatio="none"></svg>
          <div class="nb-pins"></div>
          <div class="nb-north" aria-hidden="true">N<svg viewBox="0 0 20 20"><path d="M10 1 3 18l7-4 7 4Z"/></svg></div>
          <div class="nb-scale"></div>
          <a class="nb-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
          <div class="nb-message" role="status">Carregando mapa…</div>
        </div>
        <div class="nb-destination" aria-live="polite"></div>
      </section>
      <section class="nb-panel" id="nb-panel" aria-label="Destinos">
        <div class="nb-tools">
          <div class="nb-address"><strong>Augusta Mota</strong> · Montes Claros, MG</div>
          <label class="nb-search">${icon('search')}<input type="search" placeholder="Buscar local ou serviço" aria-label="Buscar local ou serviço" autocomplete="off"></label>
          <div class="nb-filters" role="group" aria-label="Categorias">${Object.entries(groups).map(([id,[text,kind]])=>`<button type="button" data-kind="${id}" data-group="${id}" aria-pressed="${id==='all'}">${placeIcon(kind)}${text}</button>`).join('')}</div>
          <div class="nb-count"><b aria-live="polite"></b><span>Distâncias em linha reta</span></div>
        </div>
        <div class="nb-list"></div>
        <div class="nb-note">Estimativas a partir da quadra do Diamond na R. Dr. Henrique Chaves, junto à Av. Mestra Fininha. O percurso pelas ruas pode variar.</div>
      </section>
    </div>`
  const find=q=>layer.querySelector(q)
  const message=find('.nb-message'),frame=find('.nb-frame'),map=find('.nb-base'),pins=find('.nb-pins')
  const list=find('.nb-list'),target=find('.nb-destination'),input=find('.nb-search input')
  const toggle=find('.nb-toggle'),panel=find('.nb-panel')
  let all=[],rows=[],selected,origin,category='all',mapOK=false,listChanged=false
  toggle.addEventListener('click',()=>{
    panel.hidden=!panel.hidden
    const text=panel.hidden?'Mostrar lista':'Recolher lista'
    toggle.setAttribute('aria-expanded',String(!panel.hidden))
    toggle.setAttribute('aria-label',text)
    toggle.title=text
    toggle.querySelector('span').textContent=text
    if(!panel.hidden&&listChanged)reveal()
  },{signal})
  function reveal(){
    const row=list.querySelector('[aria-pressed=true]')
    row?.scrollIntoView({block:'nearest'})
    listChanged=false
    return row
  }
  function draw(){
    const w=frame.clientWidth,h=frame.clientHeight
    if(!w||!h||!mapOK||!selected){pins.replaceChildren();return}
    const {x,y}=selected
    // O mapa é orientado para o norte. Coordenadas em metros locais, com o Diamond em (0,0).
    // Reservar a faixa de créditos e escala. Em telas baixas o destino já
    // está identificado no cartão imediatamente abaixo do mapa.
    const tiny=h<212
    const boxH=h-40
    // Ampliar a quadra quando o local ficaria em cima do símbolo do Diamond.
    const separation=Math.min(76,Math.max(40,boxH-(tiny?54:100)))
    const overview=Math.min(w,h)/Math.max(1360,selected.m*1.45)
    const scale=Math.min((w-106)/Math.max(1,Math.abs(x)),Math.max(40,boxH-(tiny?54:100))/Math.max(1,Math.abs(y)),
      Math.max(overview,separation/Math.max(1,selected.m)))
    const cx=w/2-scale*x/2,cy=boxH/2-scale*y/2
    const dx=w-cx,dy=boxH-cy
    map.setAttribute('viewBox',[-cx/scale,-cy/scale,w/scale,h/scale].join(' '))
    map.style.setProperty('--road',Math.min(8,Math.max(1.3,scale*6))+'px')
    const interval=[1000,500,250,100,50,25,10].find(m=>m*scale<Math.min(105,w*.26))||10
    const ruler=find('.nb-scale')
    ruler.textContent=interval===1000?'1 km':interval+' m'
    ruler.style.width=interval*scale+'px'
    // Marcadores secundários recebem alvos independentes, sem cobrir os dois pontos da medição.
    pins.innerHTML=`<svg aria-hidden="true" class="nb-line"><line x1="${cx}" y1="${cy}" x2="${dx}" y2="${dy}"/></svg>`
    const boxes=[]
    const add=(px,py,text,isHome)=>{
      const pin=document.createElement('div')
      pin.className='nb-marker'+(isHome?' nb-home':'')
      pin.style.left=px+'px';pin.style.top=py+'px'
      pin.innerHTML=isHome?'<i></i>':placeIcon(selected.kind)
      if(!isHome)pin.dataset.kind=selected.group
      const title=document.createElement('b')
      title.textContent=text;pin.append(title);pins.append(pin)
      boxes.push([px-21,py-21,px+21,py+21])
      if(tiny){
        if(!isHome){title.remove();return}
        const tw=title.offsetWidth
        const tx=Math.max(6,Math.min(w-tw-6,dx>=cx?px-tw-23:px+23))
        title.style.left=(tx-px+16)+'px'
        title.style.top='3px'
        boxes.push([tx,py-14,tx+tw,py+14])
        return
      }
      const tw=title.offsetWidth
      const tx=Math.min(w-tw-8,Math.max(8,px-tw/2))
      title.style.left=(tx-px+16)+'px'
      const above=py<=(boxH/2)
      title.style.top=above?'-31px':'35px'
      boxes.push([tx,py+(above?-48:18),tx+tw,py+(above?-18:48)])
    }
    add(cx,cy,'Diamond',true)
    add(dx,dy,selected.label||selected.name,false)
    const hasRoom=(a,b,u,v)=>!boxes.some(([x0,y0,x1,y1])=>a>x0-u&&a<x1+u&&b>y0-v&&b<y1+v)
    for(const p of rows){
      if(p===selected)continue
      const a=cx+p.x*scale,b=cy+p.y*scale
      if(a<24||a>w-24||b<26||b>h-62||(a>w-68&&b<85))continue
      if(!hasRoom(a,b,24,24))continue
      const dot=document.createElement('button')
      dot.type='button';dot.className='nb-dot';dot.style.left=a+'px';dot.style.top=b+'px'
      dot.dataset.place=p.id;dot.dataset.kind=p.group
      dot.title=p.name;dot.setAttribute('aria-label',p.name+' · '+measure(p.m));dot.innerHTML=placeIcon(p.kind)
      pins.append(dot);boxes.push([a-21,b-21,a+21,b+21])
    }
    if(scale<.28||w<550)return
    // Posições ao longo das vias do recorte OSM, em metros, ângulos a partir do leste.
    for(const [ax,ay,angle,name] of [[-78,180,-77,'Av. Mestra Fininha'],[259,94,34,'Av. Castelar Prates'],
      [-333,638,-57,'Av. Corinto Crisóstomo Freire'],[404,401,34,'R. Nirceu Lopes da Silva'],[115,-176,-56,'R. Dr. Henrique Chaves'],
      [-171,-194,34,'Av. Castelar Prates'],[41,-308,-77,'Av. Mestra Fininha'],[189,666,34,'Av. Pedro Augusto Veloso']]){
      const a=cx+ax*scale,b=cy+ay*scale
      const u=14+Math.abs(Math.cos(angle*rad))*name.length*3,v=14+Math.abs(Math.sin(angle*rad))*name.length*3
      if(a<u||a>w-u||b<v||b>boxH-v||!hasRoom(a,b,u,v))continue
      const tag=document.createElement('span')
      tag.className='nb-road';tag.textContent=name
      tag.style.cssText='left:'+a+'px;top:'+b+'px;transform:translate(-50%,-50%) rotate('+angle+'deg)'
      pins.append(tag);boxes.push([a-u,b-v,a+u,b+v])
    }
  }
  function choose(place){
    selected=place
    for(const item of list.querySelectorAll('button[data-place]'))item.setAttribute('aria-pressed',String(item.dataset.place===selected?.id))
    if(!selected){
      target.textContent='Nenhum destino para mostrar'
      pins.replaceChildren()
      return
    }
    target.innerHTML=`<div><strong></strong><span>${measure(place.m)} em linha reta</span></div>
      <a class="primary" href="${directions(origin,place)}" target="_blank" rel="noopener noreferrer">Ver rota ${icon('ext')}</a>`
    target.querySelector('strong').textContent=place.name
    target.querySelector('a').setAttribute('aria-label','Ver rota para '+place.name+' no Google Maps em nova aba')
    draw()
  }
  function show(){
    rows=filterPlaces(all,category,input.value)
    find('.nb-count b').textContent=rows.length+(rows.length===1?' local':' locais')
    list.replaceChildren()
    for(const p of rows){
      const item=document.createElement('button')
      item.type='button';item.dataset.place=p.id;item.dataset.kind=p.group
      item.innerHTML=`<i>${placeIcon(p.kind)}</i><span><b></b><small></small></span><strong>${measure(p.m)}</strong>${icon('next')}`
      item.querySelector('b').textContent=p.name
      item.querySelector('small').textContent=p.detail
      list.append(item)
    }
    if(!rows.length)list.innerHTML='<div class="nb-empty">Nenhum local encontrado.<button type="button" data-clear>Limpar filtros</button></div>'
    list.scrollTop=0
    const overview=category==='all'&&!input.value.trim()
    choose((overview&&rows.find(p=>p.id==='node/13323286869'))||rows[0])
  }
  function start(){
    data('locais',signal).then(source=>{
      if(signal.aborted)return
      origin=source.origin
      all=catalogue(source)
      show()
      if(mapOK){message.hidden=true;draw()}
    }).catch(()=>{if(!signal.aborted)list.innerHTML='<div class="nb-empty">Destinos indisponíveis.<button type="button" data-retry>Tentar novamente</button></div>'})
    data('malha',signal).then(({layers})=>{
      if(signal.aborted)return
      map.replaceChildren()
      for(const key of ['parks','water','rivers','streets','avenues','main']){
        const path=document.createElementNS('http://www.w3.org/2000/svg','path')
        path.setAttribute('d',layers[key]);path.setAttribute('class','nb-'+key)
        path.setAttribute('vector-effect','non-scaling-stroke')
        map.append(path)
      }
      mapOK=true;message.hidden=true
      draw()
    }).catch(()=>{
      if(!signal.aborted)message.innerHTML='Mapa indisponível. <button type="button" data-retry>Tentar novamente</button>'
    })
  }
  const observer=new ResizeObserver(draw)
  observer.observe(frame)
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
  input.addEventListener('input',()=>show(),{signal})
  layer.addEventListener('click',e=>{
    const el=e.target.closest('button')
    if(!el)return
    if(el.hasAttribute('data-retry')){start();return}
    if(el.dataset.place){
      const item=rows.find(p=>p.id===el.dataset.place)
      if(item)choose(item)
      if(el.classList.contains('nb-dot')){
        if(panel.hidden){listChanged=true;toggle.focus({preventScroll:true})}
        else reveal()?.focus({preventScroll:true})
      }
    }else if(el.dataset.group||el.hasAttribute('data-clear')){
      category=el.dataset.group||'all'
      if(el.hasAttribute('data-clear')){input.value='';find('.nb-filters').scrollLeft=0;input.focus()}
      for(const chip of layer.querySelectorAll('[data-group]'))chip.setAttribute('aria-pressed',String(category===chip.dataset.group))
      if(el.dataset.group)el.scrollIntoView({block:'nearest',inline:'nearest'})
      show()
    }
  },{signal})
  start()
}
