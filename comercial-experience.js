(function(w){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uuid=()=>crypto.randomUUID();
  const field=(nome,controle)=>'<label>'+esc(nome)+controle+'</label>';
  const input=(name,v='',tipo='text',attrs='')=>'<input type="'+tipo+'" name="'+name+'" value="'+esc(v)+'" '+attrs+'>';
  const opc=(v,n,selecionado)=>'<option value="'+esc(v)+'"'+(v===selecionado?' selected':'')+'>'+esc(n)+'</option>';
  const select=(name,opcoes,atual)=>'<select name="'+name+'" required>'+opcoes.map(([v,n])=>opc(v,n,atual)).join('')+'</select>';
  const dt=s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
  const saldo=(c,id)=>c.lancamentos.filter(l=>l.participanteId===id).reduce((s,l)=>s+l.pontos,0);
  const estoque=(c,b)=>b.estoque-c.resgates.filter(r=>r.brindeId===b.id&&r.estado!=='Cancelado').length;
  const categorias=['Café','Jantar','Visita','Treinamento','Apresentação','Reunião','Outro'];
  const simbolos={criar:'check',editar:'pencil',simular:'chart',ativar:'flag',vincular:'calendar',presenca:'users',resgatar:'gift',regra:'star',ajustar:'pencil',encerrar:'close',aprovar:'check',entregar:'gift',cancelar:'close'};
  const stat=(rotulo,valor)=>'<div><dt>'+esc(rotulo)+'</dt><dd>'+esc(valor)+'</dd></div>';
  const frm=(op,titulo,corpo,acao=titulo)=>'<details><summary>'+esc(titulo)+'</summary><form class="dmd-prog-form" data-op="'+op+'">'+corpo+'<button type="submit">'+esc(acao)+'</button></form></details>';
  function modeloPiloto(ctx) {
    const inicio=ctx.data||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
    const fim=new Date(inicio+'T12:00:00Z');
    fim.setUTCDate(fim.getUTCDate()+29);
    return {
      titulo:'DOMO Experience · Relacionamento',objetivo:'Aproximar corretores e parceiros do empreendimento por meio de encontros, visitas e treinamentos.',
      responsavel:ctx.responsavel||'',inicio,fim:fim.toISOString().slice(0,10),
      regras:[{categoria:'Café',pontos:5,limite:2},{categoria:'Visita',pontos:10,limite:2},{categoria:'Treinamento',pontos:15,limite:1}],
      brindes:[{id:uuid(),titulo:'Kit de boas-vindas DOMO',custo:25,estoque:0}],participantes:[]
    };
  }
  function linhaRegra(r={}){
    return '<div class="dmd-prog-linha" data-regra>'+field('Atividade',select('categoria',categorias.map(x=>[x,x]),r.categoria))+
      field('Pontos por atividade',input('pontos',r.pontos,'number','min="1" max="100000" required'))+
      field('Máximo por pessoa no ciclo',input('limite',r.limite,'number','min="1" max="10000" required'))+
      field('Vigência',input('vigencia',r.vigencia,'date'))+'<button type="button" data-remover>Remover regra</button></div>';
  }
  function linhaBrinde(b={}){
    return '<div class="dmd-prog-linha" data-brinde>'+input('bid',b.id||uuid(),'hidden')+
      field('Brinde ou experiência',input('btitulo',b.titulo,'text','required maxlength="120"'))+
      field('Custo em pontos',input('custo',b.custo,'number','min="1" required'))+
      field('Quantidade',input('estoque',b.estoque,'number','min="0" required'))+
      field('Descrição',input('descricao',b.descricao))+field('Condições de retirada',input('retirada',b.retirada))+
      field('Foto (endereço HTTPS)',input('foto',b.foto,'url','pattern="https://.*"'))+
      '<button type="button" data-remover>Remover brinde</button></div>';
  }
  function montarEditor(c,contatos) {
    const inscritos=new Map((c.participantes||[]).map(p=>[p.id,p]));
    const todos=new Map([...inscritos,...contatos.map(p=>[p.id,p])]);
    return '<form data-op="'+(c.id?'editar':'criar')+'" class="dmd-prog-form">'+
      field('Nome do ciclo',input('titulo',c.titulo,'text','maxlength="120" required'))+field('Objetivo',input('objetivo',c.objetivo,'text','required'))+
      field('Responsável',input('responsavel',c.responsavel,'text','required'))+field('Início',input('inicio',c.inicio,'date','required'))+field('Fim',input('fim',c.fim,'date','required'))+
      '<fieldset><legend>Participantes</legend>'+([...todos.values()].map(p=>'<label class="dmd-prog-check"><input type="checkbox" name="participante" value="'+esc(p.id)+'" data-nome="'+esc(p.nome)+'" '+(inscritos.has(p.id)?'checked':'')+'>'+esc(p.nome)+'</label>').join('')||'<p>Cadastre um corretor ou parceiro no Diário para inscrevê-lo.</p>')+'</fieldset>'+
      '<fieldset><legend>Regras de pontuação</legend><div data-regras>'+(c.regras||[]).map(linhaRegra).join('')+'</div><button type="button" data-mais="regra">Adicionar regra</button></fieldset>'+
      '<fieldset><legend>Brindes e experiências</legend><div data-brindes>'+(c.brindes||[]).map(linhaBrinde).join('')+'</div><button type="button" data-mais="brinde">Adicionar brinde</button></fieldset>'+
      '<button type="submit">Salvar rascunho</button><p data-form-msg role="status"></p></form>';
  }
  function dadosEditor(form){
    const valor=(row,k)=>row.querySelector('[name="'+k+'"]').value.trim();
    const d=Object.fromEntries(new FormData(form));
    return {titulo:d.titulo,objetivo:d.objetivo,responsavel:d.responsavel,inicio:d.inicio,fim:d.fim,
      participantes:[...form.querySelectorAll('[name=participante]:checked')].map(i=>({id:i.value,nome:i.dataset.nome})),
      regras:[...form.querySelectorAll('[data-regra]')].map(r=>({categoria:valor(r,'categoria'),pontos:Number(valor(r,'pontos')),limite:Number(valor(r,'limite')),vigencia:valor(r,'vigencia')||d.inicio})),
      brindes:[...form.querySelectorAll('[data-brinde]')].map(b=>({id:valor(b,'bid'),titulo:valor(b,'btitulo'),custo:Number(valor(b,'custo')),estoque:Number(valor(b,'estoque')),descricao:valor(b,'descricao'),retirada:valor(b,'retirada'),foto:valor(b,'foto')}))};
  }
  function detalhe(c,ctx){
    const icone=ctx.icone||(()=> '');
    const eventos=(ctx.registros||[]).filter(r=>r.tipo==='evento'&&r.estado==='Realizado');
    const vincular=eventos.filter(e=>!e.cicloId&&e.realizadoEm>=c.inicio&&e.realizadoEm<=c.fim);
    const vinculados=eventos.filter(e=>e.cicloId===c.id);
    const ps=c.participantes.map(p=>[p.id,p.nome]);
    const pessoa=id=>c.participantes.find(p=>p.id===id)?.nome||id;
    const optPessoa=field('Participante',select('participanteId',ps));
    const corpo=['<p>'+esc(c.objetivo)+' · '+esc(c.responsavel)+' · '+dt(c.inicio)+' a '+dt(c.fim)+'</p>'];
    corpo.push('<dl class="dmd-prog-kpis">'+stat('Participantes inscritos',ps.length)+stat('Atividades pontuadas',new Set(c.lancamentos.filter(l=>l.tipo==='Presença').map(l=>l.eventoId)).size)+stat('Pontos por presença',c.lancamentos.filter(l=>l.tipo==='Presença').reduce((s,l)=>s+l.pontos,0))+stat('Resgates ativos',c.resgates.filter(r=>r.estado!=='Cancelado').length)+'</dl>');
    if(c.estado==='Rascunho') {
      corpo.push('<details><summary>Editar rascunho</summary>'+montarEditor(c,ctx.contatos)+'</details>');
      if(c.regras.length)corpo.push(frm('simular','Simular pontuação',field('Regra',select('indice',c.regras.map((r,i)=>[i,r.categoria+' · '+r.pontos+' pts'])))+field('Ocorrências por pessoa',input('quantidade',1,'number','required min="0" max="10000"'))+'<output data-simulacao></output>','Calcular simulação'));
      corpo.push(frm('ativar','Ativar ciclo','<p>Confira as regras, participantes e brindes antes de iniciar.</p>'));
    }
    if(c.estado==='Ativo') {
      if(vincular.length)corpo.push(frm('vincular','Vincular evento realizado',field('Evento',select('eventoId',vincular.map(e=>[e.id,e.titulo])))));
      if(vinculados.length)corpo.push(frm('presenca','Validar presenças',field('Evento realizado',select('eventoId',vinculados.map(e=>[e.id,e.titulo])))+'<p>Credita uma vez por participante presente conforme a regra vigente na data do evento.</p>','Creditar presenças'));
      if(c.brindes.length&&ps.length)corpo.push(frm('resgatar','Solicitar resgate',optPessoa+field('Brinde',select('brindeId',c.brindes.map(b=>[b.id,b.titulo+' · '+b.custo+' pts · '+estoque(c,b)+' disponíveis'])))));
      corpo.push(frm('regra','Nova vigência de pontuação',linhaRegra().replace('<button type="button" data-remover>Remover regra</button>','')+field('Motivo',input('motivo','','text','required')),'Salvar regra futura'));
      corpo.push(frm('ajustar','Ajustar saldo',optPessoa+field('Pontos (positivo ou negativo)',input('pontos','','number','required'))+field('Motivo',input('motivo','','text','required')),'Confirmar ajuste'));
      corpo.push(frm('encerrar','Encerrar ciclo','<p>Encerra novos créditos e solicitações. Resgates em andamento ainda podem ser concluídos.</p>'));
    }
    corpo.push('<h3>Catálogo</h3><div class="dmd-prog-lista">'+(c.brindes.map(b=>'<article>'+(b.foto&&/^https:\/\//i.test(b.foto)?'<img alt="" loading="lazy" referrerpolicy="no-referrer" src="'+esc(b.foto)+'">':'')+'<strong>'+esc(b.titulo)+'</strong><p>'+esc(b.custo)+' pts · '+esc(estoque(c,b))+' disponíveis</p><p>'+esc(b.descricao)+' '+esc(b.retirada)+'</p></article>').join('')||'<p>Nenhum brinde cadastrado.</p>')+'</div>');
    if(c.resgates.length) {
      corpo.push('<h3>Resgates</h3>'+c.resgates.slice().reverse().map(r=>{
        const h=input('resgateId',r.id,'hidden');
        return '<article class="dmd-prog-item"><strong>'+esc(pessoa(r.participanteId))+' · '+esc(r.titulo)+'</strong><p>'+esc(r.estado)+' · '+r.custo+' pts</p>'+
        (r.estado==='Solicitado'?frm('aprovar','Aprovar',h):'')+(r.estado==='Aprovado'?frm('entregar','Confirmar entrega',h):'')+
        (['Solicitado','Aprovado'].includes(r.estado)?frm('cancelar','Cancelar resgate',h+field('Motivo',input('motivo','','text','required'))):'')+'</article>';
      }).join(''));
    }
    corpo.push('<h3>Extrato por participante</h3>'+c.participantes.map(p=>'<details><summary>'+icone('user',17)+esc(p.nome)+' · '+saldo(c,p.id)+' pts</summary><ul>'+c.lancamentos.filter(l=>l.participanteId===p.id).slice().reverse().map(l=>'<li>'+dt(l.em)+' · '+esc(l.tipo)+' · '+esc(l.titulo||l.motivo||'')+' · '+esc(l.pontos)+' pts · '+esc(l.por)+'</li>').join('')+'</ul></details>').join(''));
    corpo.push('<details><summary>'+icone('book',17)+'Regras e histórico do ciclo</summary><ul>'+c.regras.map(r=>'<li>'+esc(r.categoria)+' · '+r.pontos+' pts · até '+r.limite+' vezes por pessoa · desde '+dt(r.vigencia)+'</li>').join('')+'</ul><ul>'+c.historico.slice().reverse().map(h=>'<li>'+dt(h.em)+' · '+esc(h.operacao)+' · '+esc(h.por)+' '+esc(h.motivo||'')+'</li>').join('')+'</ul></details>');
    return corpo.join('');
  }
  async function render(ctx){
    const el=ctx.el, marcador=document.createElement('section');
    marcador.className='dmd-prog';marcador.textContent='Carregando ciclos…';el.replaceChildren(marcador);
    let ciclos=[],selecionado='',novo=false;
    const icone=ctx.icone||(()=> '');
    const api=(op,d)=>w.ComercialStore.experience(op,d);
    async function carregar(){
      try{
        const resp=await api('listar',{});ciclos=resp.ciclos||[];if(!el.contains(marcador))return;
        if(!selecionado)selecionado=ciclos[0]?.id||'';
        desenhar();
      }catch(e){marcador.textContent=e.message+' ';const b=document.createElement('button');b.textContent='Tentar novamente';b.onclick=carregar;marcador.append(b);}
    }
    function desenhar(){
      const c=ciclos.find(c=>c.id===selecionado), parceiros=(ctx.registros||[]).filter(r=>r.tipo==='parceiro').map(p=>({id:p.id,nome:p.titulo||p.nome}));
      const contatos=[...(ctx.corretores||[]),...parceiros].filter(p=>p.id&&p.nome);
      marcador.innerHTML='<h2>Ciclos</h2><div class="dmd-prog-filtros">'+(ciclos.length?field('Ciclo',select('ciclo',ciclos.map(c=>[c.id,c.titulo+' · '+c.estado]),selecionado)):'')+'<button type="button" data-novo>'+icone(novo?'reply':'plus',16)+(novo?'Voltar aos ciclos':'Criar ciclo piloto')+'</button></div>'+
        (novo?montarEditor(modeloPiloto(ctx),contatos):c?detalhe(c,{...ctx,contatos}):'<p>Nenhum ciclo criado. Comece por um rascunho para simular as regras.</p>')+'<p data-msg role="status"></p>';
      marcador.querySelector('[data-novo]').onclick=()=>{
        novo=!novo;
        desenhar();
        marcador.querySelector(novo?'[name=titulo]':'[data-novo]')?.focus();
      };
      const sel=marcador.querySelector('select[name=ciclo]');
      if(sel)sel.onchange=()=>{selecionado=sel.value;novo=false;desenhar();marcador.querySelector('select[name=ciclo]')?.focus();};
      marcador.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.hasAttribute('data-remover')){
          const adicionar=b.closest('fieldset')?.querySelector('[data-mais]');
          b.closest('.dmd-prog-linha')?.remove();
          adicionar?.focus();
        }
        if(b.dataset.mais){
          const regra=b.dataset.mais==='regra';
          const lista=b.parentNode.querySelector(regra?'[data-regras]':'[data-brindes]');
          lista.insertAdjacentHTML('beforeend',regra?linhaRegra():linhaBrinde());
          lista.lastElementChild.querySelector('select, input:not([type=hidden])')?.focus();
        }
      };
      marcador.querySelectorAll('form').forEach(form=>{
        const op=form.dataset.op,operacaoId=uuid(),novoId=uuid();
        const desenho=icone(simbolos[op]||'check',17);
        form.closest('details')?.querySelector(':scope > summary')?.insertAdjacentHTML('afterbegin',desenho);
        form.querySelector('[type=submit]')?.insertAdjacentHTML('afterbegin',desenho);
        form.onsubmit=async e=>{
          e.preventDefault();const btn=form.querySelector('button[type=submit]'),msg=form.querySelector('[data-form-msg]')||marcador.querySelector('[data-msg]');
          if(btn.disabled)return;btn.disabled=true;
          try{
            const d=Object.fromEntries(new FormData(form));
            if(op==='simular'){const r=c.regras[Number(d.indice)];form.querySelector('output').textContent=Math.min(r.limite,Number(d.quantidade))*r.pontos+' pontos por participante.';return;}
            if(op==='vincular'){
              const evento=ctx.registros.find(x=>x.id===d.eventoId);
              if(!evento||evento.cicloId)throw Error('Atualize a lista de eventos.');
              await w.ComercialStore.salvar({...evento,cicloId:c.id});await ctx.recarregar();return;
            }
            const dto=op==='criar'||op==='editar'?dadosEditor(form):d;
            if(['regra','ajustar'].includes(op))dto.pontos=Number(dto.pontos);
            if(op==='regra')dto.limite=Number(dto.limite);
            const res=await api(op,{...dto,id:op==='criar'?novoId:c.id,revisao:op==='criar'?0:c.revisao,operacaoId});
            if(!res?.ciclo)throw Error('O servidor não confirmou a operação.');
            novo=false;selecionado=res.ciclo.id;await carregar();
          }catch(err){msg.textContent=err.message;msg.scrollIntoView?.({block:'nearest'});}finally{btn.disabled=false;}
        };
      });
    }
    await carregar();
  }
  w.ComercialExperience={render};
})(globalThis);
