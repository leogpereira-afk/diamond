import {btn,icon} from './ui.js?v=103'

const groups={
  all:['Todos',''],
  lazer:['Lazer','M12 22v-6M12 3l-7 9h3l-5 5h18l-5-5h3z'],
  comida:['Alimentação','M4 4h13v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zm13 2h1a3 3 0 0 1 0 6h-1M3 21h17'],
  compras:['Compras','M5 7h14l2 14H3zM9 10V6a3 3 0 0 1 6 0v4'],
  saude:['Saúde','M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  ensino:['Educação','M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7'],
  cidade:['Cidade','M3 21h18M5 21V7l8-4v18m0-12h6v12M9 9v1m0 4v1m7-2v1']
}
const symbol=group=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+groups[group][1]+'"/></svg>'
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const rad=Math.PI/180
export function distance([lat,lon],dest){
  const a=Math.sin((lat-dest.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(dest.lat*rad)*Math.sin((lon-dest.lon)*rad/2)**2
  return 12742000*Math.asin(Math.min(1,Math.sqrt(a)))
}
export function measure(m){
  return m<975?Math.round(m/50)*50+' m':(m/1000).toLocaleString('pt-BR',{maximumFractionDigits:1,minimumFractionDigits:1})+' km'
}
export function directions(origin,place){
  const query=new URLSearchParams({api:1,origin:origin.join(','),destination:[place.lat,place.lon].join(',')})
  return 'https://www.google.com/maps/dir/?'+query
}
export function catalogue({places,origin}){
  return places.map(p=>({...p,m:distance(origin,p),x:(p.lon-origin[1])*106477,y:(origin[0]-p.lat)*111195,
    words:norm([p.name,p.detail,groups[p.group][0],p.label].join(' '))})).sort((a,b)=>a.m-b.m)
}
export function filterPlaces(rows,category,term){
  const words=norm(term).split(/\s+/)
  return rows.filter(p=>(category==='all'||p.group===category)&&words.every(w=>p.words.includes(w)))
}
const loaded=new Map()
async function data(key,signal){
  if(loaded.has(key))return loaded.get(key)
  const response=await fetch(new URL(key+'.json?v=103',import.meta.url),{signal})
  if(!response.ok)throw Error('Mapa indisponível')
  const value=await response.json()
  loaded.set(key,value)
  return value
}

export function renderNearby(layer,signal,from){
  const label=from==='unit'?'Voltar à unidade':from==='ground'?'Voltar ao térreo':'Voltar à maquete'
  layer.innerHTML=`<div class="nb-bar"><img src="./wordmark.png" alt="Diamond"><h2>Proximidades</h2>${btn('back',label,'back')}</div>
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
      <section class="nb-panel" aria-label="Destinos">
        <div class="nb-tools">
          <div class="nb-address"><strong>Augusta Mota</strong> · Montes Claros, MG</div>
          <label class="nb-search">${icon('search')}<input type="search" placeholder="Buscar local ou serviço" aria-label="Buscar local ou serviço" autocomplete="off"></label>
          <div class="nb-filters" role="group" aria-label="Categorias">${Object.entries(groups).map(([id,[text]])=>`<button type="button" data-group="${id}" aria-pressed="${id==='all'}">${text}</button>`).join('')}</div>
          <div class="nb-count"><b aria-live="polite"></b><span>Distâncias em linha reta</span></div>
        </div>
        <div class="nb-list"></div>
        <div class="nb-note">Estimativas a partir da quadra do Diamond na R. Dr. Henrique Chaves, junto à Av. Mestra Fininha. O percurso pelas ruas pode variar.</div>
      </section>
    </div>`
  const find=q=>layer.querySelector(q)
  const message=find('.nb-message'),frame=find('.nb-frame'),map=find('.nb-base'),pins=find('.nb-pins')
  const list=find('.nb-list'),target=find('.nb-destination'),input=find('.nb-search input')
  let all=[],rows=[],selected,origin,category='all',mapOK=false
  function draw(){
    const w=frame.clientWidth,h=frame.clientHeight
    if(!w||!h||!mapOK||!selected){pins.replaceChildren();return}
    const {x,y}=selected
    // O mapa é orientado para o norte. Coordenadas em metros locais, com o Diamond em (0,0).
    // Reservar a faixa de créditos e escala. Em telas baixas o destino já
    // está identificado no cartão imediatamente abaixo do mapa.
    const tiny=h<212
    const boxH=h-40
    const scale=Math.min((w-106)/Math.max(1,Math.abs(x)),Math.max(40,boxH-(tiny?58:108))/Math.max(1,Math.abs(y)),Math.min(w,h)/Math.max(1130,selected.m*1.45))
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
      pin.innerHTML=isHome?'<i></i>':symbol(selected.group)
      const title=document.createElement('b')
      title.textContent=text;pin.append(title);pins.append(pin)
      boxes.push([px-21,py-21,px+21,py+21])
      if(tiny){
        if(!isHome){title.remove();return}
        title.style.left=dx>=cx?(-title.offsetWidth-5)+'px':'38px'
        title.style.top='3px'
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
      if(a<24||a>w-24||b<26||b>h-55||(a>w-68&&b<85))continue
      if(tiny||!hasRoom(a,b,24,24))continue
      const dot=document.createElement('button')
      dot.type='button';dot.className='nb-dot';dot.style.left=a+'px';dot.style.top=b+'px'
      dot.dataset.place=p.osm;dot.dataset.kind=p.group
      dot.title=p.name;dot.setAttribute('aria-label',p.name+' · '+measure(p.m));dot.innerHTML=symbol(p.group)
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
    for(const item of list.querySelectorAll('button[data-place]'))item.setAttribute('aria-pressed',String(item.dataset.place===selected?.osm))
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
  function show(first=false){
    rows=filterPlaces(all,category,input.value)
    find('.nb-count b').textContent=rows.length+(rows.length===1?' local':' locais')
    list.replaceChildren()
    for(const p of rows){
      const item=document.createElement('button')
      item.type='button';item.dataset.place=p.osm;item.dataset.kind=p.group
      item.innerHTML=`<i>${symbol(p.group)}</i><span><b></b><small></small></span><strong>${measure(p.m)}</strong>${icon('next')}`
      item.querySelector('b').textContent=p.name
      item.querySelector('small').textContent=p.detail
      list.append(item)
    }
    if(!rows.length)list.innerHTML='<div class="nb-empty">Nenhum local encontrado.<button type="button" data-clear>Limpar filtros</button></div>'
    list.scrollTop=0
    choose(first===true?rows.find(p=>p.osm==='node/13323286869')||rows[0]:rows[0])
  }
  function start(){
    data('locais',signal).then(source=>{
      if(signal.aborted)return
      origin=source.origin
      all=catalogue(source)
      show(true)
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
      const item=rows.find(p=>p.osm===el.dataset.place)
      if(item)choose(item)
      if(el.classList.contains('nb-dot')){
        const active=list.querySelector('[aria-pressed=true]')
        active?.scrollIntoView({block:'nearest'})
        active?.focus({preventScroll:true})
      }
    }else if(el.dataset.group||el.hasAttribute('data-clear')){
      category=el.dataset.group||'all'
      if(el.hasAttribute('data-clear')){input.value='';find('.nb-filters').scrollLeft=0;input.focus()}
      for(const chip of layer.querySelectorAll('[data-group]'))chip.setAttribute('aria-pressed',String(category===chip.dataset.group))
      show()
    }
  },{signal})
  start()
}
