(function cadastro(w) {
  'use strict';
  const E = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const opt = (v,label,current) => `<option value="${E(v)}"${v===current?' selected':''}>${E(label)}</option>`;
  const plural = (n,s,p) => `${n} ${n===1?s:p}`;
  const icons = {empresa:'building',pessoa:'users',acesso:'key'};
  const icon = nome => w.DiamondVisual?.icon?.(icons[nome]||nome) || '';
  function render(host,atualizarResultados) {
    if(!host)return;
    const somenteConsulta=host.dataset.consulta==='true';
    const consulta = p => STORE.api('cadastroRede',p);
    const estado={vista:'imobiliarias',busca:'',acesso:''};
    const abertas=new Set(),expansaoBusca=new Map(),equipes=new Map();
    let base,versao=0,busy=false,abertoPor=null;
    host.className='cr-diretorio';
    host.innerHTML=`<header class="cr-top"><div><h2>Cadastros e acessos</h2></div>
      <div class="cr-cadastrar"${somenteConsulta?' hidden':''}><button type="button" class="btn-mini" data-novo="imobiliaria">Cadastrar imobiliária</button><button type="button" class="btn-lime" data-novo="corretor">Cadastrar corretor</button></div></header>
      <nav class="cr-vistas" aria-label="Consultar a rede"><button type="button" data-vista="imobiliarias" aria-pressed="true">${icon('empresa')}Imobiliárias</button><button type="button" data-vista="corretores" aria-pressed="false">${icon('pessoa')}Corretores</button></nav>
      <div class="cr-filtros"></div><p class="cr-aviso" role="status" aria-live="polite"></p><div class="cr-listas"></div><dl class="cr-indicadores" aria-label="Resumo da rede"></dl>
      <dialog class="cr-dialog" aria-labelledby="cr-dialog-titulo"></dialog>`;
    const $ = selector=>host.querySelector(selector), dialog=$('dialog');
    const lista=$('.cr-listas'), aviso=$('.cr-aviso');
    const msg = s => {aviso.textContent=s;};
    const registros=()=>[...base.agencias,...base.pessoas];
    const individuais = () => base.pessoas.filter(r=>r.vinculo!=='vinculado');
    const selecionado = id=>registros().find(r=>r.id===id);
    const grupoDe = r=>r.tipo==='imobiliaria'?'Imobiliária':'Corretor';
    const combina = (r,termo)=>!termo || [r.nome,r.empresa,r.login,r.telefone].some(v=>norm(v).includes(termo));
    const mesmaSituacao = r=>!estado.acesso || r.situacao===estado.acesso;

    function linha(r,expandida=false,naEquipe=false) {
      const empresa=r.tipo==='imobiliaria', individual=r.vinculo!=='vinculado';
      const login=r.login && 'Login '+r.login;
      const sub=empresa ? [plural(r.total,'corretor','corretores'),login] :
        [r.titular?'Responsável pela equipe':'',individual?login:(naEquipe?'':r.empresa),r.telefone];
      const iniciais=r.nome.split(/\s+/).slice(0,2).map(n=>n.charAt(0)).join('').toLocaleUpperCase('pt-BR');
      return `<article class="cr-linha" data-id="${E(r.id)}"><span class="cr-avatar ${empresa?'cr-avatar-empresa':''}" aria-hidden="true">${E(iniciais)}</span>
        <div class="cr-ident"><h4>${E(r.nome)}</h4>${sub.some(Boolean)?`<p>${E(sub.filter(Boolean).join(' · '))}</p>`:''}</div>
        <span class="cr-status ${r.situacao==='Acesso ativo'?'cr-ativo':['Sem acesso','Senha pendente'].includes(r.situacao)?'cr-pendente':''}">${E(r.situacao)}</span>
        <div class="cr-atalhos">${empresa?`<button type="button" data-acao="equipe" aria-expanded="${expandida}" aria-controls="cr-equipe-${E(r.id)}">${expandida?'Recolher equipe':'Ver equipe'}</button>`:''}
        ${!empresa&&!individual&&r.agenciaId&&!somenteConsulta?`<button type="button" data-acao="individual"${r.protecao||!r.ativo?' disabled title="'+E(r.protecao||'Reative o cadastro para transferir a carteira.')+'"':''}>Passar para individual</button>`:''}
        ${(empresa||individual)&&!somenteConsulta?`<button type="button" data-acao="acesso"${r.acessoProtegido?' disabled title="'+E(r.acessoProtegido)+'"':''}>Gerenciar acesso</button>`:''}
        <details class="cr-menu"${somenteConsulta?' hidden':''}><summary aria-label="Ações para ${E(r.nome)}">Ações <span aria-hidden="true">▾</span></summary><div>
          <button type="button" data-acao="editar">Editar cadastro</button>
          <button type="button" class="cr-perigo-texto" data-acao="excluir"${r.exclusaoProtegida?' disabled title="'+E(r.exclusaoProtegida)+'"':''}>Excluir cadastro</button></div></details></div></article>`;
    }
    function empresaComEquipe(a,termo) {
      const membros=equipes.get(a.id);
      const buscaNaEquipe=!!termo && !combina(a,termo);
      const aberta=expansaoBusca.get(a.id) ?? (abertas.has(a.id)||buscaNaEquipe);
      const visiveis=buscaNaEquipe?membros.filter(p=>combina(p,termo)):membros;
      return `<div class="cr-empresa">${linha(a,aberta)}<section class="cr-equipe" id="cr-equipe-${E(a.id)}" aria-label="Equipe de ${E(a.nome)}"${aberta?'':' hidden'}>${aberta?`
        <div class="cr-equipe-top"><h4>Equipe</h4>${somenteConsulta?'':`<button type="button" class="btn-mini" data-adicionar="${E(a.id)}">Adicionar corretor</button>`}</div>
        ${visiveis.length?visiveis.map(p=>linha(p,false,true)).join(''):'<p class="cr-vazio">Nenhum corretor cadastrado nesta imobiliária.</p>'}`:''}</section></div>`;
    }
    function grupo(titulo,rows,renderRow,vazio){
      return `<section class="cr-grupo"><header><h3>${titulo}</h3><span aria-label="${rows.length} registros">${rows.length}</span></header>${rows.length?rows.map(renderRow).join(''):`<p class="cr-vazio">${vazio}</p>`}</section>`;
    }
    function listar() {
      if(!base)return;
      const termo=norm(estado.busca.trim()),pessoas=individuais();
      if(estado.vista==='imobiliarias'){
        const agencias=base.agencias.filter(a=>mesmaSituacao(a)&&(combina(a,termo)||equipes.get(a.id).some(p=>combina(p,termo))));
        lista.innerHTML=grupo('Imobiliárias',agencias,a=>empresaComEquipe(a,termo),'Nenhuma imobiliária encontrada.');
        // Fichas importadas podem apontar para uma imobiliária que já saiu da rede.
        const pendentes=base.pessoas.filter(p=>p.vinculo==='vinculado'&&!equipes.has(p.agenciaId)&&mesmaSituacao(p)&&combina(p,termo));
        if(pendentes.length)lista.insertAdjacentHTML('beforeend',grupo('Corretores com imobiliária a confirmar',pendentes,p=>linha(p),''));
      }else{
        lista.innerHTML=grupo('Corretores',pessoas.filter(r=>mesmaSituacao(r)&&combina(r,termo)),p=>linha(p),'Nenhum corretor encontrado.');
      }
    }
    function indicadores() {
      const pessoas=individuais(),contas=[...base.agencias,...pessoas];
      $('.cr-indicadores').innerHTML=[
        ['Imobiliárias',base.agencias.length],['Corretores individuais',pessoas.length],
        ['Corretores cadastrados',base.pessoas.length],['Acessos ativos',contas.filter(r=>r.situacao==='Acesso ativo').length],
        ['Equipes sem senha definida',base.agencias.filter(a=>a.situacao==='Acesso ativo'&&!a.temSenhaEquipe).length]
      ].map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('');
    }
    function filtros() {
      if(!base)return;
      const empresas=estado.vista==='imobiliarias';
      $('.cr-filtros').innerHTML=`<label class="cr-busca">${empresas?'Buscar imobiliária ou membro da equipe':'Buscar corretor'}<input type="search" data-filtro="busca" placeholder="${empresas?'Nome da imobiliária, do corretor ou login':'Nome, telefone ou login'}" value="${E(estado.busca)}"></label>
        <label>${empresas?'Situação da imobiliária':'Situação do acesso'}<select data-filtro="acesso">${['','Acesso ativo','Sem acesso','Acesso bloqueado','Inativo'].map(v=>opt(v,v||'Todas as situações',estado.acesso)).join('')}</select></label>
        <button type="button" class="cr-limpar" data-limpar${estado.busca||estado.acesso?'':' hidden'}>Limpar filtros</button>`;
      host.querySelectorAll('[data-vista]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vista===estado.vista)));
      listar();
    }
    function definirVista(vista) {
      Object.assign(estado,{vista,busca:'',acesso:''});
      expansaoBusca.clear();
    }
    function focarEquipe(id) {
      lista.querySelector(`[aria-controls="cr-equipe-${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    }
    function mostrarEquipe(id) {
      definirVista('imobiliarias');abertas.add(id);msg('');filtros();focarEquipe(id);
    }
    async function carregar(mensagem='') {
      const token=++versao;
      if(!base){lista.innerHTML='<p class="cr-vazio" role="status">Carregando cadastros…</p>';host.querySelectorAll('[data-novo]').forEach(b=>b.disabled=true);}
      try {
        const res=await consulta({operacao:'listar'});
        if(token!==versao||!host.isConnected)return;
        if(!Array.isArray(res.agencias)||!Array.isArray(res.pessoas)) throw Error('A consulta devolveu uma lista incompleta.');
        base=res;equipes.clear();
        for(const a of base.agencias)equipes.set(a.id,[]);
        for(const p of base.pessoas)equipes.get(p.agenciaId)?.push(p);
        host.querySelectorAll('[data-novo]').forEach(b=>b.disabled=false);
        filtros();indicadores();msg(mensagem);
      }catch(e){
        if(token!==versao||!host.isConnected)return;
        msg(mensagem);
        lista.innerHTML=`<p class="cr-vazio" role="alert">${E(e.message)} <button type="button" class="btn-mini" data-atualizar>Atualizar lista</button></p>`;
      }
    }
    function fechar() {if(!busy && dialog.open)dialog.close();}
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dialog.addEventListener('close',()=>{dialog.replaceChildren();if(abertoPor?.isConnected)abertoPor.focus();});
    function janela(titulo,miolo,rodape) {
      dialog.innerHTML=`<form><header><h2 id="cr-dialog-titulo">${E(titulo)}</h2><button type="button" class="cr-fechar" data-fechar aria-label="Fechar">×</button></header>
        <div class="cr-dialog-corpo">${miolo}<p class="cr-erro" role="alert"></p></div><footer><button type="button" class="btn-mini" data-fechar>Cancelar</button>${rodape}</footer></form>`;
      if(!dialog.open)dialog.showModal();
      dialog.querySelector('input:not([type=radio]):not([type=checkbox]),[data-fechar]')?.focus();
      return dialog.querySelector('form');
    }
    const salvarBtn = label=>`<button type="submit" class="btn-lime">${E(label)}</button>`;
    function campo(nome,label,valor='',tipo='text',attrs='') {
      return `<label>${E(label)}<input name="${nome}" type="${tipo}" value="${E(valor)}" ${attrs}></label>`;
    }
    function senhas(r,empresa,nova=false) {
      return `<div class="cr-campos">${campo('login','Login',r?.login,'text',`maxlength="80" autocapitalize="none" autocomplete="off"${nova?'':' required'}`)}
        ${campo('senha',empresa?'Senha do responsável':'Senha individual','','password',`autocomplete="new-password" minlength="6" maxlength="160" ${!nova&&!r?.possuiConta?'required':''} placeholder="${r?.possuiConta?'Manter a senha atual':'Mínimo de 6 caracteres'}"`)}
        ${empresa?campo('senhaEquipe','Senha da equipe (opcional)','','password','minlength="6" maxlength="160" autocomplete="new-password" placeholder="Mínimo de 6 caracteres"'):''}</div>`;
    }
    async function enviar(form,payload,feito,r,aoConfirmar) {
      if(busy)return;
      busy=true;
      const botoes=[...form.querySelectorAll('button')];botoes.forEach(b=>b.disabled=true);
      form.setAttribute('aria-busy','true');
      const erro=form.querySelector('.cr-erro');erro.textContent='';
      try {
        const res=await consulta(payload);
        if(!host.isConnected)return;
        if(res.ok===false){
          if(res.motivo==='historico'||res.motivo==='equipe'){busy=false;bloqueio(r,res);return;}
          throw Error(res.mensagem||'A alteração não foi confirmada.');
        }
        if(res.ok!==true)throw Error('O servidor não confirmou a alteração. Atualize a lista.');
        busy=false;dialog.close();aoConfirmar?.();w.DiamondRede?.invalidar();await carregar(typeof feito==='function'?feito(res):feito);
        if(host.isConnected){atualizarResultados?.();STORE.pull().catch(()=>{});}
      }catch(e){
        erro.textContent=e.message;
        if([404,409].includes(e.status)&&/mudou|removido/.test(e.message))erro.insertAdjacentHTML('beforeend',' <button type="button" class="btn-mini" data-reler>Atualizar lista</button>');
      }finally{busy=false;botoes.forEach(b=>b.disabled=false);form.removeAttribute('aria-busy');}
    }
    function editor(tipo,r,agenciaInicial='') {
      const empresa=tipo==='imobiliaria',novo=!r,id=r?.id||crypto.randomUUID();
      const titulo=(novo?'Cadastrar ':'Editar ')+(empresa?'imobiliária':'corretor');
      const pendente=r?.vinculo==='vinculado' && !r.agenciaId;
      const agenciaId=pendente?'@pendente':r?.agenciaId||agenciaInicial;
      const opcoes=base.agencias.map(a=>opt(a.id,a.nome,agenciaId)).join('');
      const form=janela(titulo,`<div class="cr-campos">${campo('nome',empresa?'Nome da imobiliária':'Nome completo',r?.nome,'text',`required maxlength="${empresa?100:60}" autofocus`)}
        ${campo('telefone','Telefone',r?.telefone,'tel','maxlength="32"')}${empresa?campo('responsavel','Nome do responsável',r?.responsavel):''}</div>
        ${empresa?'':`<label>Imobiliária (opcional)<select name="agenciaId">${pendente?opt('@pendente','Confirme a imobiliária',agenciaId):''}${opt('','Sem imobiliária',agenciaId)}${opcoes}</select></label>`}
        ${novo?`<details data-login-novo><summary>Configurar acesso agora</summary>${senhas(null,empresa,true)}</details>`:''}
        <details><summary>Dados complementares</summary><div class="cr-campos">${campo('instagram','Instagram',r?.instagram,'text','maxlength="100"')}${empresa?campo('endereco','Endereço',r?.endereco,'text','maxlength="220"'):''}<label>Foto de perfil<input type="file" name="foto" accept="image/jpeg,image/png,image/webp"></label>${novo?'':'<label class="cr-check"><input type="checkbox" name="removerFoto"> Remover foto atual</label>'}</div></details>
        ${r?.situacao==='Inativo'?'<label class="cr-check"><input type="checkbox" name="reativar"> Reativar cadastro</label>':''}`,salvarBtn(novo?'Criar cadastro':'Salvar alterações'));
      const ajustar=()=>{
        const vinculado=!empresa && !!form.elements.agenciaId.value;
        const box=form.querySelector('[data-login-novo]');
        if(box){box.hidden=vinculado;box.querySelectorAll('input').forEach(i=>i.disabled=vinculado);}
      };
      ajustar();
      if(!empresa)form.elements.agenciaId.onchange=ajustar;
      form.elements.nome.focus();
      form.onsubmit=async e=>{
        e.preventDefault();if(busy)return;
        const data=new FormData(form),dados={tipo};
        for(const [key,val] of data)if(typeof val==='string')dados[key]=val;
        dados.reativar=data.has('reativar');
        const file=data.get('foto');
        try{
          if(dados.agenciaId==='@pendente')throw Error('Selecione a imobiliária ou escolha Sem imobiliária.');
          if(!empresa)dados.vinculo=dados.agenciaId?'vinculado':'individual';
          if(data.has('removerFoto'))dados.foto='';
          if(file?.size)dados.foto=await w.DiamondRede.fotoCompacta(file);
          if(dados.senha&&!dados.login)throw Error('Informe um login para usar a senha.');
          await enviar(form,{operacao:'salvar',id,revisao:r?.revisao,dados},novo?'Cadastro criado.':'Cadastro atualizado.',r,()=>{
            definirVista(empresa||dados.agenciaId?'imobiliarias':'corretores');
            if(dados.agenciaId)abertas.add(dados.agenciaId);
          });
        }catch(err){form.querySelector('.cr-erro').textContent=err.message;}
      };
    }
    async function transferirIndividual(r) {
      const form=janela('Passar para individual',`<div><h3>${E(r.nome)}</h3><p>${E(r.empresa)}</p></div>
        <p data-resumo-carteira role="status">Consultando a carteira…</p>
        <div data-destino hidden><p>O login individual receberá a carteira. As propostas manterão a autoria original.</p>
        ${senhas(null,false)}<div data-substituto></div></div>`,salvarBtn('Transferir carteira'));
      const confirmar=form.querySelector('[type=submit]'), resumo=form.querySelector('[data-resumo-carteira]');
      confirmar.disabled=true;
      form.onsubmit=e=>e.preventDefault();
      const operacaoId=crypto.randomUUID();
      try {
        const previa=await consulta({operacao:'preverTransferencia',id:r.id,revisao:r.revisao});
        if(!dialog.open||!form.isConnected)return;
        if(!previa.assinatura||!Number.isInteger(previa.clientes)||!Number.isInteger(previa.propostas))throw Error('Não foi possível conferir os totais da carteira.');
        resumo.textContent=plural(previa.clientes,'cliente','clientes')+' e '+plural(previa.propostas,'proposta','propostas')+' para transferir.';
        form.querySelector('[data-destino]').hidden=false;
        if(previa.loginExistente){
          form.elements.login.value=previa.loginExistente;
          form.elements.senha.required=false;form.elements.senha.placeholder='Manter a senha atual';
        }
        if(previa.substitutos.length){
          form.querySelector('[data-substituto]').innerHTML=`<label>Novo responsável da imobiliária<select name="substitutoId" required>
            ${opt('','Selecione quem assume a equipe','')}${previa.substitutos.map(p=>opt(p.id,p.nome,'')).join('')}</select></label>`;
        }
        confirmar.disabled=false;form.elements.login.focus();
        form.onsubmit=e=>{
          e.preventDefault();
          const dados=Object.fromEntries(new FormData(form));
          enviar(form,{operacao:'transferirIndividual',id:r.id,revisao:r.revisao,operacaoId,assinatura:previa.assinatura,dados},
            res=>r.nome+' passou para o perfil individual. Carteira transferida com '+plural(res.clientes,'cliente','clientes')+' e '+plural(res.propostas,'proposta','propostas')+'.',
            r,()=>definirVista('corretores'));
        };
      }catch(e){
        if(!dialog.open||!form.isConnected)return;
        resumo.textContent='';form.querySelector('.cr-erro').textContent=e.message;
        form.querySelector('.cr-erro').insertAdjacentHTML('beforeend',' <button type="button" class="btn-mini" data-reler>Atualizar lista</button>');
      }
    }
    function acesso(r) {
      const empresa=r.tipo==='imobiliaria',equipe=empresa?base.pessoas.filter(p=>p.agenciaId===r.id&&p.situacao!=='Inativo'&&p.situacao!=='Sem acesso'):[];
      const atual=equipe.find(p=>p.titular);
      const form=janela('Gerenciar acesso',`<h3>${E(r.nome)}</h3>${senhas(r,empresa)}
        ${r.ultimaTransferencia?`<p>Carteira recebida de ${E(r.ultimaTransferencia.imobiliaria)} em ${E(new Date(r.ultimaTransferencia.em).toLocaleDateString('pt-BR'))}, com ${E(plural(r.ultimaTransferencia.clientes,'cliente','clientes'))} e ${E(plural(r.ultimaTransferencia.propostas,'proposta','propostas'))}.</p>`:''}
        ${empresa&&equipe.length?`<label>Responsável da equipe<select name="titularId">${opt('','Manter responsável atual',atual?.id)}${equipe.map(p=>opt(p.id,p.nome,atual?.id)).join('')}</select></label>`:''}
        <label class="cr-check"><input type="checkbox" name="ativo" ${r.acessoAtivo&&r.ativo?'checked':''}> Permitir acesso ao Diamond</label>
        ${empresa&&r.possuiConta?`<details><summary>Logomarca nas propostas</summary><label>Selecionar imagem<input name="logo" type="file" accept="image/*"></label><button type="button" class="btn-mini" data-logo>Salvar logomarca</button>${r.logoId?' <button type="button" class="btn-mini" data-remover-logo>Remover logomarca</button>':''}<p role="status" data-logo-status></p></details>`:''}`,salvarBtn('Salvar acesso'));
      form.onsubmit=e=>{e.preventDefault();const data=new FormData(form);
        enviar(form,{operacao:'acesso',id:r.id,revisao:r.revisao,dados:{login:data.get('login'),senha:data.get('senha'),senhaEquipe:data.get('senhaEquipe'),ativo:data.has('ativo'),titularId:data.get('titularId')}},'Acesso atualizado.',r);
      };
      form.querySelectorAll('[data-logo],[data-remover-logo]').forEach(b=>b.onclick=async()=>{
        if(busy)return;
        const file=form.elements.logo.files[0],remover=b.hasAttribute('data-remover-logo');
        const out=form.querySelector('[data-logo-status]');if(!remover&&!file){out.textContent='Selecione uma imagem.';return;}
        if(remover && !confirm('Remover a logomarca de '+r.nome+'?'))return;
        busy=true;b.disabled=true;
        try{if(remover)await STORE.removerLogoDe(r.login);else await STORE.anexarLogoDe(r.login,file);busy=false;dialog.close();await carregar(remover?'Logomarca removida.':'Logomarca salva.');}
        catch(err){out.textContent=err.message;}finally{busy=false;b.disabled=false;}
      });
    }
    function excluir(r) {
      const form=janela('Excluir cadastro',`<h3>${E(r.nome)}</h3><p>${E(grupoDe(r))}${r.empresa?' · '+E(r.empresa):''}</p>
        <p>Deseja excluir este cadastro? A exclusão é definitiva.${r.possuiConta?' O login associado também será removido.':''}</p>`,
        '<button type="submit" class="cr-excluir">Excluir cadastro</button>');
      form.querySelector('footer [data-fechar]').focus();
      form.onsubmit=e=>{e.preventDefault();enviar(form,{operacao:'excluir',id:r.id,revisao:r.revisao},'Cadastro excluído.',r);};
    }
    function bloqueio(r,res) {
      const historico=res.motivo==='historico',inativar=historico && r.ativo;
      const form=janela('Cadastro com vínculos',`<h3>${E(r.nome)}</h3><p>${E(res.mensagem)}</p>`,inativar?salvarBtn('Inativar cadastro'):!historico?salvarBtn('Ver equipe'):'');
      form.onsubmit=e=>{e.preventDefault();if(!historico){fechar();mostrarEquipe(r.id);return;}
        if(inativar)enviar(form,{operacao:'inativar',id:r.id,revisao:r.revisao},'Cadastro inativado. O histórico está disponível.',r);};
    }
    host.addEventListener('input',e=>{
      if(e.target.dataset.filtro!=='busca')return;
      estado.busca=e.target.value;expansaoBusca.clear();listar();$('[data-limpar]').hidden=!(estado.busca||estado.acesso);
    });
    host.addEventListener('change',e=>{
      const f=e.target.dataset.filtro;
      if(!f||f==='busca')return;estado[f]=e.target.value;
      filtros();host.querySelector(`[data-filtro="${f}"]`)?.focus();
    });
    host.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-fechar')){fechar();return;}
      if(b.hasAttribute('data-reler')){fechar();carregar();return;}
      if(b.hasAttribute('data-atualizar')){carregar();return;}
      if(!base)return;
      if(b.dataset.vista){definirVista(b.dataset.vista);msg('');filtros();return;}
      if(b.hasAttribute('data-limpar')){definirVista(estado.vista);filtros();$('[data-filtro=busca]').focus();return;}
      if(b.dataset.adicionar){abertoPor=b;editor('corretor',null,b.dataset.adicionar);return;}
      if(b.dataset.novo){abertoPor=b;editor(b.dataset.novo);return;}
      const acao=b.dataset.acao,r=acao&&selecionado(b.closest('[data-id]')?.dataset.id);
      if(!r)return;
      if(acao==='equipe'){
        const abrir=b.getAttribute('aria-expanded')!=='true';
        if(estado.busca.trim())expansaoBusca.set(r.id,abrir);
        else if(abrir)abertas.add(r.id);else abertas.delete(r.id);
        listar();focarEquipe(r.id);return;
      }
      abertoPor=b.closest('details')?.querySelector('summary')||b;
      b.closest('details')?.removeAttribute('open');
      if(r.protecao){msg(r.protecao);return;}
      if(acao==='editar')editor(r.tipo,r);
      if(acao==='individual')transferirIndividual(r);
      if(acao==='acesso')acesso(r);
      if(acao==='excluir')excluir(r);
    });
    host.addEventListener('toggle',e=>{
      const menu=e.target;if(!menu.matches('details.cr-menu[open]'))return;
      host.querySelectorAll('details.cr-menu[open]').forEach(d=>{if(d!==menu)d.open=false;});
    },true);
    carregar();
  }
  w.DiamondCadastroRede={render};
})(window);
