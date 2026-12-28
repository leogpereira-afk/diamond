/* Entradas estáveis para a gestão, sem ampliar as permissões de cada área. */
(function(root){
  const entries=[['painel','Painel','◫'],['negociacoes','Negociações','◇'],['vendas','Unidades e vendas','▦'],['reservas','Reservas','◷'],['clientes','Clientes','♙'],['historico','Propostas','▤'],['envios','CRM','↗'],['vagas','Garagem','▥'],['corretores','Corretores','♧']];
  const admin=[['unidades','Preços e unidades'],['predio','Empreendimento'],['config','Configurações'],['saude','Diagnóstico']];
  function active(hash){const route=String(hash||'').split('?')[0];if(route==='#/comercial')return 'comercial';if(route.startsWith('#/admin/'))return route.slice(8);if(route.startsWith('#/proposta/'))return 'historico';if(route.startsWith('#/cliente/')||route==='#/clientes')return 'clientes';if(route.startsWith('#/conexoes/'))return 'vendas';return '';}
  function html({allowed=false,isAdmin=false,comercial=false,hash=''}={}){
    if(!allowed)return '';
    const current=active(hash),link=([key,label,icon])=>`<a href="#/admin/${key}"${key===current?' aria-current="page"':''}>${icon?`<span aria-hidden="true">${icon}</span>`:''}${label}</a>`;
    const title=entries.concat([['comercial','Gestão comercial']],admin).find(([key])=>key===current)?.[1]||'Navegação';
    return `<details class="gestao-nav" open><summary>☰ ${title}<span>Menu de gestão</span></summary><nav aria-label="Gestão Diamond"><a href="#/home"${hash==='#/home'?' aria-current="page"':''}><span aria-hidden="true">◇</span>Espelho</a>${entries.map(link).join('')}${comercial?`<a href="#/comercial"${current==='comercial'?' aria-current="page"':''}>Gestão comercial</a>`:''}${isAdmin?`<details class="gestao-config"><summary>Configurações</summary><div>${admin.map(link).join('')}</div></details>`:''}</nav></details>`;
  }
  root.DiamondNavegacao={html,active};
})(typeof window!=='undefined'?window:globalThis);

/* Atalhos da aplicação. A tela de origem continua responsável por autorizar
   o destino, validar rascunhos e efetuar a navegação. */
;(() => {
  const icones = {
    inicio:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
    agenda:'M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM7 3v4m10-4v4M3 10h18m-13 5h3',
    carteira:'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h16V8m0 4h-6v4h6',
    empresa:'M4 21V4l11-2v19M15 9h5v12M2 21h20M8 8h3m-3 4h3m-3 4h3',
    pessoas:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm4-3a3.5 3.5 0 0 1 0 7m2 4q4 1 4 6',
    pedidos:'M8 5H5v16h14V5h-3M8 3h8v4H8ZM8 12h8m-8 4h5',
    compras:'M2 3h3l3 13h11l3-9H6m4 13h.01M18 20h.01',
    receber:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7 5l9 5',
    grade:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    negocios:'M4 17h3l3 4h1l1-4h5l3-3V5H4ZM8 9h8m-8 4h5',
    vendas:'M3 3v18h18M7 15l4-5 4 2 6-7m-6 0h6v6',
    acoes:'M9 6h12M9 12h12M9 18h12M2 5l2 2 2-3M2 11l2 2 2-3M2 17l2 2 2-3',
    menu:'M3 6h18M3 12h18M3 18h18',
    mais:'M5 12h.01M12 12h.01M19 12h.01',
    cubo:'M12 2 22 7v10l-10 5-10-5V7ZM2 7l10 5 10-5M12 12v10',
    planta:'M3 3h18v18H3ZM3 12h6m4 0h8M12 3v5m-2 13v-5',
    voltar:'M20 12H4m7-7-7 7 7 7', fechar:'M5 5l14 14M19 5 5 19'
  };
  const svg = tipo => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(tipo==='mais'?4:1.9)+'"><path d="'+icones[tipo]+'"/></svg>';

  function montar(pai, abas, selecionada, acao) {
    let barra = pai.querySelector(':scope > #abas-app');
    if (!barra) {
      barra = document.createElement('nav');
      barra.id = 'abas-app';
      barra.setAttribute('aria-label','Atalhos principais');
      pai.appendChild(barra);
    }
    const itens = abas.filter(Boolean);
    const chaves = JSON.stringify(itens);
    if (barra.dataset.abas !== chaves) {
      barra.dataset.abas = chaves;
      barra.replaceChildren(...itens.map(([chave,rotulo,icone,link]) => {
        const item = document.createElement(link ? 'a' : 'button');
        if (link) item.href = link;
        else item.type = 'button';
        item.dataset.destino = chave;
        item.innerHTML = svg(icone)+'<span></span>';
        item.lastChild.textContent = rotulo;
        return item;
      }));
    }
    const atual = itens.some(a=>a[0]===selecionada) ? selecionada : 'mais';
    for (const item of barra.children) {
      if (item.dataset.destino === atual) item.setAttribute('aria-current','page');
      else item.removeAttribute('aria-current');
    }
    barra.onclick = e=>{
      const item = e.target.closest('[data-destino]');
      if (!item || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      acao(item.dataset.destino,item,e);
    };
    return barra;
  }

  function opcoes(botao,titulo,itens) {
    const dlg = document.createElement('dialog');
    dlg.className='abas-opcoes';
    dlg.setAttribute('aria-label',titulo);
    dlg.innerHTML='<div><strong></strong><button type="button" aria-label="Fechar" autofocus>'+svg('fechar')+'</button></div><nav></nav>';
    dlg.querySelector('strong').textContent=titulo;
    const lista=dlg.querySelector('nav');
    for(const [rotulo,acionar,atual] of itens) {
      const el=document.createElement(typeof acionar==='string'?'a':'button');
      el.textContent=rotulo;
      if(el.tagName==='A')el.href=acionar;
      else el.type='button';
      if(atual)el.setAttribute('aria-current','page');
      el.onclick=()=>{
        dlg.close();
        if(typeof acionar==='function')acionar();
      };
      lista.appendChild(el);
    }
    dlg.querySelector('button').onclick=()=>dlg.close();
    dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
    botao.setAttribute('aria-expanded','true');
    const fechar=()=>{if(dlg.open)dlg.close()};
    window.addEventListener('hashchange',fechar);
    window.addEventListener('popstate',fechar);
    dlg.onclose=()=>{
      window.removeEventListener('hashchange',fechar);
      window.removeEventListener('popstate',fechar);
      botao.setAttribute('aria-expanded','false');
      dlg.remove();
    };
    document.body.appendChild(dlg);
    dlg.showModal();
  }
  globalThis.BarraApp={montar,opcoes};
})();

;(() => {
  if (typeof document==='undefined') return;
  const shell = document.getElementById?.('diamond-app');
  if (!shell) return;
  const topo = document.getElementById('topo');
  const pagina = document.getElementById('app');
  const janela = document.getElementById('janela-diamond');
  const subir = () => { janela.scrollTop=0; };

  function atualizarAbas() {
    // O cabeçalho renderizado já aplica os perfis e as restrições comerciais.
    if (!topo.querySelector('.marca-home')) {
      shell.querySelector('#abas-app')?.remove();
      return;
    }
    const links = [...topo.querySelectorAll('.gestao-nav a[href]')];
    const rota = location.hash.split('?')[0] || '#/home';
    const ativa = rota==='#/home' ? 'home' : DiamondNavegacao.active(rota);
    const home = ['home','Espelho','grade','#/home'];
    if (links.length) {
      const atalhos = [
        ['negociacoes','Negócios','negocios'],['vendas','Vendas','vendas'],['clientes','Clientes','pessoas']
      ].filter(([id])=>links.some(link=>link.hash==='#/admin/'+id))
        .map(([id,nome,icone])=>[id,nome,icone,'#/admin/'+id]);
      const barra = BarraApp.montar(shell,[home,...atalhos,['mais','Mais','mais']],ativa,(id,item,e)=>{
        if (id==='mais') {
          const itens=links.map(link=>{
            const nome=link.cloneNode(true);
            nome.querySelector('[aria-hidden]')?.remove();
            return [nome.textContent.trim(),link.hash,link.hasAttribute('aria-current')];
          });
          BarraApp.opcoes(item,'Gestão Diamond',itens);
        } else if (item.hash===location.hash) {
          e.preventDefault();
          subir();
        }
      });
      barra.lastElementChild.setAttribute('aria-haspopup','dialog');
      return;
    }
    // A consulta de clientes e corretores só replica ações presentes na própria tela.
    const opcoes = [
      ['modo-plantas','Plantas','planta'],['ver-3d','Torre 3D','cubo'],
      ['apresentar-3d','Apresentar','vendas'],['chip-predio','Edifício','empresa'],
      ['baixar-tabela','Tabela','pedidos']
    ].filter(([id])=>{
      const el=pagina.querySelector('#'+id);
      return el && !el.disabled && !el.closest('[hidden]');
    }).slice(0,4);
    if (!opcoes.length) opcoes.push(['subir','Topo','voltar']);
    const plantas=pagina.querySelector('#modo-plantas[aria-pressed="true"]');
    BarraApp.montar(shell,[home,...opcoes],plantas?'modo-plantas':ativa==='home'?'home':'subir',(id,item,e)=>{
      if (id==='home' && rota==='#/home') {
        e.preventDefault();
        if (plantas) pagina.querySelector('#modo-lista')?.click();
        subir();
      } else if (id==='subir') subir();
      else if (id!=='home') pagina.querySelector('#'+id)?.click();
    });
  }
  const observer = new MutationObserver(atualizarAbas);
  observer.observe(topo,{childList:true});
  observer.observe(pagina,{childList:true});
  atualizarAbas();
})();
