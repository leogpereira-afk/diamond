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
  const opt = (k,v,atual) => `<option value="${esc(k)}" ${k===atual?'selected':''}>${esc(v)}</option>`;
  const rotulo = (s,html) => '<label>'+esc(s)+html+'</label>';
  const select = (k,val,itens,obrig=false) => `<select name="${k}" ${obrig?'required':''}>${itens.map(p=>opt(...p,val)).join('')}</select>`;
  const input = (k,val,t='text',attrs='') => `<input type="${t}" name="${k}" value="${esc(val)}" ${attrs}>`;
  const pares = x => x.map(k=>[k,k]);
  const pessoas = x => x.map(p=>[p.id,p.nome+(p.empresa?' · '+p.empresa:'')]);
  const novo = (k,txt) => `<button class="gc-action" data-novo="${k}">${esc(txt||'Adicionar '+tipos[k].toLowerCase())}</button>`;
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
  function ordenar(arr) {
    return [...arr].sort((a,b)=>(a.data||'').localeCompare(b.data||'') || (a.hora||'').localeCompare(b.hora||'') || String(a.titulo).localeCompare(String(b.titulo),'pt-BR'));
  }
  const botaoDia = s => '<button type="button" data-passo="'+s+'">'+(s<0?'Anterior':'Próximo')+'</button>';
  function formulario(ctx,tipo,atual={},prefill={}) {
    if(!ctx.ativo())return;
    const novoRegistro=!atual.id, r={...prefill,...atual}, id=r.id||crypto.randomUUID();
    const modal=document.createElement('dialog');
    modal.className='gc-dialog';
    const parceiros=ctx.registros.filter(x=>x.tipo==='parceiro');
    const usuarios=ctx.usuarios.map(u=>u.nome||u.usuario);
    const resp=r.responsavel||ctx.responsavel;
    const campo=(label,k,val,t='text',attrs='')=>rotulo(label,input(k,val,t,attrs));
    const identificacao=campo(tipo==='parceiro'?'Nome do parceiro':'Título','titulo',r.titulo,'text','required maxlength="150"');
    const dono=rotulo('Responsável',input('responsavel',resp,'text','required maxlength="120" list="gc-responsaveis"')+'<datalist id="gc-responsaveis">'+[...new Set(usuarios)].map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>');
    const dia=campo(tipo==='demanda'?'Prazo':tipo==='meta'?'Fim do período':'Data','data',r.data||ctx.data,'date','required');
    const estado=estados[tipo]?rotulo('Situação',select('estado',r.estado||estados[tipo][0],pares(estados[tipo]))):'';
    const opcoesCorretores=pessoas(ctx.corretores);
    if(r.corretorId&&!opcoesCorretores.some(([id])=>id===r.corretorId))opcoesCorretores.push([r.corretorId,r.corretorNome||'Corretor de cadastro anterior']);
    const corretor=rotulo('Corretor',select('corretorId',r.corretorId,[['','Selecionar corretor'],...opcoesCorretores],tipo==='contato'));
    const vinculo=rotulo('Parceiro',select('parceiroId',r.parceiroId,[['','Sem vínculo'],...parceiros.map(p=>[p.id,p.titulo])]));
    const nota=rotulo('Observações','<textarea name="observacoes" rows="2" maxlength="1500">'+esc(r.observacoes)+'</textarea>');
    const campos=[identificacao,dono,dia,estado];
    if(tipo==='contato') campos.push(corretor,campo('Próximo retorno','proximo',r.proximo,'date'),rotulo('Canal',select('canal',r.canal,pares(['Telefone','WhatsApp','Presencial','E-mail','Instagram','Outro']))),rotulo('Retorno concluído','<input type="checkbox" name="retornoFeito" '+(r.retornoFeito?'checked':'')+'>'));
    if(tipo==='evento') {
      const contatos=[...pessoas(ctx.corretores),...parceiros.map(p=>[p.id,p.titulo])];
      campos.push(rotulo('Atividade',select('categoria',r.categoria,pares(categorias))),campo('Início','hora',r.hora,'time'),campo('Término','fimHora',r.fimHora,'time'),campo('Local','local',r.local,'text','maxlength="180"'),vinculo,campo('Data de realização','realizadoEm',r.realizadoEm,'date'),
        rotulo('Participantes · confirme as presenças ao realizar','<select name="participantes" size="4" multiple>'+contatos.map(([k,n])=>opt(k,n,(r.participantes||[]).includes(k)?k:'')).join('')+'</select>'));
    }
    if(tipo==='parceiro') campos.push(campo('Organização','organizacao',r.organizacao,'text','maxlength="150"'),campo('Contato','contato',r.contato,'text','maxlength="160"'));
    if(tipo==='demanda') campos.push(rotulo('Prioridade',select('prioridade',r.prioridade||'Normal',pares(['Normal','Alta','Baixa']))),vinculo);
    if(tipo==='meta') campos.push(campo('Início do período','inicio',r.inicio||ctx.data,'date','required'),rotulo('Indicador',select('indicador',r.indicador,pares(['Corretores contatados','Ações realizadas','Novos parceiros','Demandas concluídas']))),campo('Quantidade desejada','alvo',r.alvo,'number','required min="1" max="100000" step="1"'));
    if(tipo==='origem') {
      campos.splice(0,campos.length,rotulo('Cliente',select('leadId',r.leadId,[['','Escolher cliente'],...ctx.leads.map(l=>[l.id,l.cliente])],true)),rotulo('Origem',select('canal',r.canal,pares(canais))),rotulo('Campanha',select('campanhaId',r.campanhaId,[['','Sem campanha'],...ctx.registros.filter(x=>x.tipo==='campanha').map(x=>[x.id,x.titulo])])));
    }
    modal.innerHTML='<form><header><h2>'+esc((novoRegistro?'Novo registro · ':'Editar · ')+tipos[tipo])+'</h2><button type="button" data-fechar aria-label="Fechar">×</button></header><div class="gc-fields">'+campos.filter(Boolean).join('')+nota+'</div><p data-erro role="alert"></p><footer>'+(tipo==='contato'&&!novoRegistro?'<button type="button" data-planejar>Agendar ação ligada ao contato</button>':'')+'<button type="button" data-fechar>Cancelar</button><button class="gc-primary" type="submit">Salvar</button></footer></form>';
    ctx.el.appendChild(modal);
    modal.onclose=()=>modal.remove();
    modal.querySelectorAll('[data-fechar]').forEach(b=>b.onclick=()=>modal.close());
    const planejar=modal.querySelector('[data-planejar]');
    if(planejar)planejar.onclick=()=>{
      modal.close();
      formulario(ctx,'evento',{}, {contatoId:r.id,responsavel:r.responsavel,data:r.proximo||ctx.data,participantes:[r.corretorId]});
    };
    modal.showModal();
    const form=modal.querySelector('form'), msg=form.querySelector('[data-erro]');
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
        if(D.conflito(ctx.registros,obj) && !confirm('Esse responsável já tem outro compromisso neste horário. Salvar mesmo assim?'))return;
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
        modal.close(); ctx.avisar('Registro salvo.'); await ctx.recarregar();
      } catch(err) { msg.textContent=err.message; } finally {btn.disabled=false;}
    };
  }
  function filtros(ctx) {
    const valores=[...new Set(ctx.registros.map(r=>r.responsavel).filter(Boolean))].sort();
    return '<div class="gc-toolbar">'+rotulo('De',input('de',ctx.de,'date','required'))+rotulo('Até',input('ate',ctx.ate,'date','required'))+rotulo('Responsável',select('dono',ctx.dono,[['','Toda a equipe'],...pares(valores)]))+rotulo('Corretor',select('cor',ctx.cor,[['','Todos'],...pessoas(ctx.corretores)]))+rotulo('Imobiliária',select('empresa',ctx.empresa,[['','Todas'],...Array.from(new Map(ctx.corretores.filter(p=>p.empresaUsuario).map(p=>[p.empresaUsuario,p.empresa||p.empresaUsuario])))]))+rotulo('Parceiro',select('parceiro',ctx.parceiro,[['','Todos'],...ctx.registros.filter(r=>r.tipo==='parceiro').map(p=>[p.id,p.titulo])]))+'</div>';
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
      semContato.map(p=>'<button class="gc-row" data-contatar="'+esc(p.id)+'"><span>'+esc(p.nome)+'<small>'+esc(p.empresa||'Avulso')+'</small></span><span>Agendar</span></button>').join('')+'</details>':'');
    const cards=[['Corretores contatados',dados.contatados.map(p=>esc(p.nome)).join('<br>'),dados.contatados.length],['Corretores a contatar',fila,programados.size],['Ações agendadas',lista(dados.agendadas,ctx),dados.agendadas.length],['Ações realizadas',lista(dados.realizadas,ctx),dados.realizadas.length],['Novos parceiros estratégicos',lista(dados.parceiros,ctx),dados.parceiros.length]];
    const registros=base.filter(r=>['contato','evento','parceiro'].includes(r.tipo)&&D.entre(r.data,ctx.de,ctx.ate));
    ctx.el.innerHTML=filtros(ctx)+'<div class="gc-actions">'+novo('contato','Registrar contato')+novo('evento','Agendar ação')+novo('parceiro','Novo parceiro')+'</div><div class="gc-metrics">'+cards.map(([k,html,n])=>'<details><summary><span>'+k+'</span><b>'+n+'</b></summary>'+ (html||vazio('Nenhum corretor no período.'))+'</details>').join('')+'</div><h2>Histórico da equipe</h2>'+lista(ordenar(registros).reverse(),ctx);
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
    const key=new URLSearchParams(rota.split('?')[1]||'').get('aba');
    const aba=Object.hasOwn(abas,key)?key:'diario';
    host.innerHTML='<section class="gc" aria-label="Gestão comercial"><header class="gc-head"><h1>Gestão comercial</h1><button data-atualizar>Atualizar</button></header><nav aria-label="Módulos comerciais">'+Object.entries(abas).map(([k,v])=>'<a href="#/comercial?aba='+k+'" '+(k===aba?'aria-current="page"':'')+'>'+v+'</a>').join('')+'</nav><div class="gc-body"><p role="status">Consultando registros da equipe…</p></div></section>';
    const el=host.querySelector('.gc-body');
    const camposFiltro=['data','modo','de','ate','dono','cor','empresa','parceiro'];
    const recarregar=()=>ativo()?render(host,avisar,Object.fromEntries(camposFiltro.map(k=>[k,ctx[k]]))):undefined;
    host.querySelector('[data-atualizar]').onclick=recarregar;
    const ctx={el,ativo,recarregar,avisar,carregarPropostas:todasPropostas,empresa:'',parceiro:'',data:hoje(),modo:'semana',dono:'',cor:'',responsavel:STORE.getUser()?.corretorAtivo?.nome||STORE.getUser()?.nome||''};
    [ctx.de,ctx.ate]=D.periodo(ctx.data,'mes');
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
      if(ctx.de>ctx.ate){if(k==='de')ctx.ate=ctx.de;else ctx.de=ctx.ate;}
      desenhar();
    };
    el.onclick=e=>{
      const b=e.target.closest('button');
      if(!b||b.closest('dialog'))return;
      if(b.dataset.novo)formulario(ctx,b.dataset.novo);
      if(b.dataset.contatar)formulario(ctx,'contato',{}, {corretorId:b.dataset.contatar,estado:'A contatar'});
      if(b.dataset.editar){const r=ctx.registros.find(x=>x.id===b.dataset.editar);if(r)formulario(ctx,r.tipo,r);}
      if(b.hasAttribute('data-hoje')){ctx.data=hoje();desenhar();}
      if(b.dataset.dia)formulario(ctx,'evento',{}, {data:b.dataset.dia});
      if(b.dataset.passo){
        const passo=Number(b.dataset.passo);
        if(ctx.modo==='mes'&&aba==='agenda'){const d=new Date(ctx.data.slice(0,8)+'01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+passo);ctx.data=d.toISOString().slice(0,10);}
        else ctx.data=D.andar(ctx.data,passo*(ctx.modo==='dia'&&aba==='agenda'?1:7));
        desenhar();
      }
    };
  }
  w.DiamondComercial={render};
})(window);
