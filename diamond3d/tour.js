import {tours} from './catalog.js';
import {btn,tool,icon} from './ui.js?v=100';

// Apelidos da versão do Layama publicada nos dois endereços da Domo.
// As câmeras são do decorado e do lazer, sem associação a uma unidade específica.
const cameras=[
  [['Sala','Corona Camera002'],['Cozinha','Corona Camera003'],['Quarto','Corona Camera009']],
  [['Gourmet','INICIAL'],['Escada','Corona Camera008'],['Piscina','Corona Camera009']]
];
const labels=['Decorado','Rooftop'];
export function renderWalk(root,index,signal){
  const tour=tours[index],origin=new URL(tour.url).origin;
  const open=`<a href="${tour.url}" target="_blank" rel="noopener noreferrer" class="v-ext" aria-label="Abrir ${tour.name} em outra aba">${icon('ext')}<span>Outra aba</span></a>`;
  const external=`<div class="v-offline"><h2>${tour.name}</h2><p>Conecte-se à internet para explorar o tour 3D.</p>
    ${btn('walk','Tentar novamente','rotate','primary','data-i="'+index+'"')}</div>`;
  root.innerHTML=`<section class="v-walk" aria-label="Tour 3D · ${tour.name}">
   <div class="v-whead">
    ${btn('back','Voltar','back','v-return')}
    <div class="v-switch" role="group" aria-label="Tour 3D">${labels.map((name,i)=>btn('walk',name,'tour','',`data-i="${i}" aria-pressed="${i===index}" ${i===index?'disabled':''}`)).join('')}</div>
    <div>${open}${document.fullscreenEnabled?tool('theater',document.fullscreenElement?'Sair da tela cheia':'Tela cheia','expand','v-fs'):''}</div>
   </div>
   <div class="v-screen">${navigator.onLine?'<span role="status">Abrindo o tour 3D…</span>':external}</div>
   <div class="v-locations">
     <div><strong>${index?'Lazer no rooftop':'Decorado de referência'}</strong><span>Arraste para olhar ao redor e toque para caminhar.</span></div>
     <div class="v-stops" role="group" aria-label="Ir para um ambiente">
       ${cameras[index].map(([name],i)=>btn('camera',name,'pin','','disabled data-camera="'+i+'"')).join('')}
     </div>
     ${tool('walk','Recarregar tour','rotate','v-reload').replace('data-act=',`data-i="${index}" data-act=`)}
   </div></section>`;
  if(!navigator.onLine)return;
  const screen=root.querySelector('.v-screen'),frame=document.createElement('iframe');
  const stops=root.querySelectorAll('[data-camera]');
  frame.title='Tour 3D do Diamond · '+tour.name;
  frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  frame.allow='fullscreen';
  const hint=screen.querySelector('span');
  const timeout=setTimeout(()=>{
    hint.textContent='O tour está demorando. Recarregue ou abra em outra aba.';
  },12000);
  frame.addEventListener('load',()=>{
    clearTimeout(timeout);
    hint.hidden=true;frame.classList.add('v-loaded');
    for(const b of stops)b.disabled=false;
  },{signal});
  for(const b of stops)b.addEventListener('click',()=>{
    // A mensagem não inclui dados do espelho e só é entregável ao site selecionado.
    const alias=cameras[index][Number(b.dataset.camera)]?.[1];
    if(alias)frame.contentWindow?.postMessage({v1:'LayamaTeleportCamera',v2:alias},origin);
  },{signal});
  frame.src=tour.url;screen.append(frame);
  signal.addEventListener('abort',()=>{clearTimeout(timeout);frame.remove();},{once:true});
}
