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
    const estado={vista:'contas',busca:'',vinculo:'',agencia:'',acesso:''};
    let base,versao=0,busy=false,abertoPor=null;
    host.className='cr-diretorio';
    host.innerHTML=`<header class="cr-top"><div><h2>Cadastros e acessos</h2></div>
      <div class="cr-cadastrar"${somenteConsulta?' hidden':''}><button type="button" class="btn-mini" data-novo="imobiliaria">Cadastrar imobiliária</button><button type="button" class="btn-lime" data-novo="corretor">Cadastrar corretor</button></div></header>
      <nav class="cr-vistas" aria-label="Consultar a rede"><button type="button" data-vista="contas" aria-pressed="true">${icon('empresa')}Imobiliárias e autônomos</button><button type="button" data-vista="pessoas" aria-pressed="false">${icon('pessoa')}Ver corretores</button></nav>
      <div class="cr-filtros"></div><p class="cr-aviso" role="status" aria-live="polite"></p><div class="cr-listas"></div><dl class="cr-indicadores" aria-label="Resumo da rede"></dl>
      <dialog class="cr-dialog" aria-labelledby="cr-dialog-titulo"></dialog>`;
    const $ = selector=>host.querySelector(selector), dialog=$('dialog');
    const lista=$('.cr-listas'), aviso=$('.cr-aviso');
    const msg = s => {aviso.textContent=s;};
    const registros=()=>[...base.agencias,...base.pessoas];
    const autonomos=()=>base.pessoas.filter(r=>r.vinculo==='autonomo');
    const selecionado=id=>registros().find(r=>r.id===id);
    const grupoDe=r=>r.tipo==='imobiliaria'?'Imobiliária':r.vinculo==='autonomo'?'Autônomo':'Vinculado';
    function filtrar() {
      const busca=norm(estado.busca.trim());
      const aceita=r=>(!busca||[r.nome,r.empresa,r.login,r.telefone].some(v=>norm(v).includes(busca)))&&(!estado.acesso||r.situacao===estado.acesso);
      if(estado.vista==='contas') return [['Imobiliárias',base.agencias.filter(aceita)],['Corretores autônomos',autonomos().filter(aceita)]];
      return [['Corretores',base.pessoas.filter(r=>aceita(r)&&(!estado.vinculo||r.vinculo===estado.vinculo)&&(!estado.agencia||r.agenciaId===estado.agencia))]];
    }
    function linha(r) {
      const nome=r.nome,empresa=r.tipo==='imobiliaria',conta=empresa||r.vinculo==='autonomo';
      const sub=empresa?[plural(r.total,'corretor','corretores'),r.login && 'Login '+r.login]:r.vinculo==='autonomo'?['Autônomo',r.login&&'Login '+r.login]:[r.empresa,r.titular?'Responsável pela equipe':'Vinculado'];
      const iniciais=nome.split(/\s+/).slice(0,2).map(n=>n.charAt(0)).join('').toLocaleUpperCase('pt-BR');
      return `<article class="cr-linha" data-id="${E(r.id)}"><span class="cr-avatar ${empresa?'cr-avatar-empresa':''}" aria-hidden="true">${E(iniciais)}</span>
        <div class="cr-ident"><h4>${E(nome)}</h4><p>${E(sub.filter(Boolean).join(' · '))}</p></div>
        <span class="cr-status ${r.situacao==='Acesso ativo'?'cr-ativo':['Sem acesso','Senha pendente'].includes(r.situacao)?'cr-pendente':''}">${E(r.situacao)}</span>
        <div class="cr-atalhos">${empresa?'<button type="button" data-acao="equipe">Ver equipe</button>':''}${conta&&!somenteConsulta?`<button type="button" data-acao="acesso"${r.acessoProtegido?' disabled title="'+E(r.acessoProtegido)+'"':''}>Gerenciar acesso</button>`:''}
        <details class="cr-menu"${somenteConsulta?' hidden':''}><summary aria-label="Ações para ${E(nome)}">Ações <span aria-hidden="true">▾</span></summary><div>
          <button type="button" data-acao="editar">Editar cadastro</button>
          <button type="button" class="cr-perigo-texto" data-acao="excluir"${r.exclusaoProtegida?' disabled title="'+E(r.exclusaoProtegida)+'"':''}>Excluir cadastro</button></div></details></div></article>`;
    }
    function listar() {
      if(!base)return;
      const grupos=filtrar();
      lista.innerHTML=grupos.map(([titulo,rows])=>`<section class="cr-grupo"><header><h3>${titulo}</h3><span aria-label="${rows.length} registros">${rows.length}</span></header>${rows.length?rows.map(linha).join(''):'<p class="cr-vazio">Nenhum cadastro encontrado nesta lista.</p>'}</section>`).join('');
      const contas=[...base.agencias,...autonomos()];
      $('.cr-indicadores').innerHTML=[
        ['Imobiliárias',base.agencias.length],['Autônomos',autonomos().length],
        ['Corretores cadastrados',base.pessoas.length],['Acessos ativos',contas.filter(r=>r.situacao==='Acesso ativo').length],
        ['Equipes sem senha definida',base.agencias.filter(a=>a.situacao==='Acesso ativo'&&!a.temSenhaEquipe).length]
      ].map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('');
      const total=grupos.reduce((n,g)=>n+g[1].length,0);
      lista.setAttribute('aria-label',`${plural(total,'cadastro encontrado','cadastros encontrados')}`);
    }
    function filtros() {
      if(!base)return;
      const pessoas=estado.vista==='pessoas';
      $('.cr-filtros').innerHTML=`<label class="cr-busca">Buscar ${pessoas?'corretor':'cadastro'}<input type="search" data-filtro="busca" placeholder="${pessoas?'Nome do corretor ou imobiliária':'Nome ou login'}" value="${E(estado.busca)}"></label>
        ${pessoas?`<label>Vínculo<select data-filtro="vinculo">${opt('','Todos',estado.vinculo)}${opt('vinculado','Vinculado a imobiliária',estado.vinculo)}${opt('autonomo','Autônomo',estado.vinculo)}</select></label>
        <label>Imobiliária<select data-filtro="agencia"${estado.vinculo==='autonomo'?' disabled':''}>${opt('','Todas',estado.agencia)}${base.agencias.map(a=>opt(a.id,a.nome,estado.agencia)).join('')}</select></label>`:''}
        <label>Situação<select data-filtro="acesso">${['','Acesso ativo',...(pessoas?['Senha pendente']:[]),'Sem acesso','Acesso bloqueado','Inativo'].map(v=>opt(v,v||'Todas as situações',estado.acesso)).join('')}</select></label>
        <button type="button" class="cr-limpar" data-limpar${estado.busca||estado.vinculo||estado.agencia||estado.acesso?'':' hidden'}>Limpar filtros</button>`;
      host.querySelectorAll('[data-vista]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vista===estado.vista)));
      listar();
    }
    function mudarVista(vista,agencia='') {
      Object.assign(estado,{vista,busca:'',vinculo:agencia?'vinculado':'',agencia,acesso:''});
      msg('');filtros();
    }
    async function carregar(mensagem='') {
      const token=++versao;
      if(!base){lista.innerHTML='<p class="cr-vazio" role="status">Carregando cadastros…</p>';host.querySelectorAll('[data-novo]').forEach(b=>b.disabled=true);}
      try {
        const res=await consulta({operacao:'listar'});
        if(token!==versao||!host.isConnected)return;
        if(!Array.isArray(res.agencias)||!Array.isArray(res.pessoas)) throw Error('A consulta devolveu uma lista incompleta.');
        base=res;host.querySelectorAll('[data-novo]').forEach(b=>b.disabled=false);
        filtros();msg(mensagem);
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
    async function enviar(form,payload,feito,r) {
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
        busy=false;dialog.close();w.DiamondRede?.invalidar();await carregar(feito);
        if(host.isConnected){atualizarResultados?.();STORE.pull().catch(()=>{});}
      }catch(e){
        erro.textContent=e.message;
        if([404,409].includes(e.status)&&/mudou|removido/.test(e.message))erro.insertAdjacentHTML('beforeend',' <button type="button" class="btn-mini" data-reler>Atualizar lista</button>');
      }finally{busy=false;botoes.forEach(b=>b.disabled=false);form.removeAttribute('aria-busy');}
    }
    function editor(tipo,r) {
      const empresa=tipo==='imobiliaria',novo=!r,id=r?.id||crypto.randomUUID();
      const titulo=(novo?'Cadastrar ':'Editar ')+(empresa?'imobiliária':'corretor');
      const rel=r?.vinculo||'vinculado';
      const opcoes=base.agencias.map(a=>opt(a.id,a.nome,r?.agenciaId||estado.agencia)).join('');
      const form=janela(titulo,`<div class="cr-campos">${campo('nome',empresa?'Nome da imobiliária':'Nome completo',r?.nome,'text',`required maxlength="${empresa?100:60}" autofocus`)}
        ${campo('telefone','Telefone',r?.telefone,'tel','maxlength="32"')}${empresa?campo('responsavel','Nome do responsável',r?.responsavel):''}</div>
        ${empresa?'':`<fieldset class="cr-vinculos"><legend>Vínculo do corretor</legend><label><input type="radio" name="vinculo" value="vinculado" ${rel==='vinculado'?'checked':''}>Vinculado a imobiliária</label><label><input type="radio" name="vinculo" value="autonomo" ${rel==='autonomo'?'checked':''}>Autônomo</label></fieldset>
          <label data-agencia>Imobiliária<select name="agenciaId"><option value="">Selecione a imobiliária</option>${opcoes}</select></label>`}
        ${novo?`<details data-login-novo><summary>Configurar acesso agora</summary>${senhas(null,empresa,true)}</details>`:''}
        <details><summary>Dados complementares</summary><div class="cr-campos">${campo('instagram','Instagram',r?.instagram,'text','maxlength="100"')}${empresa?campo('endereco','Endereço',r?.endereco,'text','maxlength="220"'):''}<label>Foto de perfil<input type="file" name="foto" accept="image/jpeg,image/png,image/webp"></label>${novo?'':'<label class="cr-check"><input type="checkbox" name="removerFoto"> Remover foto atual</label>'}</div></details>
        ${r?.situacao==='Inativo'?'<label class="cr-check"><input type="checkbox" name="reativar"> Reativar cadastro</label>':''}`,salvarBtn(novo?'Criar cadastro':'Salvar alterações'));
      const ajustar=()=>{
        const vinculado=!empresa && form.elements.vinculo.value==='vinculado';
        const a=form.querySelector('[data-agencia]');
        if(a){a.hidden=!vinculado;form.elements.agenciaId.disabled=!vinculado;form.elements.agenciaId.required=vinculado;}
        const box=form.querySelector('[data-login-novo]');
        if(box){box.hidden=vinculado;box.querySelectorAll('input').forEach(i=>i.disabled=vinculado);}
      };
      ajustar();form.querySelectorAll('[name=vinculo]').forEach(el=>el.onchange=ajustar);
      form.elements.nome.focus();
      form.onsubmit=async e=>{
        e.preventDefault();if(busy)return;
        const data=new FormData(form),dados={tipo};
        for(const [key,val] of data)if(typeof val==='string')dados[key]=val;
        dados.reativar=data.has('reativar');
        const file=data.get('foto');
        try{
          if(data.has('removerFoto'))dados.foto='';
          if(file?.size)dados.foto=await w.DiamondRede.fotoCompacta(file);
          if(dados.senha&&!dados.login)throw Error('Informe um login para usar a senha.');
          await enviar(form,{operacao:'salvar',id,revisao:r?.revisao,dados},novo?'Cadastro criado.':'Cadastro atualizado.',r);
        }catch(err){form.querySelector('.cr-erro').textContent=err.message;}
      };
    }
    function acesso(r) {
      const empresa=r.tipo==='imobiliaria',equipe=empresa?base.pessoas.filter(p=>p.agenciaId===r.id&&p.situacao!=='Inativo'&&p.situacao!=='Sem acesso'):[];
      const atual=equipe.find(p=>p.titular);
      const form=janela('Gerenciar acesso',`<h3>${E(r.nome)}</h3>${senhas(r,empresa)}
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
      form.onsubmit=e=>{e.preventDefault();if(!historico){fechar();mudarVista('pessoas',r.id);return;}
        if(inativar)enviar(form,{operacao:'inativar',id:r.id,revisao:r.revisao},'Cadastro inativado. O histórico está disponível.',r);};
    }
    host.addEventListener('input',e=>{
      if(e.target.dataset.filtro!=='busca')return;
      estado.busca=e.target.value;listar();$('[data-limpar]').hidden=!(estado.busca||estado.vinculo||estado.agencia||estado.acesso);
    });
    host.addEventListener('change',e=>{
      const f=e.target.dataset.filtro;
      if(!f||f==='busca')return;estado[f]=e.target.value;
      if(f==='vinculo'&&estado.vinculo==='autonomo')estado.agencia='';
      filtros();host.querySelector(`[data-filtro="${f}"]`)?.focus();
    });
    host.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-fechar')){fechar();return;}
      if(b.hasAttribute('data-reler')){fechar();carregar();return;}
      if(b.hasAttribute('data-atualizar')){carregar();return;}
      if(!base)return;
      if(b.dataset.vista){mudarVista(b.dataset.vista);return;}
      if(b.hasAttribute('data-limpar')){mudarVista(estado.vista);$('[data-filtro=busca]').focus();return;}
      if(b.dataset.novo){abertoPor=b;editor(b.dataset.novo);return;}
      const acao=b.dataset.acao,r=acao&&selecionado(b.closest('[data-id]')?.dataset.id);
      if(!r)return;
      if(acao==='equipe'){mudarVista('pessoas',r.id);$('[data-filtro=busca]').focus();return;}
      abertoPor=b.closest('details')?.querySelector('summary')||b;
      b.closest('details')?.removeAttribute('open');
      if(r.protecao){msg(r.protecao);return;}
      if(acao==='editar')editor(r.tipo,r);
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
