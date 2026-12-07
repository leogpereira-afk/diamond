(function (w) {
  'use strict';
  const D = w.DiamondComercialDomain;
  const abas = {diario:'Diário de bordo', agenda:'Calendário', trabalho:'Metas e demandas', retornos:'Retornos', origens:'Origem dos clientes', marketing:'Marketing', experiencia:'DOMO Experience', semana:'Resumo semanal'};
  const tipos = {contato:'Contato', evento:'Compromisso ou ação', parceiro:'Parceiro estratégico', demanda:'Demanda', meta:'Meta', origem:'Origem do cliente'};
  const estados = {contato:['A contatar','Contatado','Cancelado'], evento:['Agendado','Realizado','Cancelado'], demanda:['Aberta','Em andamento','Concluída','Cancelada']};
  const canais = ['Instagram','Google','Site','Indicação','Evento','Imobiliária','Outro'];
  const categorias = ['Café','Jantar','Visita','Treinamento','Apresentação','Reunião','Outro'];
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hoje = () => D.dia(new Date());
  function dataBR(valor) {
    if(!valor)return 'Sem data';
    const data=D.dia(valor);
    return data?data.split('-').reverse().join('/'):'Data inválida';
  }
  const simbolos = {
    book:'M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v15h-6a4 4 0 0 0-3 2 4 4 0 0 0-3-2H3z M12 6v15',
    layers:'m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
    calendar:'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M14 14h2 M8 17h2',
    target:'M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 12l8-8 M16 4h4v4',
    reply:'M9 5 3 11l6 6 M4 11h9a7 7 0 0 1 7 7v2',
    route:'M4 5h4v4H4z M16 15h4v4h-4z M6 9v4a4 4 0 0 0 4 4h6 M8 7h7a3 3 0 0 1 3 3v1',
    megaphone:'M3 9h4l11-5v15L7 14H3z M7 14l2 6h3l-2-5 M21 9v4',
    gift:'M3 9h18v4H3z M5 13v8h14v-8 M12 9v12 M12 9C4 9 5 2 8 3c2 0 4 4 4 6 0-2 2-6 4-6 3-1 4 6-4 6z',
    report:'M5 3h10l4 4v14H5z M14 3v5h5 M8 16v-2 M12 16v-5 M16 16v-3',
    contact:'M21 11a8 8 0 0 1-8 8H9l-5 3 1-5a8 8 0 0 1-2-6 9 9 0 0 1 18 0z M8 10h8 M8 14h5',
    partner:'m2 9 4-5 4 1 3-1 4 1 5 5-3 4 M2 9l5 7 2 1 M7 8l3-3 M17 8l-4-1-3 3c-1 2 1 3 3 1l1-1 5 5-5 5-6-5',
    check:'m4 12 5 5L20 6', clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
    'chevron-right':'m9 5 7 7-7 7','chevron-down':'m6 9 6 6 6-6',
    users:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0z M17 4a4 4 0 0 1 0 7 M20 20v-2a4 4 0 0 0-3-4',
    user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
    activity:'M2 12h5l3-8 4 16 3-8h5',flag:'M4 21V4c5-3 9 3 15 0v9c-6 3-10-3-15 0',
    phone:'M7 3H4c-1 0-2 2-1 5 2 7 6 11 13 13 3 1 5 0 5-1v-4l-5-2-2 3c-3-1-6-4-7-7l2-2z',
    mail:'M3 5h18v14H3z M3 6l9 7 9-7',
    refresh:'M20 9a8 8 0 0 0-14-3L3 9 M3 4v5h5 M4 15a8 8 0 0 0 14 3l3-3 M16 15h5v5',
    filters:'M3 6h6m4 0h8 M3 12h11m4 0h3 M3 18h3m4 0h11 M9 3v6m5 0v6m-8 0v6',
    menu:'M3 6h18 M3 12h18 M3 18h18', chart:'M3 3v17h18 M7 15v-4 M12 15V7 M17 15v-6',
    plus:'M12 4v16 M4 12h16',close:'m6 6 12 12M18 6 6 18',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z M15 15l6 6',
    award:'M18 9a6 6 0 1 1-12 0 6 6 0 0 1 12 0z M8 14l-1 7 5-3 5 3-1-7',
    trash:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
    upload:'M12 16V3 M7 8l5-5 5 5 M4 16v5h16v-5',pencil:'m4 16 12-12 4 4L8 20l-5 1z M14 6l4 4',
    ticket:'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z M15 7v2m0 2v2m0 2v2',
    star:'m12 3 3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'
  };
  function icone(nome,tamanho=18) {
    return '<svg class="gc-icon" aria-hidden="true" focusable="false" width="'+tamanho+'" height="'+tamanho+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+(simbolos[nome]||simbolos.activity)+'"/></svg>';
  }
  const iconeTipo = {contato:'contact',evento:'calendar',parceiro:'partner',demanda:'flag',meta:'target',origem:'route'};
  const iconeAba = {diario:'book',agenda:'calendar',trabalho:'target',retornos:'reply',origens:'route',marketing:'megaphone',experiencia:'gift',semana:'report'};
  function navegacao(aba) {
    const link = k => '<a href="#/comercial?aba='+k+'" '+(k===aba?'aria-current="page"':'')+'>'+icone(iconeAba[k])+'<span>'+abas[k]+'</span></a>';
    return '<aside class="gc-side"><div class="gc-side-head"><span class="gc-brand-icon">'+icone('layers',21)+'</span><strong>Gestão comercial</strong><button type="button" class="gc-menu-toggle" aria-expanded="false" aria-controls="gc-modulos">Módulos '+icone('chevron-down',16)+'</button></div>'+
      '<nav id="gc-modulos" aria-label="Módulos comerciais"><div class="gc-nav-group"><span>Operação</span>'+['diario','agenda','trabalho','retornos'].map(link).join('')+
      '</div><div class="gc-nav-group"><span>Desempenho</span>'+['origens','marketing','experiencia','semana'].map(link).join('')+'</div></nav></aside>';
  }
  const dataDoPainel = new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'America/Sao_Paulo'});
  function cabecalho(aba) {
    return '<header class="gc-head"><div class="gc-head-main"><div class="gc-head-date">'+icone('calendar',14)+esc(dataDoPainel.format(new Date()))+'</div><h1>'+abas[aba]+'</h1></div>'+
      '<button type="button" data-atualizar aria-label="Atualizar">'+icone('refresh',16)+'<span>Atualizar</span></button>'+
      (aba==='diario'?'<div class="gc-head-actions"></div>':'')+'</header>';
  }
  const opt = (k,v,atual) => `<option value="${esc(k)}" ${k===atual?'selected':''}>${esc(v)}</option>`;
  const rotulo = (s,html) => '<label>'+esc(s)+html+'</label>';
  const select = (k,val,itens,obrig=false) => `<select name="${k}" ${obrig?'required':''}>${itens.map(p=>opt(...p,val)).join('')}</select>`;
  const input = (k,val,t='text',attrs='') => `<input type="${t}" name="${k}" value="${esc(val)}" ${attrs}>`;
  const pares = x => x.map(k=>[k,k]);
  const pessoas = x => x.map(p=>[p.id,p.nome+(p.empresa?' · '+p.empresa:'')]);
  const novo = (k,txt) => `<button type="button" class="gc-action" data-novo="${k}">${icone(iconeTipo[k])}${esc(txt||'Adicionar '+tipos[k].toLowerCase())}</button>`;
  const vazio = s => '<p class="gc-empty">'+esc(s)+'</p>';
  let geracao = 0;

  function linha(r,corretores) {
    const corretor=corretores.find(p=>p.id===r.corretorId)?.nome||r.corretorNome;
    const info=[r.estado||tipos[r.tipo],r.hora,r.responsavel,corretor].filter(Boolean).join(' · ');
    return `<button class="gc-row" data-editar="${esc(r.id)}"><span><strong>${esc(r.titulo)}</strong><small>${esc(info)}</small></span><time>${esc(dataBR(r.data))}</time></button>`;
  }
  function lista(arr,ctx) {
    return arr.length?arr.map(r=>linha(r,ctx.corretores)).join(''):vazio('Nenhum registro neste recorte.');
  }
  const dataDoHistorico = new Intl.DateTimeFormat('pt-BR', {
    day:'numeric', month:'long', year:'numeric', weekday:'long', timeZone:'UTC'
  });
  const tonsDoEstado = new Map([
    ['Contatado','concluido'], ['Realizado','concluido'], ['Agendado','agenda'],
    ['A contatar','pendente'], ['Cancelado','neutro']
  ]);
  function historicoDiario(registros,ctx) {
    const corretores = new Map(ctx.corretores.map(p=>[p.id,p.nome]));
    const dias = new Map();
    for (const r of registros) {
      const dia = D.dia(r.data);
      if (!dias.has(dia)) dias.set(dia,[]);
      dias.get(dia).push(r);
    }
    const linhaDoDia = r => {
      const simbolo = {contato:'contact',evento:'calendar',parceiro:'partner'}[r.tipo];
      const status = r.estado || tipos[r.tipo];
      const tom = tonsDoEstado.get(r.estado) || (r.tipo==='parceiro'?'parceria':'neutro');
      const detalhe = [r.responsavel, corretores.get(r.corretorId) || r.corretorNome || r.organizacao].filter(Boolean).join(' · ');
      return `<li><button type="button" class="gc-row gc-historico-linha" data-editar="${esc(r.id)}">
        <span class="gc-historico-simbolo gc-historico-${esc(r.tipo)}" aria-hidden="true">${icone(simbolo,18)}</span>
        <span class="gc-historico-assunto"><strong>${esc(r.titulo)}</strong>${detalhe?`<small>${esc(detalhe)}</small>`:''}</span>
        <span class="gc-historico-info">${r.hora?`<time>${icone('clock',13)}${esc(r.hora)}</time>`:''}
          <span class="gc-historico-estado" data-tom="${tom}">${esc(status)}</span></span>
        <span class="gc-historico-abrir" aria-hidden="true">${icone('chevron-right',15)}</span>
      </button></li>`;
    };
    const grupos = Array.from(dias, ([dia,itens]) => {
      const data = new Date(dia+'T12:00:00Z');
      const rotuloData = Number.isNaN(data.getTime()) ? 'Sem data válida' : dataDoHistorico.format(data);
      return `<li class="gc-historico-dia"><h3>${esc(rotuloData)}</h3>
        <ul>${itens.map(linhaDoDia).join('')}</ul></li>`;
    }).join('');
    return `<section class="gc-historico" aria-labelledby="gc-historico-titulo">
      <header><h2 id="gc-historico-titulo">Histórico da equipe</h2><span class="gc-historico-contagem">${registros.length} ${registros.length===1?'registro':'registros'}</span></header>
      ${grupos?`<ol>${grupos}</ol>`:'<p class="gc-historico-vazio">Nenhum registro para os filtros selecionados.</p>'}
    </section>`;
  }
  function ordenar(arr) {
    return [...arr].sort((a,b)=>(a.data||'').localeCompare(b.data||'') || (a.hora||'').localeCompare(b.hora||'') || String(a.titulo).localeCompare(String(b.titulo),'pt-BR'));
  }
  const botaoDia = s => '<button type="button" data-passo="'+s+'">'+(s<0?'Anterior':'Próximo')+'</button>';
  function formulario(ctx,tipo,atual={},prefill={},disparador=document.activeElement) {
    if(!ctx.ativo())return;
    const novoRegistro=!atual.id, r={...prefill,...atual}, id=r.id||crypto.randomUUID();
    const modal=document.createElement('dialog');
    const chave='gc-form-'+crypto.randomUUID(), idTitulo=chave+'-titulo';
    modal.className='gc-dialog gc-form-dialog';
    modal.setAttribute('aria-labelledby',idTitulo);
    const host=ctx.el.closest('.gc')?.parentElement;
    const rota=location.hash;
    const chaveDoDisparador=['data-novo','data-editar','data-contatar','data-dia'].find(k=>disparador?.hasAttribute(k));
    const seletorDoDisparador=chaveDoDisparador?'['+chaveDoDisparador+'="'+CSS.escape(disparador.getAttribute(chaveDoDisparador))+'"]':'';
    function devolverFoco() {
      if(!host?.isConnected || location.hash!==rota || host.querySelector('dialog[open]'))return;
      if(disparador?.isConnected && host.contains(disparador)){disparador.focus({preventScroll:true});return;}
      const candidatos=seletorDoDisparador?Array.from(host.querySelectorAll(seletorDoDisparador)):[];
      const visivel=candidatos.find(b=>b.getClientRects().length);
      (visivel||host.querySelector('[aria-current="page"]'))?.focus({preventScroll:true});
    }
    const parceiros=ctx.registros.filter(x=>x.tipo==='parceiro');
    const usuarios=ctx.usuarios.map(u=>u.nome||u.usuario);
    const resp=r.responsavel||ctx.responsavel;
    const campo=(label,k,val,t='text',attrs='')=>rotulo(label,input(k,val,t,attrs));
    const identificacao=campo(tipo==='parceiro'?'Nome do parceiro':'Título','titulo',r.titulo,'text','required maxlength="150" autofocus');
    const listaDonos=chave+'-responsaveis';
    const dono=rotulo('Responsável',input('responsavel',resp,'text','required maxlength="120" list="'+listaDonos+'"')+'<datalist id="'+listaDonos+'">'+[...new Set(usuarios)].map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>');
    const dia=campo(tipo==='demanda'?'Prazo':tipo==='meta'?'Fim do período':'Data','data',r.data||ctx.data,'date','required');
    const estado=estados[tipo]?rotulo('Situação',select('estado',r.estado||estados[tipo][0],pares(estados[tipo]))):'';
    const opcoesCorretores=pessoas(ctx.corretores);
    if(r.corretorId&&!opcoesCorretores.some(([id])=>id===r.corretorId))opcoesCorretores.push([r.corretorId,r.corretorNome||'Corretor de cadastro anterior']);
    const corretor=rotulo('Corretor',select('corretorId',r.corretorId,[['','Selecionar corretor'],...opcoesCorretores],tipo==='contato'));
    const vinculo=rotulo('Parceiro',select('parceiroId',r.parceiroId,[['','Sem vínculo'],...parceiros.map(p=>[p.id,p.titulo])]));
    const secao=(titulo,campos)=>'<fieldset class="gc-form-secao"><legend>'+titulo+'</legend><div class="gc-fields">'+campos.join('')+'</div></fieldset>';
    const secoes=[];
    if(tipo==='contato'){
      secoes.push(secao('Contato comercial',[identificacao,corretor,dono]),secao('Acompanhamento',[dia,estado,rotulo('Canal',select('canal',r.canal,pares(['Telefone','WhatsApp','Presencial','E-mail','Instagram','Outro']))),campo('Próximo retorno','proximo',r.proximo,'date'),'<label class="gc-form-switch"><span>Retorno concluído</span><input type="checkbox" role="switch" name="retornoFeito" '+(r.retornoFeito?'checked':'')+'></label>']));
    }
    if(tipo==='evento'){
      const contatos=new Map([...pessoas(ctx.corretores),...parceiros.map(p=>[p.id,p.titulo])]);
      const selecionados=new Set((r.participantes||[]).filter(Boolean));
      for(const escolhido of selecionados)if(!contatos.has(escolhido))contatos.set(escolhido,'Participante de cadastro anterior');
      const opcoes=Array.from(contatos,([valor,nome])=>'<label class="gc-form-pessoa"><input type="checkbox" name="participantes" value="'+esc(valor)+'" '+(selecionados.has(valor)?'checked':'')+'><span>'+esc(nome)+'</span></label>');
      const participantes='<details class="gc-form-participantes"><summary>'+icone('users',17)+'<span>Participantes</span><b data-total-participantes>'+selecionados.size+'</b>'+icone('chevron-right',16)+'</summary><div class="gc-form-rede">'+(opcoes.length?'<p>Marque quem vai participar e confirme as presenças ao realizar a ação.</p>'+(opcoes.length>8?'<input type="search" data-busca-pessoa aria-label="Buscar participante" placeholder="Buscar participante">':'')+'<div class="gc-form-pessoas">'+opcoes.join('')+'</div><p data-busca-vazia hidden>Nenhum participante encontrado.</p>':'<p>Nenhum corretor ou parceiro cadastrado.</p>')+'</div></details>';
      secoes.push(secao('Compromisso',[identificacao,rotulo('Atividade',select('categoria',r.categoria,pares(categorias))),dono]),secao('Agenda e participantes',[dia,estado,campo('Início','hora',r.hora,'time'),campo('Término','fimHora',r.fimHora,'time'),campo('Local','local',r.local,'text','maxlength="180"'),vinculo,campo('Data de realização','realizadoEm',r.realizadoEm,'date'),participantes]));
    }
    if(tipo==='parceiro')secoes.push(secao('Dados do parceiro',[identificacao,campo('Organização','organizacao',r.organizacao,'text','maxlength="150"'),campo('Contato','contato',r.contato,'text','maxlength="160"')]),secao('Acompanhamento',[dono,dia]));
    if(tipo==='demanda')secoes.push(secao('Demanda',[identificacao,dono,dia]),secao('Acompanhamento',[rotulo('Prioridade',select('prioridade',r.prioridade||'Normal',pares(['Normal','Alta','Baixa']))),estado,vinculo]));
    if(tipo==='meta')secoes.push(secao('Meta comercial',[identificacao,dono,rotulo('Indicador',select('indicador',r.indicador,pares(['Corretores contatados','Ações realizadas','Novos parceiros','Demandas concluídas'])))]),secao('Período e objetivo',[campo('Início do período','inicio',r.inicio||ctx.data,'date','required'),dia,campo('Quantidade desejada','alvo',r.alvo,'number','required min="1" max="100000" step="1"')]));
    if(tipo==='origem')secoes.push(secao('Atribuição',[rotulo('Cliente',select('leadId',r.leadId,[['','Escolher cliente'],...ctx.leads.map(l=>[l.id,l.cliente])],true)),rotulo('Origem',select('canal',r.canal,pares(canais))),rotulo('Campanha',select('campanhaId',r.campanhaId,[['','Sem campanha'],...ctx.registros.filter(x=>x.tipo==='campanha').map(x=>[x.id,x.titulo])]))]));
    const origemDoEvento=tipo==='evento' && r.contatoId?ctx.registros.find(item=>item.id===r.contatoId && item.tipo==='contato'):null;
    const acoesDoContato=tipo==='contato' && atual.id?ordenar(ctx.registros.filter(item=>item.tipo==='evento' && item.contatoId===atual.id)):[];
    function vinculos(resumo,simbolo,itens) {
      const linhas=itens.map(item=>{
        const corretor=ctx.corretores.find(p=>p.id===item.corretorId)?.nome||item.corretorNome;
        const dados=[item.data?dataBR(item.data):'',item.hora,item.estado,item.responsavel,corretor].filter(Boolean);
        return '<li><strong>'+esc(item.titulo)+'</strong><small>'+esc(dados.join(' · '))+'</small></li>';
      });
      return '<details class="gc-form-vinculos"><summary>'+icone(simbolo,16)+'<span>'+resumo+'</span>'+icone('chevron-right',15)+'</summary><ul>'+linhas.join('')+'</ul></details>';
    }
    const relacionados=origemDoEvento?vinculos('Ver contato de origem','contact',[origemDoEvento]):
      acoesDoContato.length?vinculos('Ações vinculadas ('+acoesDoContato.length+')','calendar',acoesDoContato):'';
    const [simbolo,criar,editar]={
      contato:['contact','Registrar contato','Editar contato'], evento:['calendar','Agendar ação','Editar compromisso'],
      parceiro:['partner','Novo parceiro','Editar parceiro'], demanda:['activity','Nova demanda','Editar demanda'],
      meta:['flag','Nova meta','Editar meta'], origem:['users','Vincular origem','Editar origem']
    }[tipo];
    const nota=rotulo('Observações','<textarea name="observacoes" rows="2" maxlength="1500">'+esc(r.observacoes)+'</textarea>');
    modal.innerHTML='<form><header class="gc-form-cabecalho"><span class="gc-form-marca" aria-hidden="true">'+icone(simbolo,23)+'</span><h2 id="'+idTitulo+'">'+(novoRegistro?criar:editar)+'</h2><button type="button" class="gc-form-fechar" data-fechar aria-label="Fechar">×</button></header>'+
      '<div class="gc-form-scroll">'+relacionados+secoes.join('')+'<div class="gc-form-nota">'+nota+'</div></div>'+
      '<div class="gc-form-rodape"><p data-erro role="alert"></p><div class="gc-form-conflito" hidden><p role="alert">Esse responsável já tem um compromisso neste horário.</p><div><button data-revisar type="button">Revisar horário</button><button data-confirmar type="button">Salvar mesmo assim</button></div></div><footer>'+
      (tipo==='contato'&&!novoRegistro?'<button type="button" class="gc-form-planejar" data-planejar>'+icone('calendar',16)+'Agendar ação ligada ao contato</button>':'')+
      '<button type="button" data-fechar>Cancelar</button><button class="gc-primary" type="submit">'+icone('check',17)+'Salvar</button></footer></div></form>';
    ctx.el.appendChild(modal);
    modal.onclose=()=>{modal.remove();devolverFoco();};
    modal.querySelectorAll('[data-fechar]').forEach(b=>b.onclick=()=>modal.close());
    const planejar=modal.querySelector('[data-planejar]');
    if(planejar)planejar.onclick=()=>{
      modal.close();
      formulario(ctx,'evento',{}, {contatoId:r.id,responsavel:r.responsavel,data:r.proximo||ctx.data,participantes:[r.corretorId]},disparador);
    };
    modal.showModal();
    const form=modal.querySelector('form'), msg=form.querySelector('[data-erro]');
    const listaParticipantes=form.querySelector('.gc-form-participantes');
    if(listaParticipantes){
      listaParticipantes.onchange=()=>{listaParticipantes.querySelector('[data-total-participantes]').textContent=listaParticipantes.querySelectorAll('[name=participantes]:checked').length;};
      const busca=listaParticipantes.querySelector('[data-busca-pessoa]');
      if(busca)busca.oninput=()=>{
        const normalizar=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
        const termo=normalizar(busca.value);
        const opcoes=listaParticipantes.querySelectorAll('.gc-form-pessoa');
        for(const opcao of opcoes)opcao.hidden=!normalizar(opcao.textContent).includes(termo);
        listaParticipantes.querySelector('[data-busca-vazia]').hidden=!!listaParticipantes.querySelector('.gc-form-pessoa:not([hidden])');
      };
    }
    let confirmouConflito=false;
    const conflito=form.querySelector('.gc-form-conflito');
    const revisar=form.querySelector('[data-revisar]');
    revisar.onclick=()=>{conflito.hidden=true;form.elements.hora?.focus();};
    form.querySelector('[data-confirmar]').onclick=()=>{confirmouConflito=true;conflito.hidden=true;form.requestSubmit();confirmouConflito=false;};
    form.oninput=form.onchange=()=>{msg.textContent='';conflito.hidden=true;};
    form.onsubmit=async e=>{
      e.preventDefault();
      const btn=form.querySelector('[type=submit]');
      if(btn.disabled)return;
      const fd=new FormData(form), obj={...atual,...prefill,...Object.fromEntries(fd),id,tipo};
      for(const [k,v] of Object.entries(obj))if(typeof v==='string')obj[k]=v.trim();
      if(tipo==='evento'){
        obj.participantes=fd.getAll('participantes');
        if(obj.fimHora && (!obj.hora||obj.fimHora<=obj.hora)){msg.textContent='O término precisa ser posterior ao início.';return;}
        if(obj.estado==='Realizado'){
          obj.realizadoEm ||= hoje();
          if(obj.realizadoEm>hoje()){msg.textContent='Confira a data de realização.';return;}
        }else obj.realizadoEm='';
        if(!confirmouConflito && D.conflito(ctx.registros,obj)){conflito.hidden=false;revisar.focus();return;}
      }
      if(tipo==='meta'){
        obj.alvo=Number(obj.alvo);
        if(obj.inicio>obj.data){msg.textContent='O fim precisa ser igual ou posterior ao início.';return;}
      }
      if(tipo==='contato'){
        obj.corretorNome=ctx.corretores.find(p=>p.id===obj.corretorId)?.nome||atual.corretorNome||'';
        obj.retornoFeito=fd.has('retornoFeito');
        if(obj.proximo && obj.proximo<obj.data){msg.textContent='O retorno precisa ocorrer a partir da data de contato.';return;}
      }
      if(tipo==='demanda' && obj.estado==='Concluída')obj.concluidaEm=atual.concluidaEm||hoje();
      if(tipo==='demanda' && obj.estado!=='Concluída')delete obj.concluidaEm;
      if(tipo==='origem'){
        const anterior=ctx.registros.find(x=>x.tipo==='origem' && x.leadId===obj.leadId);
        obj.id='origem-'+obj.leadId;
        if(anterior)obj._versao=anterior._versao;
        obj.titulo=ctx.leads.find(l=>l.id===obj.leadId)?.cliente||'Cliente';
      }
      btn.disabled=true;
      try {
        await w.ComercialStore.salvar(obj);
        if(!ctx.ativo())return;
        modal.close(); ctx.avisar('Registro salvo.'); await ctx.recarregar(); devolverFoco();
      } catch(err) { msg.textContent=err.message; } finally {btn.disabled=false;}
    };
  }
  function filtros(ctx) {
    const responsaveis=[...new Set(ctx.registros.map(r=>r.responsavel).filter(Boolean))].sort();
    const empresas=new Map(ctx.corretores.filter(p=>p.empresaUsuario).map(p=>[p.empresaUsuario,p.empresa||p.empresaUsuario]));
    const parceiros=ctx.registros.filter(r=>r.tipo==='parceiro');
    const filtroCorretor=ctx.corretores.find(p=>p.id===ctx.cor);
    const selecoes=[ctx.dono,filtroCorretor?.nome,empresas.get(ctx.empresa),parceiros.find(r=>r.id===ctx.parceiro)?.titulo].filter(Boolean);
    const campos=[
      rotulo('De',input('de',ctx.de,'date','required')),rotulo('Até',input('ate',ctx.ate,'date','required')),
      rotulo('Responsável',select('dono',ctx.dono,[['','Toda a equipe'],...pares(responsaveis)])),
      rotulo('Corretor',select('cor',ctx.cor,[['','Todos'],...pessoas(ctx.corretores)])),
      rotulo('Imobiliária',select('empresa',ctx.empresa,[['','Todas'],...empresas])),
      rotulo('Parceiro',select('parceiro',ctx.parceiro,[['','Todos'],...parceiros.map(r=>[r.id,r.titulo])]))
    ];
    const periodo=dataBR(ctx.de)+' a '+dataBR(ctx.ate);
    return '<details class="gc-filtros gc-toolbar" '+(ctx.filtrosAbertos?'open':'')+'><summary>'+
      '<span class="gc-filtrar">'+icone('filters',17)+'Filtros</span><span class="gc-periodo">'+icone('calendar',15)+periodo+'</span>'+
      '<span class="gc-escopo">'+icone('users',15)+esc(selecoes.join(' · ')||'Toda a equipe')+'</span>'+icone('chevron-down',15)+'</summary>'+
      '<div class="gc-campos-filtro">'+campos.join('')+'</div></details>'+
      (filtroCorretor?'<div class="gc-vinculo">'+icone('user',16)+'<b>'+esc(filtroCorretor.nome)+'</b><a href="#/admin/corretores?corretor='+encodeURIComponent(filtroCorretor.id)+'">Ver ficha do corretor '+icone('chevron-right',14)+'</a></div>':'');
  }
  function proximoPasso(dados) {
    const hojeLocal=hoje();
    const contatos=ordenar(dados.aContatar);
    const eventos=ordenar(dados.agendadas.filter(r=>r.data>=hojeLocal));
    const contatoVencido=contatos.find(r=>r.data<=hojeLocal);
    const proximo=contatoVencido||ordenar([contatos[0],eventos[0]].filter(Boolean))[0];
    if(!proximo)return '';
    const contato=proximo.tipo==='contato';
    const quando=proximo.data===hojeLocal?'Hoje':dataBR(proximo.data);
    const chamada=contato?(proximo.data<hojeLocal?'Contato pendente':'Próximo contato'):(proximo.data===hojeLocal?'Ação de hoje':'Próxima ação');
    return '<button type="button" class="gc-proximo" data-editar="'+esc(proximo.id)+'">'+
      '<span class="gc-proximo-icon">'+icone(contato?'phone':'calendar',18)+'</span><span class="gc-proximo-texto"><small>'+chamada+'</small><strong>'+esc(proximo.titulo)+'</strong></span>'+
      '<span class="gc-proximo-data">'+esc([quando,proximo.hora].filter(Boolean).join(' · '))+'</span>'+icone('chevron-right',16)+'</button>';
  }
  function filtroDono(r,ctx){return !ctx.dono||r.responsavel===ctx.dono;}
  function diario(ctx) {
    const ids=ctx.corretores.filter(p=>(!ctx.cor||p.id===ctx.cor)&&(!ctx.empresa||p.empresaUsuario===ctx.empresa)).map(p=>p.id);
    const base=ctx.registros.filter(r=>filtroDono(r,ctx)&&(!(ctx.cor||ctx.empresa)||ids.includes(r.corretorId)||r.participantes?.some(id=>ids.includes(id)))&&(!ctx.parceiro||r.parceiroId===ctx.parceiro||r.participantes?.includes(ctx.parceiro)||r.id===ctx.parceiro));
    const dados=D.indicadores(base,ctx.de,ctx.ate,hoje(),ctx.corretores);
    const programados=new Set(dados.aContatar.map(r=>r.corretorId));
    const orientados=new Set(dados.contatados.map(p=>p.id));
    const semContato=ctx.corretores.filter(p=>ids.includes(p.id)&&!orientados.has(p.id)&&!programados.has(p.id));
    const fila=lista(dados.aContatar,ctx)+(!ctx.dono&&!ctx.parceiro&&semContato.length?
      '<details><summary>Sem contato ou agendamento no período ('+semContato.length+')</summary>'+
      semContato.map(p=>'<button class="gc-row" data-contatar="'+esc(p.id)+'"><span>'+esc(p.nome)+'<small>'+esc(p.empresa||'Corretor')+'</small></span><span>Agendar</span></button>').join('')+'</details>':'');
    const cards=[
      ['contact','contatados','Corretores contatados',dados.contatados.length,dados.contatados.map(p=>esc(p.nome)).join('<br>')],
      ['phone','fila','Corretores a contatar',programados.size,fila],
      ['calendar','agendadas','Ações agendadas',dados.agendadas.length,lista(dados.agendadas,ctx)],
      ['check','realizadas','Ações realizadas',dados.realizadas.length,lista(dados.realizadas,ctx)],
      ['partner','parceiros','Novos parceiros estratégicos',dados.parceiros.length,lista(dados.parceiros,ctx)]
    ];
    const registros=base.filter(r=>['contato','evento','parceiro'].includes(r.tipo)&&D.entre(r.data,ctx.de,ctx.ate));
    const botoes=cards.map(([simbolo,id,titulo,n])=>
      '<button type="button" class="gc-indicador" data-indicador="'+id+'" aria-expanded="false" aria-controls="gc-recorte-'+id+'">'+
      '<span class="gc-indicador-topo"><span class="gc-indicador-icon">'+icone(simbolo,19)+'</span>'+icone('chevron-down',14)+'</span>'+
      '<b>'+n+'</b><span class="gc-indicador-nome">'+titulo+'</span></button>').join('');
    const detalhes=cards.map(([,id,titulo,,conteudo])=>'<section class="gc-recorte" id="gc-recorte-'+id+'" aria-label="'+titulo+'" hidden>'+
      '<header><h3>'+titulo+'</h3><button type="button" data-fechar-indicador="'+id+'" aria-label="Fechar detalhes">'+icone('close',16)+'</button></header>'+
      (conteudo||vazio('Nenhum corretor no período.'))+'</section>').join('');
    ctx.el.innerHTML=filtros(ctx)+'<section class="gc-painel-indicadores" aria-label="Indicadores do período">'+
      '<div class="gc-metrics">'+botoes+'</div>'+detalhes+'</section>'+proximoPasso(dados)+historicoDiario(ordenar(registros).reverse(),ctx);
  }
  function calendario(ctx) {
    const [de,ate]=D.periodo(ctx.data,ctx.modo), regs=ctx.registros.filter(r=>['evento','demanda','contato'].includes(r.tipo)&&r.estado!=='Cancelado'&&filtroDono(r,ctx));
    let html='<div class="gc-toolbar">'+rotulo('Visualização',select('modo',ctx.modo,[['dia','Dia'],['semana','Semana'],['mes','Mês']]))+rotulo('Data',input('data',ctx.data,'date'))+botaoDia(-1)+'<button type="button" data-hoje>Hoje</button>'+botaoDia(1)+novo('evento','Novo compromisso')+'</div>';
    html+='<div class="gc-cal '+ctx.modo+'">';
    if(ctx.modo==='mes'){
      const deslocamento=(new Date(de+'T12:00:00Z').getUTCDay()+6)%7;
      html+=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(k=>'<span class="gc-weekday" aria-hidden="true">'+k+'</span>').join('');
      html+='<span class="gc-spacer" aria-hidden="true"></span>'.repeat(deslocamento);
    }
    for(let d=de;d<=ate;d=D.andar(d,1)){
      const itens=ordenar(regs.filter(r=>r.data===d));
      const titulo=new Date(d+'T12:00:00Z').toLocaleDateString('pt-BR',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
      html+='<section><button class="gc-day" data-dia="'+d+'">'+esc(titulo)+'</button>'+itens.map(r=>'<button data-editar="'+esc(r.id)+'">'+esc([r.hora,r.titulo].filter(Boolean).join(' · '))+'</button>').join('')+'</section>';
    }
    ctx.el.innerHTML=html+'</div>';
  }
  function progresso(meta,regs) {
    const recorte=regs.filter(r=>r.responsavel===meta.responsavel);
    const dentro=d=>D.entre(d,meta.inicio,meta.data);
    switch(meta.indicador){
      case 'Corretores contatados':return new Set(recorte.filter(r=>r.tipo==='contato'&&r.estado==='Contatado'&&dentro(r.data)).map(r=>r.corretorId)).size;
      case 'Ações realizadas':return recorte.filter(r=>r.tipo==='evento'&&r.estado==='Realizado'&&dentro(r.realizadoEm||r.data)).length;
      case 'Novos parceiros':return recorte.filter(r=>r.tipo==='parceiro'&&dentro(r.data)).length;
      case 'Demandas concluídas':return recorte.filter(r=>r.tipo==='demanda'&&r.estado==='Concluída'&&dentro(r.concluidaEm)).length;
      default:return 0;
    }
  }
  function trabalho(ctx) {
    const metas=ctx.registros.filter(r=>r.tipo==='meta'), demandas=ctx.registros.filter(r=>r.tipo==='demanda');
    ctx.el.innerHTML='<div class="gc-toolbar">'+novo('meta','Nova meta')+novo('demanda','Nova demanda')+'</div><h2>Metas por responsável</h2>'+ (metas.map(m=>'<article class="gc-goal">'+linha(m,ctx.corretores)+'<span>'+esc(m.indicador)+' · '+progresso(m,ctx.registros)+' de '+esc(m.alvo)+'</span><progress value="'+progresso(m,ctx.registros)+'" max="'+esc(m.alvo)+'"></progress></article>').join('')||vazio('Nenhuma meta cadastrada.'))+'<h2>Demandas</h2>'+lista(ordenar(demandas),ctx);
  }
  function retornos(ctx) {
    const fila=D.retornos(ctx.registros,ctx.leads,ctx.envios), dia=hoje();
    ctx.el.innerHTML='<h2>Fila de retornos</h2>'+[['Atrasados',r=>r.data&&r.data<dia],['Para hoje',r=>r.data===dia],['Próximos',r=>r.data>dia],['Sem prazo',r=>!r.data]].map(([nome,ok])=>{
      const arr=fila.filter(ok);
      return '<details class="gc-group" open><summary>'+nome+' · '+arr.length+'</summary>'+ (arr.map(r=>{
        const corpo='<span><strong>'+esc(r.titulo)+'</strong><small>'+esc([r.tipo,r.responsavel].filter(Boolean).join(' · '))+'</small></span><time>'+dataBR(r.data)+'</time>';
        return r.url?'<a class="gc-row" href="'+esc(r.url)+'">'+corpo+'</a>':'<button class="gc-row" data-editar="'+esc(r.id)+'">'+corpo+'</button>';
      }).join('')||vazio('Nenhum retorno.'))+'</details>';
    }).join('');
  }
  function origem(ctx) {
    const lista=D.origens(ctx.leads,ctx.propostas,ctx.unidades,ctx.registros,ctx.confirmados);
    ctx.el.innerHTML='<div class="gc-toolbar">'+novo('origem','Vincular origem ou campanha')+'</div><h2>Do primeiro contato à venda</h2><table><thead><tr><th>Canal</th><th>Clientes</th><th>Propostas enviadas</th><th>Unidades vendidas</th></tr></thead><tbody>'+lista.map(l=>'<tr><th>'+esc(l.canal)+'</th><td>'+l.leads+'</td><td>'+l.propostas+'</td><td>'+l.vendas+'</td></tr>').join('')+'</tbody></table>'+ (lista.length?'':vazio('Nenhum cliente, envio ou venda registrado.'));
  }
  function semanal(ctx) {
    const [ini,fim]=D.periodo(ctx.data,'semana');
    const m=D.indicadores(ctx.registros,ini,fim,hoje(),ctx.corretores);
    const vendas=ctx.unidades.filter(u=>u.status==='Vendido' && D.entre(D.dia(u.vendidoEm),ini,fim));
    const itens=[['Corretores contatados',m.contatados.length],['Ações realizadas',m.realizadas.length],['Novos parceiros',m.parceiros.length],['Propostas enviadas',[...ctx.confirmados.values()].filter(d=>D.entre(D.dia(d),ini,fim)).length],['Unidades vendidas com data confirmada',vendas.length]];
    ctx.el.innerHTML='<div class="gc-toolbar">'+rotulo('Semana de',input('data',ctx.data,'date'))+botaoDia(-1)+botaoDia(1)+'</div><h2>'+dataBR(ini)+' a '+dataBR(fim)+'</h2><dl class="gc-summary">'+itens.map(([n,v])=>'<div><dt>'+n+'</dt><dd>'+v+'</dd></div>').join('')+'</dl><h2>Compromissos da semana</h2>'+lista(ordenar([...m.agendadas,...m.realizadas]),ctx)+'<h2>Demandas com prazo na semana</h2>'+lista(ordenar(ctx.registros.filter(r=>r.tipo==='demanda'&&D.entre(r.data,ini,fim))),ctx);
  }
  async function todasPropostas() {
    const propostas=[], cursores=new Set();let after=null;
    do {
      const r=await STORE.api('listPropostas',{after,comoCorretor:STORE.getUser()?.corretorAtivo?.nome||''});
      if(!Array.isArray(r.propostas))throw Error('Resposta de propostas incompleta.');
      propostas.push(...r.propostas);after=r.nextAfter||null;
      if(after&&cursores.has(after))throw Error('A consulta de propostas não avançou.');
      cursores.add(after);
    }while(after);
    return propostas;
  }
  async function render(host,avisar,preferencias={}) {
    const seq=++geracao, rota=location.hash;
    const ativo=()=>seq===geracao && host.isConnected && location.hash===rota && w.ComercialStore.podeAcessar();
    if(!ativo())return;
    const params=new URLSearchParams(rota.split('?')[1]||'');
    const key=params.get('aba');
    const aba=Object.hasOwn(abas,key)?key:'diario';
    host.innerHTML='<section class="gc" data-aba="'+aba+'" aria-label="Gestão comercial">'+navegacao(aba)+'<div class="gc-work">'+cabecalho(aba)+'<div class="gc-body"><p role="status">Consultando registros da equipe…</p></div></div></section>';
    const menu=host.querySelector('.gc-menu-toggle');
    menu.onclick=()=>menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded')!=='true'));
    const el=host.querySelector('.gc-body');
    const camposFiltro=['data','modo','de','ate','dono','cor','empresa','parceiro','filtrosAbertos'];
    const recarregar=()=>ativo()?render(host,avisar,Object.fromEntries(camposFiltro.map(k=>[k,ctx[k]]))):undefined;
    host.querySelector('[data-atualizar]').onclick=recarregar;
    const ctx={icone,el,ativo,recarregar,avisar,carregarPropostas:todasPropostas,empresa:'',parceiro:'',data:hoje(),modo:'semana',dono:'',cor:'',responsavel:STORE.getUser()?.corretorAtivo?.nome||STORE.getUser()?.nome||''};
    [ctx.de,ctx.ate]=D.periodo(ctx.data,'mes');
    const donoDaVista=[STORE.getUser()?.usuario,STORE.getUser()?.corretorAtivo?.nome].join('|');
    const vista=history.state?.diarioComercial;
    const filtrosAtuais=()=>Object.fromEntries(camposFiltro.map(k=>[k,ctx[k]]));
    const guardarVista=()=>{
      if(ativo())history.replaceState({...history.state,diarioComercial:{dono:donoDaVista,rota,filtros:filtrosAtuais()}},'');
    };
    if(aba==='diario')ctx.cor=params.get('corretor')||'';
    if(vista?.dono===donoDaVista && vista.rota===rota)Object.assign(ctx,vista.filtros);
    Object.assign(ctx,preferencias);
    try{
      const fontes={registros:w.ComercialStore.listar({semFotos:true}),usuarios:STORE.api('getCfg').then(r=>r.usuarios)};
      if(['retornos','origens'].includes(aba))fontes.leads=STORE.api('listLeads',{comoCorretor:STORE.getUser()?.corretorAtivo?.nome||''}).then(r=>r.leads);
      if(['semana','origens','retornos'].includes(aba))fontes.envios=STORE.listEnvios();
      if(['semana','origens'].includes(aba))fontes.unidades=STORE.api('reservasPainel',{operacao:'listar'}).then(r=>r.unidades);
      if(aba==='origens')fontes.propostas=todasPropostas();
      const resultados=await Promise.all(Object.entries(fontes).map(async ([k,v])=>[k,await v]));
      if(!ativo())return;
      for(const [k,lista] of resultados){if(!Array.isArray(lista))throw Error('Consulta incompleta. Atualize para tentar novamente.');ctx[k]=lista;}
      ctx.corretores=w.DiamondRedeDomain.pessoas(ctx.registros,ctx.usuarios);
      ctx.confirmados=w.DiamondRedeDomain.enviosConfirmados(ctx.registros,ctx.envios||[]);
    }catch(err){if(ativo())el.innerHTML='<p role="alert">'+esc(err.message)+'</p><button data-repetir>Tentar novamente</button>';if(ativo())el.querySelector('[data-repetir]').onclick=recarregar;return;}
    if(aba==='diario'){
      if(ctx.cor&&!ctx.corretores.some(p=>p.id===ctx.cor)){
        if(params.has('corretor')){
          el.innerHTML='<p role="alert">Este corretor já não está disponível na rede.</p><a href="#/admin/corretores">Abrir corretores</a>';
          return;
        }
        ctx.cor='';
      }
      const acoes=host.querySelector('.gc-head-actions');
      acoes.innerHTML=novo('contato','Registrar contato')+novo('evento','Agendar ação')+novo('parceiro','Novo parceiro');
      acoes.onclick=e=>{
        const b=e.target.closest('[data-novo]');
        if(!b)return;
        const tipo=b.dataset.novo;
        const prefill={};
        if(ctx.dono)prefill.responsavel=ctx.dono;
        if(ctx.cor&&tipo==='contato')prefill.corretorId=ctx.cor;
        if(ctx.cor&&tipo==='evento')prefill.participantes=[ctx.cor];
        if(ctx.parceiro&&tipo==='evento')prefill.parceiroId=ctx.parceiro;
        formulario(ctx,tipo,{},prefill,b);
      };
      el.addEventListener('toggle',e=>{
        if(e.target.matches('.gc-filtros') && ctx.filtrosAbertos!==e.target.open){
          ctx.filtrosAbertos=e.target.open;guardarVista();
        }
      },true);
    }
    if(aba==='marketing')return w.ComercialMarketing.render(ctx);
    if(aba==='experiencia')return w.ComercialExperience.render(ctx);
    const desenhar=()=>({diario,agenda:calendario,trabalho,retornos,origens:origem,semana:semanal})[aba](ctx);
    desenhar();
    el.onchange=e=>{
      if(!e.target.closest('.gc-toolbar'))return;
      const k=e.target.name;
      if(!camposFiltro.includes(k))return;
      const valor=e.target.value;
      if(!valor&&['data','de','ate'].includes(k))return;
      ctx[k]=valor;
      if(e.target.closest('.gc-filtros'))ctx.filtrosAbertos=true;
      if(ctx.de>ctx.ate){if(k==='de')ctx.ate=ctx.de;else ctx.de=ctx.ate;}
      guardarVista();
      desenhar();
      el.querySelector('.gc-toolbar [name="'+k+'"]')?.focus({preventScroll:true});
    };
    el.onclick=e=>{
      const b=e.target.closest('button');
      if(!b||b.closest('dialog'))return;
      if(b.dataset.indicador||b.dataset.fecharIndicador){
        const id=b.dataset.indicador||b.dataset.fecharIndicador;
        const origem=el.querySelector('[data-indicador="'+id+'"]');
        const abrir=!!b.dataset.indicador && origem.getAttribute('aria-expanded')!=='true';
        for(const botao of el.querySelectorAll('[data-indicador]')){
          const exibir=botao===origem&&abrir;
          botao.setAttribute('aria-expanded',String(exibir));
          el.querySelector('#'+botao.getAttribute('aria-controls')).hidden=!exibir;
        }
        if(b.dataset.fecharIndicador)origem.focus();
      }
      if(b.dataset.novo)formulario(ctx,b.dataset.novo,{}, {},b);
      if(b.dataset.contatar)formulario(ctx,'contato',{}, {corretorId:b.dataset.contatar,estado:'A contatar'},b);
      if(b.dataset.editar){const r=ctx.registros.find(x=>x.id===b.dataset.editar);if(r)formulario(ctx,r.tipo,r,{},b);}
      if(b.hasAttribute('data-hoje')){ctx.data=hoje();guardarVista();desenhar();}
      if(b.dataset.dia)formulario(ctx,'evento',{}, {data:b.dataset.dia},b);
      if(b.dataset.passo){
        const passo=Number(b.dataset.passo);
        if(ctx.modo==='mes'&&aba==='agenda'){const d=new Date(ctx.data.slice(0,8)+'01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+passo);ctx.data=d.toISOString().slice(0,10);}
        else ctx.data=D.andar(ctx.data,passo*(ctx.modo==='dia'&&aba==='agenda'?1:7));
        guardarVista();desenhar();
      }
    };
  }
  w.DiamondComercial={render};
})(window);
