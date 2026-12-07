(function(w){
  'use strict';
  const D=w.DiamondRedeDomain, E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const acesso=()=>Boolean(w.ComercialStore?.podeAcessar());
  const usuarios=()=>STORE.getUsuarios()||[];
  const listaPessoas=registros=>D.pessoas(registros,usuarios());
  const novaId=()=>crypto.randomUUID();
  const avatar=(p)=>/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p.foto||'')?'<img class="rede-avatar" loading="lazy" alt="" src="'+E(p.foto)+'">':'<span class="rede-iniciais" aria-hidden="true">'+E((p.nome||'?').trim().split(/\s+/).slice(0,2).map(n=>n[0]).join(''))+'</span>';
  async function fotoCompacta(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024) throw Error('Escolha uma foto JPG, PNG ou WebP de até 12 MB.');
    const url=URL.createObjectURL(file);
    try {
      const img=new Image(); img.src=url; await img.decode();
      const canvas=document.createElement('canvas'); const escala=Math.min(1,220/Math.max(img.width,img.height));
      canvas.width=Math.max(1,Math.round(img.width*escala)); canvas.height=Math.max(1,Math.round(img.height*escala));
      const ctx=canvas.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const q of [0.83,0.65,0.45,0.25]){const src=canvas.toDataURL('image/jpeg',q);if(src.length<43500)return src;}
      throw Error('Escolha uma foto menor.');
    } finally { URL.revokeObjectURL(url); }
  }
  let ultimaConsulta;
  function perfis(){
    if(!acesso())return Promise.resolve([]);
    const u=STORE.getUser(), agora=Date.now();
    if(ultimaConsulta && ultimaConsulta.usuario===u.usuario && ultimaConsulta.senhaHash===u.senhaHash && ultimaConsulta.ate>agora)return ultimaConsulta.promise;
    const consulta={usuario:u.usuario,senhaHash:u.senhaHash,ate:agora+15000};
    consulta.promise=w.ComercialStore.listar('corretor').then(rows=>rows.filter(r=>r.tipo==='corretor' && r.ativo!==false)).catch(err=>{if(ultimaConsulta===consulta)ultimaConsulta=null;throw err;});
    ultimaConsulta=consulta;return consulta.promise;
  }
  const autor=p=>({corretorId:p.id,chave:'rede:'+p.id,nome:p.nome,usuario:p.empresaUsuario||p.acessoUsuario||'rede-'+p.id,empresa:p.empresa||'',telefone:p.telefone||'',papel:'corretor'});
  async function preencherAutores(select,lista,selecionado){
    if(!select||!acesso())return;
    try{
      const dados=await perfis();if(!select.isConnected)return;
      for(const p of dados){
        const a=autor(p);
        if(lista.some(x=>x.chave===a.chave))continue;
        lista.push(a);select.add(new Option(a.nome+' · '+(a.empresa||'Corretor'),a.chave));
      }
      if(selecionado && dados.some(p=>'rede:'+p.id===selecionado)) select.value=selecionado;
    }catch(e){if(select.isConnected)select.insertAdjacentText('afterend',' Não foi possível carregar a rede comercial.');}
  }
  async function preencherVendas(catalogo,selects,unidades){
    if(!selects.length||!acesso())return;
    const porId=new Map(unidades.map(u=>[String(u.id),u]));
    // Uma venda já gravada mantém seu vendedor mesmo durante a consulta da rede.
    for(const select of selects){
      const u=porId.get(select.closest('tr').dataset.id);
      if(!u?.vendedorId)continue;
      const k='rede:'+u.vendedorId;
      if(!catalogo.lista.some(x=>x.chave===k))catalogo.lista.push({chave:k,corretorId:u.vendedorId,nome:u.vendedorNome,empresa:u.vendedorEmpresa,empresaUsuario:u.vendedorUsuario,cadastrado:true});
      select.add(new Option(u.vendedorNome+' · '+u.vendedorEmpresa,k));select.value=k;
    }
    try{
      const dados=await perfis();
      for(const p of dados){
        const a=autor(p),item={chave:a.chave,corretorId:p.id,nome:a.nome,empresa:a.empresa,empresaUsuario:a.usuario,cadastrado:true};
        const anterior=catalogo.lista.find(v=>v.chave===a.chave);
        if(anterior)Object.assign(anterior,item);else catalogo.lista.push(item);
      }
      for(const select of selects){
        if(!select.isConnected)continue;
        const existentes=new Set([...select.options].map(o=>o.value));
        for(const p of dados)if(!existentes.has('rede:'+p.id))select.add(new Option(p.nome+' · '+(p.empresa||'Corretor'),'rede:'+p.id));
      }
    }catch(e){if(selects[0]?.isConnected)selects[0].closest('table')?.insertAdjacentText('beforebegin','Cadastros comerciais indisponíveis. Atualize para tentar novamente.');}
  }
  function confirmarEnvio(botao,p){
    if(!botao||!acesso())return;
    botao.onclick=async()=>{
      if(!confirm('Confirmar que esta proposta já foi enviada ao cliente?'))return;
      botao.disabled=true;
      try{
        const reg=await w.ComercialStore.listar('envio');
        if(!reg.some(x=>x.tipo==='envio'&&x.propostaId===p.id)){
          await w.ComercialStore.salvar({id:'envio-'+p.id,tipo:'envio',propostaId:p.id,enviadoEm:new Date().toISOString()});
        }
        botao.textContent='Envio confirmado';
      }catch(e){botao.disabled=false;botao.textContent='Tentar confirmar envio';alert(e.message);}
    };
  }
  // Mesmos parâmetros do pull periódico: STORE.api compartilha a leitura em curso.
  async function carregarPaginas(action,campo,extras={}) {
    const registros=[],cursores=new Set();
    const sessao=STORE.getUser();
    let after=null;
    do{
      const atual=STORE.getUser();
      if(!acesso() || atual.usuario!==sessao.usuario || atual.senhaHash!==sessao.senhaHash)throw Error('A sessão mudou.');
      const r=await STORE.api(action,{after,...extras});
      if(!Array.isArray(r[campo]))throw Error('Consulta de '+campo+' incompleta.');
      registros.push(...r[campo]);after=r.nextAfter;
      if(after && (typeof after!=='string' || cursores.has(after)))throw Error('Paginação de '+campo+' incompleta.');
      cursores.add(after);
    }while(after);
    return registros;
  }
  const vistas=new Map();
  let contaDasVistas;
  w.addEventListener('diamond:acesso-comercial',()=>{vistas.clear();contaDasVistas=undefined;});
  function vistaDoRanking(sessao,rota){
    const conta=JSON.stringify([sessao.usuario,sessao.senhaHash,sessao.papel,sessao.corretorAtivo?.nome,sessao.coordenadorComercial===true]);
    if(conta!==contaDasVistas){vistas.clear();contaDasVistas=conta;}
    const parametros=new URLSearchParams(rota.split('?')[1]||'');
    const corretor=parametros.get('corretor');
    const nova=()=>({rota,expandida:!!corretor||parametros.get('ranking')==='1',filtros:[],abertos:new Set(corretor?[corretor]:[]),focalizar:corretor||''});
    if(!/^#\/admin\/corretores(?:\?|$)/.test(rota))return nova();
    const anterior=vistas.get(history.state?.diamondRede);
    if(anterior?.rota===rota)return anterior;
    const chave=novaId(),vista=nova();
    // O navegador guarda só a chave. Busca, filtros e identidade ficam nesta aba.
    history.replaceState({...history.state,diamondRede:chave},'');
    vistas.set(chave,vista);
    return vista;
  }
  function linkDiario(id){
    if(!acesso())return '';
    const href='#/comercial?aba=diario&corretor='+encodeURIComponent(id);
    const livro='<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 4h6a4 4 0 0 1 3 1.5A4 4 0 0 1 15 4h6v15h-6a4 4 0 0 0-3 1.5A4 4 0 0 0 9 19H3zM12 6v14"/></svg>';
    return '<a class="rede-diario" href="'+E(href)+'">'+livro+'Diário do corretor</a> ';
  }
  async function render(host){
    if(!host||!acesso())return;
    host.classList.add('rede-comercial');
    const sessao=STORE.getUser(),rota=location.hash;
    const vista=vistaDoRanking(sessao,rota);
    host.innerHTML=`<header class="rede-top">
      <div class="rede-titulo">
        <h2><button type="button" class="rede-alternar" aria-controls="rede-conteudo" aria-expanded="${vista.expandida}">
          <span class="rede-seta" aria-hidden="true"></span>${host.dataset.resultados ? 'Resultados da rede' : 'Rede comercial'}
        </button></h2>
        <p>${host.dataset.resultados ? 'Propostas e vendas por corretor e período.' : 'Corretores, imobiliárias e resultados por período.'}</p>
      </div>
      <div class="rede-acoes"${host.dataset.resultados?' hidden':''}>
        <button type="button" class="btn-mini" data-novo="imobiliaria">Cadastrar imobiliária</button>
        <button type="button" class="btn-lime" data-novo="corretor">Cadastrar corretor</button>
      </div>
    </header><div id="rede-conteudo"${vista.expandida?'':' hidden'}></div>`;
    const alternar=host.querySelector('.rede-alternar');
    const painel=host.querySelector('#rede-conteudo');
    let carregamento;
    async function abrir(tipoCadastro){
      if(tipoCadastro)vista.cadastroPendente=tipoCadastro;
      vista.expandida=true;
      painel.hidden=false;
      alternar.setAttribute('aria-expanded','true');
      if(!carregamento)carregamento=carregarRede(host,painel,sessao,rota,vista);
      const editar=await carregamento;
      if(editar && painel.isConnected && vista.expandida && vista.cadastroPendente){
        const tipo=vista.cadastroPendente;
        delete vista.cadastroPendente;
        editar(tipo,{});
      }
    }
    alternar.onclick=()=>{
      if(painel.hidden){abrir();return;}
      vista.expandida=false;
      delete vista.cadastroPendente;
      painel.hidden=true;
      alternar.setAttribute('aria-expanded','false');
    };
    for(const botao of host.querySelectorAll('[data-novo]')){
      botao.onclick=()=>abrir(botao.dataset.novo);
    }
    if(vista.expandida)await abrir();
  }
  async function carregarRede(host,painel,sessao,rota,vista){
    painel.innerHTML='<p role="status">Carregando a rede comercial…</p>';
    const [dir,links,propostasRemotas,unidadesRemotas,equipes]=await Promise.allSettled([
      w.ComercialStore.listar(), STORE.listEnvios(),
      carregarPaginas('listPropostas','propostas',{comoCorretor:sessao.corretorAtivo?.nome||''}),
      carregarPaginas('list','unidades'), STORE.api('getCfg')
    ]);
    if(!painel.isConnected || location.hash!==rota || !acesso() || STORE.getUser()?.usuario!==sessao.usuario || STORE.getUser()?.senhaHash!==sessao.senhaHash)return;
    if(dir.status==='rejected'){
      painel.innerHTML='<p role="alert">'+E(dir.reason?.message||'Não foi possível carregar a rede.')+'</p><button class="btn-mini">Tentar novamente</button>';
      painel.querySelector('button').onclick=()=>render(host);return;
    }
    const avisos=[];
    const reg=dir.value;
    const envios=links.status==='fulfilled'?links.value:[];
    const temPropostas=propostasRemotas.status==='fulfilled',temUnidades=unidadesRemotas.status==='fulfilled';
    if(!temPropostas)avisos.push('Propostas indisponíveis. As quantidades de propostas estão pendentes.');
    if(!temUnidades)avisos.push('Unidades indisponíveis. A quantidade de vendas está pendente.');
    if(links.status==='rejected')avisos.push('Links de propostas indisponíveis. Os envios exibidos incluem apenas confirmações manuais.');
    let contas=usuarios();
    if(equipes.status==='fulfilled' && Array.isArray(equipes.value?.usuarios))contas=equipes.value.usuarios;
    else avisos.push('Cadastro de equipes indisponível. Os vínculos de equipes usam a última consulta local.');
    const aviso=avisos.join(' ');
    const propostas=temPropostas?propostasRemotas.value:[];
    const unidades=temUnidades?unidadesRemotas.value:[];
    const ag=D.agencias(reg,contas), roster=D.pessoas(reg,contas);
    painel.innerHTML='<div class="rede-editor"></div><div class="rede-filtros"><label>Buscar corretor<input type="search" placeholder="Nome ou imobiliária"></label><label>De<input type="date"></label><label>Até<input type="date"></label><label>Ordenar por<select><option value="propostas">Propostas enviadas</option><option value="registradas">Propostas registradas</option><option value="vendas">Vendas</option></select></label></div><div class="rede-ranking"></div><details><summary>Imobiliárias ('+ag.length+')</summary><div class="rede-agencias"></div></details>';
    const ed=host.querySelector('.rede-editor'), rank=host.querySelector('.rede-ranking'), filtros=[...host.querySelectorAll('.rede-filtros input,.rede-filtros select')];
    filtros.forEach((campo,i)=>{if(vista.filtros[i]!==undefined)campo.value=vista.filtros[i];});
    const areas=host.querySelector('.rede-agencias');
    areas.innerHTML=ag.map((a,i)=>'<div>'+avatar(a)+' <span><b>'+E(a.nome)+'</b><small>'+E([a.responsavel,a.endereco].filter(Boolean).join(' · '))+'</small></span><button class="btn-mini" data-empresa="'+i+'">Editar ficha</button></div>').join('')||'<p>Nenhuma imobiliária cadastrada.</p>';
    function desenhar(){
      const [busca,de,ate,ordem]=filtros.map(f=>f.value);
      if(de&&ate&&de>ate){rank.innerHTML='<p role="alert">O início deve ser anterior ao fim do período.</p>';return;}
      const {linhas,semAtribuicao}=D.ranking({pessoas:roster,registros:reg,envios,propostas,unidades,inicio:de,fim:ate,ordem});
      const texto=val=>String(val||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      const visiveis=linhas.map((l,i)=>({...l,pos:i+1})).filter(l=>texto(l.pessoa.nome+' '+(l.pessoa.empresa||'Corretor')).includes(texto(busca)));
      const links=(itens,rota)=>itens.map(x=>'<a href="#/'+rota+'/'+encodeURIComponent(x.id)+'">Unidade '+E(x.unidade)+(x.data?' · '+E(new Date(x.data).toLocaleDateString('pt-BR')):'')+'</a>').join(' ');
      rank.innerHTML='<h3>Ranking de corretores</h3><p class="nota">Cada proposta conta uma vez, pela confirmação de envio ou pela primeira abertura do link. Vendas antigas sem data aparecem no período completo.</p>'+(aviso?'<p role="status">'+E(aviso)+' <button type="button" class="btn-mini" data-atualizar>Atualizar resultados</button></p>':'')+visiveis.map(({pessoa:p,propostas,registradas,vendas,pos})=>'<details class="rede-pessoa" data-corretor="'+E(p.id)+'"'+(vista.abertos.has(p.id)?' open':'')+'><summary><span>'+((ordem==='vendas'?temUnidades:temPropostas)?pos+'º':'—')+'</span>'+avatar(p)+'<span><b>'+E(p.nome)+'</b><small>'+E(p.empresa||'Corretor')+'</small></span><span>'+(temPropostas?registradas.length:'—')+' registradas · '+(temPropostas?propostas.length:'—')+' enviadas · '+(temUnidades?vendas.length:'—')+' vendas</span></summary><div class="rede-detalhe">'+linkDiario(p.id)+'<button class="btn-mini" data-pessoa="'+E(p.id)+'">Editar ficha</button> '+(p.instagram?'<a href="https://www.instagram.com/'+encodeURIComponent(p.instagram)+'/" target="_blank" rel="noopener">@'+E(p.instagram)+'</a>':'')+' '+E(p.telefone||'')+(registradas.length?'<p>Propostas registradas · '+links(registradas,'proposta')+'</p>':'')+(propostas.length?'<p>Propostas enviadas · '+links(propostas,'proposta')+'</p>':'')+(vendas.length?'<p>Vendas · '+links(vendas,'conexoes')+'</p>':'')+'</div></details>').join('')+(visiveis.length?'':'<p>Nenhum corretor encontrado.</p>')+(semAtribuicao?'<p class="nota">'+semAtribuicao+' registros sem vínculo inequívoco com o cadastro.</p>':'');
    }
    filtros.forEach(f=>f.oninput=()=>{vista.filtros=filtros.map(c=>c.value);desenhar();});
    rank.addEventListener('toggle',e=>{
      if(!e.target.matches('.rede-pessoa')||!rank.contains(e.target))return;
      const ficha=e.target.dataset.corretor;
      if(e.target.open)vista.abertos.add(ficha);else vista.abertos.delete(ficha);
    },true);
    rank.addEventListener('click',e=>{
      const link=e.target.closest('.rede-detalhe a[href^="#/"]');
      if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      vista.filtros=filtros.map(c=>c.value);
      const ficha=link.closest('.rede-pessoa');
      vista.abertos.add(ficha.dataset.corretor);
      vista.focalizar=ficha.dataset.corretor;
    });
    desenhar();
    if(vista.focalizar){
      const id=vista.focalizar;
      vista.focalizar='';
      const ficha=[...rank.querySelectorAll('.rede-pessoa')].find(el=>el.dataset.corretor===id);
      if(ficha){
        ficha.open=true;
        requestAnimationFrame(()=>{
          if(!ficha.isConnected||painel.hidden||location.hash!==rota)return;
          const resumo=ficha.querySelector('summary');
          resumo.focus({preventScroll:true});
          const box=resumo.getBoundingClientRect();
          if(box.top<0||box.bottom>innerHeight)resumo.scrollIntoView({block:'center'});
        });
      }else if(!roster.some(p=>p.id===id)){
        rank.insertAdjacentHTML('afterbegin','<p role="status">Este corretor não está no cadastro disponível.</p>');
      }
    }
    painel.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-atualizar')){render(host);return;}
      if(b.dataset.empresa!==undefined)editar('imobiliaria',ag[Number(b.dataset.empresa)]);
      if(b.dataset.pessoa)editar('corretor',roster.find(p=>p.id===b.dataset.pessoa));
    };
    return editar;
    function editar(tipo,orig){
      const corretor=tipo==='corretor',novo=!orig.nome;
      const campo=(nome,label,max=100)=>'<label>'+label+'<input name="'+nome+'" maxlength="'+max+'" value="'+E(orig[nome])+'"></label>';
      ed.innerHTML='<form class="rede-form"><h3>'+(novo?'Cadastrar ':'Editar ')+(corretor?'corretor':'imobiliária')+'</h3><label>Nome<input name="nome" required maxlength="100" value="'+E(orig.nome)+'"></label>'+(corretor?'<label>Vínculo<select name="equipe"><option value="">Sem imobiliária</option>'+ag.map(a=>'<option value="'+E(a.empresaUsuario)+'" '+(a.empresaUsuario===orig.empresaUsuario?'selected':'')+'>'+E(a.nome)+'</option>').join('')+'</select></label>':campo('endereco','Endereço',220)+campo('responsavel','Nome do responsável'))+campo('instagram','Instagram')+campo('telefone','Telefone',32)+'<label>Foto<input name="foto" type="file" accept="image/jpeg,image/png,image/webp"></label>'+(orig.foto?'<label><input type="checkbox" name="removerFoto"> Remover foto atual</label>':'')+'<p role="alert"></p><div><button type="submit" class="btn-lime">Salvar ficha</button> <button type="button" class="btn-mini">Cancelar</button></div></form>';
      const form=ed.querySelector('form');form.elements.nome.focus();
      form.querySelector('[type="button"]').onclick=()=>ed.replaceChildren();
      form.onsubmit=async(ev)=>{
        ev.preventDefault();const b=form.querySelector('[type="submit"]');if(b.disabled)return;b.disabled=true;
        try{
          const d=new FormData(form), nome=d.get('nome').trim();if(!nome)throw Error('Informe o nome.');
          const id=orig.id||novaId();
          const item={...orig,id,tipo,nome,instagram:D.instagram(d.get('instagram')),telefone:d.get('telefone').trim()};
          delete item.legado;
          if(corretor){
            const a=ag.find(x=>x.empresaUsuario===d.get('equipe'));
            item.empresaUsuario=a?.empresaUsuario||'';item.empresa=a?.nome||'';
            const anterior={nome:orig.nome,empresaUsuario:orig.empresaUsuario||'',empresa:orig.empresa||''};
            item.vinculos=[...(orig.vinculos||[])];
            if(orig.nome && !item.vinculos.some(v=>v.nome===anterior.nome&&v.empresaUsuario===anterior.empresaUsuario&&v.empresa===anterior.empresa))item.vinculos.push(anterior);
          }else{item.empresaUsuario=orig.empresaUsuario||'ag-'+id;item.endereco=d.get('endereco').trim();item.responsavel=d.get('responsavel').trim();}
          if(d.has('removerFoto'))item.foto='';
          if(d.get('foto')?.size)item.foto=await fotoCompacta(d.get('foto'));
          await w.ComercialStore.salvar(item);ultimaConsulta=null;
          if(painel.isConnected)await render(host);
        }catch(err){form.querySelector('[role="alert"]').textContent=err.message;}finally{b.disabled=false;}
      };
    }
  }
  w.DiamondRede={render,fotoCompacta,invalidar:()=>{ultimaConsulta=null;},listaPessoas,confirmarEnvio,preencherAutores,preencherVendas};
})(window);
