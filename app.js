// app.js — UI do Diamond Vendas (corretor + admin)
/* global STORE, PLANO */
(() => {
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const app = () => $('#app');
  const uiIcon = kind => window.DiamondVisual?.icon(kind)||'';
  // há edição NÃO salva na tela? (o pull de 30s não pode re-renderizar e apagar o que a pessoa digitou)
  let _sujo = false;
  const marcarSujo = (sel) => { const el = $(sel); if (!el || el.dataset.sujoOn) return; el.dataset.sujoOn = '1'; el.addEventListener('input', () => { _sujo = true; }); };

  // ---------- formatação ----------
  const fmt = (v, dec = 0) => (v == null || isNaN(v)) ? '—'
    : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: dec, maximumFractionDigits: dec });
  const fmtData = (d) => {
    if (!d) return '—';
    const data = d instanceof Date ? d : new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? d + 'T12:00:00' : d);
    return isNaN(data) ? '—' : data.toLocaleDateString('pt-BR');
  };
  const pct = (v) => ((v || 0) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
  const pctStr = (v) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; // v já em pontos percentuais (ex.: 20)
  const telDigits = (t) => String(t || '').replace(/\D/g, '');
  const telWa = (t) => { const d = telDigits(t); return d.length >= 12 ? d : d.length >= 10 ? '55' + d : d; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  // Preço materializado acompanha a unidade mesmo se a configuração em cache
  // ainda for da tabela antiga ou a unidade passar a reservada/vendida.
  const valorTabela = (u, cfg) => (u.precoBase || 0) * (u.precoVersao ? 1 : (1 + ((cfg && cfg.reajuste) || 0)));
  const valorNegociadoTabela = (u, cfg) => valorTabela(u, cfg) * (1 - (u.desconto || 0));
  // ACESSO CLIENTE: só a tabela (unidade/andar/área/status) e a apresentação do prédio.
  // O que fica liberado é configurável em ADM → Config. Nada de CRM, proposta, simulador ou reserva.
  const ehCliente = () => (STORE.getUser() || {}).papel === 'cliente';
  const cliCfg = () => ({ precos: true, predio: true, baixarPdf: true, ...(((STORE.getCfg() || {}).cliente) || {}) });
  const tipoDe = (u) => String(u.unidade).toUpperCase() === 'LOJA' ? 'LOJA' : String(u.unidade).slice(-2);
  const fotoDe = (u, cfg, quartos = 1) => window.DiamondProposta.fotoPlanta(u, cfg, quartos);
  const quartosLabel = q => q === 2 ? '2 quartos' : q === 1 ? '1 quarto' : '';
  function dadosQuartos(u, cfg, escolha, base) {
    const quartos = window.DiamondProposta.quartos(u, escolha);
    return { quartos, acrescimoQuartos: window.DiamondProposta.adicionalQuartos(u, quartos), valorBaseQuartos: base, fotoPlantaId: fotoDe(u, cfg, quartos) };
  }
  function itensQuartos(p) {
    const quartos = window.DiamondProposta.quartos({unidade:p.unidade}, p.quartos);
    return quartos ? [{rotulo:'Apartamento',valor:quartosLabel(quartos)}, ...(quartos === 2 ? [{rotulo:'Acréscimo de 2 quartos',valor:fmt(p.acrescimoQuartos ?? 15000,2)}] : [])] : [];
  }
  function quartosHTML(u, escolha) {
    const q = window.DiamondProposta.quartos(u, escolha);
    if (!q) return '';
    return `<fieldset class="proposta-quartos"><legend>Escolha a planta do apartamento</legend><div class="quartos-opcoes">${[1,2].map(n=>`<button type="button" class="quartos-btn ${q===n?'on':''}" data-quartos="${n}" aria-pressed="${q===n}"><strong>${quartosLabel(n)}</strong><span>${n===2?'+ '+fmt(15000):'Valor atual'}</span></button>`).join('')}</div><p class="nota">${q===2?'O valor da proposta inclui o acréscimo de '+fmt(15000)+'.':'Planta de 1 quarto, sem acréscimo.'}</p></fieldset>`;
  }
  function plantaHTML(u,cfg,q) {
    const foto = fotoDe(u,cfg,q);
    return `<div class="sim-foto${foto?' zoomavel':' sem-planta'}" data-fotoid="${esc(foto)}">${foto?'<span class="foto-zoom">🔍</span>':`<span class="planta-pendente">${q===2?'Planta de 2 quartos a cadastrar':'Planta a cadastrar'}</span>`}</div>`;
  }
  function ligarQuartos(mudar) {
    $$('[data-quartos]').forEach(b=>b.onclick=()=>mudar(Number(b.dataset.quartos)));
  }

  // Consulta do registro original: nunca recalcula, salva ou associa por nome.
  const rotaRegistro = (tipo, id) => '#/' + tipo + '/' + encodeURIComponent(id) + '?voltar=' + encodeURIComponent(location.hash);
  function voltaRegistro(padrao) {
    const volta = new URLSearchParams(location.hash.split('?')[1] || '').get('voltar') || '';
    return volta.length < 1800 && /^#\/[a-z0-9_/%.-]+(?:\?[^#\r\n]*)?$/i.test(volta) ? volta : padrao;
  }
  function clienteReferencias(cliente, propostas, envios) {
    const enviados = envios.filter((e) => e.leadId === cliente.id);
    const ids = new Set(enviados.map((e) => e.propostaId).filter(Boolean));
    return { envios: enviados, propostas: propostas.filter((p) => p.leadId === cliente.id || (!p.leadId && ids.has(p.id))) };
  }
  function listaPropostasHTML(propostas) {
    if (!propostas.length) return '<p class="nota">Nenhuma proposta vinculada neste acesso.</p>';
    return '<div class="registro-lista">' + propostas.slice().sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''))).map((p) => `
      <a class="registro-item" href="${esc(rotaRegistro('proposta', p.id))}">
        <span class="registro-icone" aria-hidden="true">📄</span><span class="registro-texto"><strong>${esc(p.cliente || 'Sem nome')} · Unidade ${esc(p.unidade)}</strong><small>${fmtData(p.criadoEm)} · ${esc(p.formaLabel || (p.forma === 'scp' ? 'SCP' : p.forma) || 'Proposta')} · ${esc(p.corretor || 'Corretor não informado')}</small></span>
        <b>${fmt(p.neg, 2)}</b><span aria-hidden="true">›</span>
      </a>`).join('') + '</div>';
  }
  function listaEnviosHTML(envios) {
    if (!envios.length) return '<p class="nota">Nenhum envio vinculado a este registro.</p>';
    return '<div class="registro-lista">' + envios.slice().sort((a, b) => String(b.em || '').localeCompare(String(a.em || ''))).map((e) => {
      const ultimo = (e.eventos || []).filter((ev) => ['interesse', 'duvida'].includes(ev.tipo)).sort((a, b) => String(b.em).localeCompare(String(a.em)))[0];
      const proposta = STORE.getPropostas().find((p) => p.id === e.propostaId);
      return `<div class="registro-item"><span class="registro-icone" aria-hidden="true">↗</span><span class="registro-texto"><strong>Envio ${e.numero ? '#' + esc(e.numero) : 'sem número'} · ${fmtData(e.em)}</strong><small>${esc(e.cliente || '')} · ${e.views || 0} abertura(s)${ultimo ? ' · ' + (ultimo.tipo === 'duvida' ? 'Dúvida' : 'Interesse') + ' em ' + fmtData(ultimo.em) : ' · sem resposta registrada'}</small><small>Referência ${esc(String(e.id).slice(-8))}${proposta ? '' : ' · vínculo com proposta pendente'}</small></span><div class="registro-acoes">${proposta && location.hash.split('?')[0] !== '#/proposta/' + encodeURIComponent(proposta.id) ? `<a class="btn-mini" href="${esc(rotaRegistro('proposta', proposta.id))}">Proposta</a>` : ''}<a class="btn-mini" target="_blank" rel="noopener" href="${esc(window.P_URL + '/' + encodeURIComponent(e.id) + '?pdf=1&preview=1')}">Prévia do PDF</a></div></div>`;
    }).join('') + '</div>';
  }
  function condicoesSalvasHTML(p) {
    const i = p.inp || {};
    const linhas = [];
    const add = (rotulo, valor) => { if (valor !== undefined && valor !== null && valor !== '') linhas.push(`<div><dt>${esc(rotulo)}</dt><dd>${esc(valor)}</dd></div>`); };
    for(const item of itensQuartos(p))add(item.rotulo,item.valor);
    if(p.vaga)add('Vaga de garagem', vagaTexto(p.vaga));
    if(p.tabela){add('Tabela escolhida',p.tabela.versao||'Versão não registrada');add('Data da tabela',p.tabela.dataTabela||'Não registrada');}
    if(i.semComissao===true)add('Comissão','Sem comissão');
    else if(i.corretagemPct!=null)add('Comissão',pctStr(i.corretagemPct)+' · '+(i.quemPagaCorretagem||'Construtora'));
    if (p.forma === 'scp') {
      add('Modalidade', 'SCP');
      // propostas antigas guardam desc10/p12/p2412 (10% e 12 fixos); as novas guardam o número digitado
      const pct = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
      if (i.descPct != null) add('Desconto', i.descPct > 0 ? pct(i.descPct) : 'Sem desconto');
      else add('Desconto', i.desc10 == null ? 'Não informado' : i.desc10 ? '10%' : 'Sem desconto');
      if (i.p12) add('Opção registrada', (i.nParc || 12) + 'x sem juros');
      if (i.p2412) { const f = i.nFix || 12, c = i.nCor || 12; add('Opção registrada', `${f} + ${c} parcelas · correção a partir da ${f + 1}ª`); }
      if (i.corr !== undefined && i.corr !== '') add('Corretagem', i.corr + '%');
    } else {
      add('Modalidade', p.formaLabel || p.forma);
      if (i.entradaPct != null) add('Entrada', i.entradaPct + '%');
      if (i.finalPct != null) add('Parcela final', i.finalPct + '%');
      add('Parcelas', i.nParcelas);
      add('Balões', i.balQtde);
      if (i.balQtde > 0) { add('Valor de cada balão', fmt(i.balValor, 2)); add('Primeiro balão (mês)', i.balPrimeiro); add('Intervalo (meses)', i.balIntervalo); }
      add('Parcela final (mês)', i.chavesMes);
      add('Índice', i.indice);
      if (i.dataProposta) add('Data-base', fmtData(i.dataProposta));
      add('Dia de vencimento', i.diaVenc);
    }
    return `<dl class="registro-dados">${linhas.join('')}</dl><p class="nota">Condições salvas na época. Consulte o PDF enviado para o cronograma completo.</p>`;
  }
  async function carregarConexoes(pintar) {
    const rota = location.hash;
    try { const envios = await STORE.listEnvios(); if (location.hash === rota) pintar(envios); }
    catch (e) { if (location.hash === rota && $('#registro-conexoes')) $('#registro-conexoes').innerHTML = '<p class="aviso">Não foi possível consultar os vínculos. ' + esc(e.message) + '</p><button class="btn-mini" id="registro-retentar">Tentar novamente</button>'; const b = $('#registro-retentar'); if (b) b.onclick = () => carregarConexoes(pintar); }
  }
  async function vProposta(id) {
    let p = STORE.getPropostas().find((x) => x.id === id);
    const requestedRoute=location.hash;
    if(!p && STORE.api){try{
      app().innerHTML='<p role="status">Consultando proposta…</p>';
      let after=null;const seen=new Set();
      do {const r=await STORE.api('listPropostas',{after,comoCorretor:STORE.getUser()?.corretorAtivo?.nome||''});
        if(location.hash!==requestedRoute)return;
        if(!Array.isArray(r.propostas))throw Error('Resposta da consulta incompleta.');
        p=r.propostas.find(x=>x.id===id);after=r.nextAfter||null;
        if(after&&seen.has(after))throw Error('Não foi possível concluir a consulta.');
        seen.add(after);
      } while(!p&&after);
    }catch(e){if(location.hash===requestedRoute)app().innerHTML='<p role="alert">Não foi possível consultar a proposta. '+esc(e.message)+'</p>';return;}}
    const volta = voltaRegistro(STORE.podeVerPainel() ? '#/admin/historico' : '#/historico');
    if (!p) { app().innerHTML = `<div class="vazio">Proposta não localizada neste acesso. <a href="${esc(volta)}">Voltar</a></div>`; return; }
    const u = STORE.unidadePorId(p.unidadeId);
    app().innerHTML = `<section class="registro">
      <a class="volta" href="${esc(volta)}">← Voltar à consulta</a>
      <header class="registro-top"><div class="dv-record-title">${uiIcon(location.hash.split('/')[1])}<div><span class="registro-kicker">Proposta original · ${fmtData(p.criadoEm)}</span><h1>${esc(p.cliente || 'Cliente não informado')}</h1><p>Unidade ${esc(p.unidade)} · ${esc(p.formaLabel || (p.forma === 'scp' ? 'SCP' : p.forma) || 'Proposta')}</p></div></div><div class="registro-valor"><small>Valor registrado</small><strong>${fmt(p.neg, 2)}</strong></div></header>
      <nav class="registro-acoes" aria-label="Navegação da proposta">${window.ComercialStore?.podeAcessar() ? '<button id="rede-envio" class="btn-mini">Confirmar envio ao cliente</button>' : ''}${podeSimularCompleto() && u && p.forma !== 'scp' ? `<a class="btn-mini" href="#/sim/${encodeURIComponent(u.id)}?editar=${encodeURIComponent(p.id)}">Editar no simulador</a>` : ''}${u ? `<a class="btn-mini" href="${esc(rotaRegistro('conexoes', u.id))}">⌂ Histórico da unidade</a><span class="registro-status">Unidade hoje: ${esc(u.status)}</span>` : '<span class="registro-status">Unidade não localizada</span>'}</nav>
      <div class="registro-grade"><section class="painel"><h2>Condições da proposta</h2>${condicoesSalvasHTML(p)}</section><section class="painel"><h2>Atendimento</h2><dl class="registro-dados"><div><dt>Corretor original</dt><dd>${esc(p.corretor || 'Não informado')}</dd></div><div><dt>Empresa</dt><dd>${esc(p.corretorEmpresa || 'Não informada')}</dd></div><div><dt>Telefone do cliente</dt><dd>${esc(p.clienteTel || 'Não informado')}</dd></div></dl><p class="nota">Esta consulta preserva os valores e a autoria do registro original.</p></section></div>
      <section class="painel"><h2>Cliente e envios vinculados</h2><div id="registro-conexoes"><p class="nota">Consultando vínculos…</p></div></section>
    </section>`;
    window.DiamondRede?.confirmarEnvio($('#rede-envio'),p);
    await carregarConexoes((envios) => {
      const lista = envios.filter((e) => e.propostaId === p.id);
      const ids = new Set([p.leadId, ...lista.map((e) => e.leadId)].filter(Boolean));
      const clientes = STORE.getLeads().filter((l) => ids.has(l.id));
      $('#registro-conexoes').innerHTML = `<div class="registro-acoes">${clientes.length ? clientes.map((l) => `<a class="btn-mini" href="${esc(rotaRegistro('cliente', l.id))}">👤 ${esc(l.cliente)}</a>`).join('') : '<span class="registro-status">Vínculo com cliente pendente</span>'}</div>${listaEnviosHTML(lista)}`;
    });
  }
  async function vCliente(id) {
    let l = STORE.getLeads().find((x) => x.id === id);
    const requestedRoute=location.hash;
    if(STORE.api){try{app().innerHTML='<p role="status">Consultando cliente…</p>';const r=await STORE.api('listLeads',{comoCorretor:STORE.getUser()?.corretorAtivo?.nome||''});if(location.hash!==requestedRoute)return;if(!Array.isArray(r.leads))throw Error('Resposta da consulta incompleta.');l=r.leads.find(x=>x.id===id);}catch(e){if(location.hash===requestedRoute)app().innerHTML='<p role="alert">Não foi possível consultar o cliente. '+esc(e.message)+'</p>';return;}}
    const volta = voltaRegistro('#/clientes');
    if (!l) { app().innerHTML = `<div class="vazio">Cliente não localizado neste acesso. <a href="${esc(volta)}">Voltar</a></div>`; return; }
    const unidade = STORE.getUnidades().find((u) => String(u.unidade) === String(l.unidade));
    const crm = STORE.podeVerPainel() ? '#/admin/clientes' : '#/clientes';
    app().innerHTML = `<section class="registro"><a class="volta" href="${esc(volta)}">← Voltar à consulta</a><header class="registro-top"><div class="dv-record-title">${uiIcon(location.hash.split('/')[1])}<div><span class="registro-kicker">Cliente · ${esc(estLab(l.estagio))}</span><h1>${esc(l.cliente)}</h1><p>${esc(l.corretorNome || 'Responsável não informado')}${l.empresaNome ? ' · ' + esc(l.empresaNome) : ''}</p></div></div><div class="registro-acoes">${STORE.podeVerPainel()?'<button type="button" class="btn-lime" id="cliente-editar-dados">Editar dados</button>':''}<a class="btn-mini" href="${crm}?cliente=${encodeURIComponent(l.id)}">Ver atendimento</a></div></header>
      <div class="registro-grade"><section class="painel"><h2>Próximo passo</h2><p class="registro-proximo">${l.proximoContato ? 'Retorno em ' + fmtData(l.proximoContato) : 'Definir o próximo contato no CRM'}</p><p>${esc(l.obs || 'Sem observações registradas.')}</p></section><section class="painel"><h2>Informações do cliente</h2><dl class="registro-dados"><div><dt>Primeiro contato</dt><dd>${fmtData(l.primeiroContato)}</dd></div><div><dt>Telefone</dt><dd>${esc(l.clienteTel || 'Não informado')}</dd></div><div><dt>Unidade de interesse</dt><dd>${esc(l.unidade || 'Não informada')}</dd></div>${Object.entries({'E-mail':l.cadastro?.email,'CPF / CNPJ':l.cadastro?.documento,'Endereço':l.cadastro?.endereco,'Cidade / UF':[l.cadastro?.cidade,l.cadastro?.uf].filter(Boolean).join(' / '),'CEP':l.cadastro?.cep,'Observações do cadastro':l.cadastro?.observacoes}).map(([label,value])=>`<div class="cliente-cadastro-dados"><dt>${esc(label)}</dt><dd>${esc(value||'Não informado')}</dd></div>`).join('')}</dl>${unidade ? `<a class="btn-mini" href="${esc(rotaRegistro('conexoes', unidade.id))}">⌂ Histórico da unidade</a>` : ''}</section></div>
      <section class="painel"><h2>Propostas e envios</h2><div id="registro-conexoes"><p class="nota">Consultando vínculos…</p></div></section></section>`;
    if($('#cliente-editar-dados'))$('#cliente-editar-dados').onclick=()=>window.DiamondClienteEditor.abrir({clienteId:l.id,onSaved:()=>{toast('Dados do cliente salvos ✓');vCliente(id);}});
    await carregarConexoes((envios) => { const refs = clienteReferencias(l, STORE.getPropostas(), envios); $('#registro-conexoes').innerHTML = listaPropostasHTML(refs.propostas) + '<h3>Envios deste cliente</h3>' + listaEnviosHTML(refs.envios); });
  }
  async function vConexoesUnidade(id) {
    let u = STORE.unidadePorId(id);
    const gestao=STORE.podeVerPainel(),route=location.hash;
    let warning='';
    if(gestao&&STORE.api){
      app().innerHTML='<p role="status">Consultando unidade…</p>';
      try{const r=await STORE.api('reservasPainel',{operacao:'listar'});if(location.hash!==route)return;if(!Array.isArray(r.unidades))throw Error('Consulta incompleta.');u=r.unidades.find(x=>String(x.id)===String(id));}
      catch(e){if(location.hash!==route)return;warning='Não foi possível atualizar a unidade. Exibindo o último registro disponível: '+e.message;}
    }
    if (!u) { app().innerHTML = '<p class="vazio">Unidade não localizada.</p>'; return; }
    const propostas = STORE.getPropostas().filter((p) => p.unidadeId === id);
    app().innerHTML = `<section class="registro"><a class="volta" href="${esc(voltaRegistro('#/home'))}">← Voltar à consulta</a><header class="registro-top"><div class="dv-record-title">${uiIcon(location.hash.split('/')[1])}<div><span class="registro-kicker">Histórico da unidade</span><h1>Unidade ${esc(u.unidade)}</h1><p>${esc(u.status)} · ${propostas.length} proposta(s) neste acesso</p></div></div>${u.status === 'Disponível' ? `<a class="btn-lime" href="#/sim/${encodeURIComponent(u.id)}">Nova proposta</a>` : ''}</header>
      ${warning?`<p class="aviso" role="alert">${esc(warning)}</p>`:''}
      ${gestao?`<dl class="unit-facts"><div><dt>${u.status==='Reservado'?'Cliente da reserva':'Comprador registrado'}</dt><dd>${esc(compradorVenda(u,STORE.getLeads()))}<small>Cadastro da unidade ou cliente fechado vinculado à unidade.</small></dd></div><div><dt>Corretor responsável</dt><dd>${esc(u.reserva?.corretor||u.vendedorNome||'Não informado')}<small>${esc(u.reserva?.empresa||u.vendedorEmpresa||'Empresa não informada')}</small></dd></div><div><dt>${u.status==='Reservado'?'Prazo da reserva':'Situação atual'}</dt><dd>${u.status==='Reservado'?(u.reserva?.prazo?esc(new Date(u.reserva.prazo).toLocaleString('pt-BR')):'Prazo não informado'):esc(u.status)}</dd></div></dl><nav class="registro-acoes" aria-label="Gerenciar unidade"><a class="btn-mini" href="#/admin/vendas?busca=${encodeURIComponent(u.unidade)}">Gerenciar unidade</a>${u.status==='Reservado'?`<a class="btn-mini" href="#/admin/reservas?unidade=${encodeURIComponent(u.id)}&filtro=${!Number.isFinite(Date.parse(u.reserva?.prazo))?'incompletas':Date.parse(u.reserva.prazo)<=Date.now()?'vencidas':'ativas'}">Controlar esta reserva</a>`:''}<a class="btn-mini" href="#/admin/historico?unidade=${encodeURIComponent(u.unidade)}">Consultar todas as propostas</a></nav>`:''}
      <section class="painel"><h2>Propostas registradas</h2><p class="nota">Uma proposta é uma negociação e não comprova a compra da unidade.</p>${listaPropostasHTML(propostas)}</section>
      <section class="painel"><h2>Envios desta unidade</h2><div id="registro-conexoes"><p class="nota">Consultando vínculos…</p></div></section></section>`;
    await carregarConexoes((envios)=>{const ids=new Set(propostas.map(p=>p.id));const rows=envios.filter(e=>ids.has(e.propostaId)||String(e.unidade)===String(u.unidade));$('#registro-conexoes').innerHTML=listaEnviosHTML(rows);});
  }

  function toast(msg, erro) {
    const t = document.createElement('div');
    t.className = 'toast' + (erro ? ' erro' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('on'));
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 400); }, 3200);
  }

  // ---------- fotos (carrega deduplicado por fileId; cache em IndexedDB) ----------
  function ativarFotos() {
    const els = $$('[data-fotoid]').filter((el) => el.dataset.fotoid);
    const porFid = {};
    els.forEach((el) => { (porFid[el.dataset.fotoid] = porFid[el.dataset.fotoid] || []).push(el); });
    Object.keys(porFid).forEach((fid) => {
      STORE.obterFoto(fid).then((f) => {
        if (!f) return;
        porFid[fid].forEach((el) => {
          el.style.backgroundImage = `url(data:${f.mime};base64,${f.base64})`;
          el.classList.add('tem-foto');
        });
      });
    });
  }

  // ---------- header ----------
  const telaComMenuRecolhido=window.matchMedia?.('(max-width:760px)');
  telaComMenuRecolhido?.addEventListener?.('change',({matches})=>{
    const nav=document.querySelector('#topo .gestao-nav');
    if(nav && location.hash.startsWith('#/comercial'))nav.open=!matches;
  });
  function renderTopo() {
    const u = STORE.getUser();
    const cfg = STORE.getCfg() || {};
    $('#topo').innerHTML = `
      <div class="topo-in">
        <a class="marca-home" href="#/home" aria-label="Diamond · voltar ao espelho"><img src="wordmark.png" alt="DIAMOND" class="wordmark"></a>
        ${u && u.logoId && u.papel !== 'admin' ? `<img class="topo-logo" id="topo-logo" alt="${esc(u.empresa || 'imobiliária')}">` : ''}
        <div class="topo-info">tabela ${esc(cfg.dataTabela || '')} · ${esc(cfg.versao || '')}</div>
        <div class="topo-dir">
          <span id="sync-badge" class="badge-sync"></span>
          ${u ? `<span class="topo-user">${u.papel === 'admin'
              ? '<span class="topo-nome"><span class="topo-emp">' + esc(u.nome) + ' · </span></span><a href="#/admin/unidades" class="topo-acao">ADM</a>'
              : '<span class="topo-nome"><span class="topo-emp">' + esc(u.nome) + ' · </span>' + (u.corretorAtivo && u.corretorAtivo.nome ? '<b>' + esc(u.corretorAtivo.nome) + '</b>' : '') + '</span>'
                + (u.corretorAtivo && u.corretorAtivo.nome
                    ? (u.ehMaster
                        // O master da Domo também troca de corretor: ele atende junto
                        // com a equipe e precisa emitir proposta em nome de quem vendeu.
                        // Nas outras imobiliárias segue como era (só o 🔑).
                        ? '<span class="tag-master" title="você entrou com a senha de master">🔑</span>'
                          + (STORE.ehDomo() ? ' <a href="#" id="topo-trocar" class="topo-acao">trocar</a>' : '')
                        : ' <a href="#" id="topo-trocar" class="topo-acao">trocar</a>')
                    : '') + (u.ehMaster ? ' <a href="#" id="topo-equipe" class="topo-acao">equipe</a>' : '')}</span>
                 <button class="btn-mini" id="btn-sair">sair</button>` : ''}
        </div>
      </div>${window.DiamondNavegacao?.html({allowed:!!u && STORE.podeVerPainel(),isAdmin:STORE.isAdmin(),comercial:!!window.ComercialStore?.podeAcessar(),hash:location.hash||'#/home'})||''}`;
    const nav = $('#topo .gestao-nav'); if(nav && telaComMenuRecolhido?.matches) nav.removeAttribute('open');
    const tl = $('#topo-logo'); if (tl && u && u.logoId) { STORE.obterFoto(u.logoId).then((f) => { const el = $('#topo-logo'); if (f && el) el.src = `data:${f.mime};base64,${f.base64}`; }); }
    const b = $('#btn-sair'); if (b) b.onclick = () => { STORE.logout(); location.hash = '#/login'; location.reload(); }; // reload zera PII em memória
    const tr = $('#topo-trocar'); if (tr) tr.onclick = (e) => { e.preventDefault(); _trocaPedida = true; STORE.setCorretorAtivo('', ''); _uniDraft = {}; sim = null; location.hash = '#/home'; render(); }; // zera rascunho/PII (o espelho de leads é limpo pelo setCorretorAtivo)
    const eq = $('#topo-equipe'); if (eq) eq.onclick = (e) => { e.preventDefault(); vGerenciarCorretores(); }; // empresa gerencia a própria equipe
    atualizaSync(STORE.status());
  }
  // botão flutuante "Falar com a Domo" — WhatsApp direto com a construtora, com mensagem pronta. Some no login/admin/prédio.
  function montarFabDomo() {
    const antigo = $('#fab-domo'); if (antigo) antigo.remove();
    if (STORE.ehDomo() || STORE.isAdmin()) return;
    const cfg = STORE.getCfg() || {};
    const num = telWa(cfg.contatoWhats || '11972746113');
    const a = document.createElement('a');
    a.id = 'fab-domo'; a.className = 'fab-domo';
    a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent('Olá! Vim pelo site do Edifício Diamond e gostaria de falar com a Domo. 😊');
    a.target = '_blank'; a.rel = 'noopener';
    a.innerHTML = '<span class="fab-ic">💬</span><span class="fab-tx">Falar com a Domo</span>';
    document.body.appendChild(a);
  }
  function atualizaSync(st) {
    // avisos pontuais (chegam só no evento específico, não no poll de 8s → não spammam)
    if (st.conflito) toast('Outro acesso salvou antes. Atualizei para a versão da nuvem — confira o preço.', true);
    if (st.descartado) toast('⚠ Uma alteração não foi aceita pela nuvem. Abra a unidade e salve de novo.', true);
    const el = $('#sync-badge'); if (!el) return;
    const erroTxt = st.motivo === 'auth' ? 'sessão expirou' : st.motivo === 'leitura' ? 'atualização falhou' : 'não salvou';
    const map = {
      checking: ['↻', 'verificando nuvem', 'pend'],
      ok: ['●', 'nuvem ok', 'ok'], pending: ['↻', st.pendentes + ' pendente(s)', 'pend'],
      offline: ['✕', 'offline', 'off'], erro: ['⚠', erroTxt, 'erro'],
    };
    const [ico, txt, cls] = map[st.estado] || map.ok;
    el.className = 'badge-sync ' + cls;
    el.innerHTML = ico + ' <span class="sync-txt">' + txt + '</span>';
    el.title = st.estado === 'erro'
      ? (st.motivo === 'auth'
          ? 'Sua sessão expirou. Toque aqui para tentar reenviar; se não resolver, saia e entre de novo.'
          : st.motivo === 'leitura' ? 'Não foi possível buscar atualizações. Os dados exibidos podem estar desatualizados. Toque para tentar novamente.'
          : 'Uma alteração não subiu para a nuvem. Toque para tentar de novo.')
      : (st.ultimaAtualizacao ? 'Última atualização completa: ' + new Date(st.ultimaAtualizacao).toLocaleString('pt-BR') : 'Aguardando a primeira atualização completa.');
    el.setAttribute('role', st.estado === 'erro' ? 'button' : 'status');
    if(st.estado === 'erro')el.setAttribute('tabindex','0');else el.removeAttribute('tabindex');
    el.onkeydown = st.estado === 'erro' ? (e) => { if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click();} } : null;
    el.setAttribute('aria-label', txt + '. ' + el.title);
    el.style.cursor = st.estado === 'erro' ? 'pointer' : '';
    el.onclick = st.estado === 'erro'
      ? async () => { toast('Reenviando alterações…'); await STORE.retentarTudo(); await STORE.pull(render); }
      : null;
  }

  // ---------- LOGIN ----------
  function vLogin() {
    app().innerHTML = `
      <div class="login-wrap"><form class="login-card" id="lg-form" autocomplete="on">
        <img src="wordmark.png" class="login-logo" alt="DIAMOND">
        <div class="login-sub">Edifício Diamond · Domo Construtora</div>
        <input id="lg-user" name="username" placeholder="usuário" autocomplete="username" autocapitalize="none" autocorrect="off">
        <input id="lg-pass" name="password" type="password" placeholder="senha" autocomplete="current-password">
        <label class="lg-lembrar"><input type="checkbox" id="lg-lembrar" checked> Manter conectado neste aparelho</label>
        <button id="lg-btn" type="submit" class="btn-lime">Entrar</button>
        <button type="button" class="lg-ajuda" id="lg-ajuda">esqueci minha senha</button>
        <div id="lg-erro" class="lg-erro"></div>
      </form></div>`;
    $('#lg-ajuda').onclick = () => {
      const cfg = STORE.getCfg() || {};
      const num = telWa(cfg.contatoWhats || '11972746113');
      const msg = 'Olá! Esqueci minha senha do sistema do Edifício Diamond. Meu login é: ' + (($('#lg-user').value || '').trim() || '(informe aqui)');
      window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(msg), '_blank');
    };
    const entrar = async (e) => {
      if (e) e.preventDefault();
      $('#lg-erro').textContent = '';
      $('#lg-btn').disabled = true;
      try {
        const sess = await STORE.login($('#lg-user').value, $('#lg-pass').value, $('#lg-lembrar').checked);
        _uniDraft = {}; sim = null; // descarta rascunhos/PII de sessão anterior
        // Login único de corretor: ainda não há nome escolhido → vai direto ao seletor
        // de nomes (não faz pull agora; a sessão real nasce ao clicar no nome).
        if (sess && sess._universal && sess.aguardandoNome) { vEscolherCorretorUniversal(); return; }
        await STORE.pull();
        location.hash = '#/home';
      } catch (err) { $('#lg-erro').textContent = err.message; $('#lg-btn').disabled = false; }
    };
    $('#lg-form').onsubmit = entrar;
  }

  // ---------- PRIMEIRO ACESSO DO MASTER: explica as 2 senhas e cria a da equipe ----------
  function vPrimeiroAcessoMaster() {
    _painelEquipe = true; // fora de rota: o pull de 30s não pode destruir
    $('#topo').innerHTML = '';
    const u = STORE.getUser() || {};
    const nCor = Math.max(0, (u.corretores || []).length - 1);
    app().innerHTML = `
      <div class="login-wrap"><div class="login-card pam-card">
        <img src="wordmark.png" class="login-logo" alt="DIAMOND">
        <div class="pam-tit">🔑 Você é o master da ${esc(u.nome || 'empresa')}</div>
        <div class="pam-txt">A partir de agora existem <b>duas senhas</b> — é o que garante que só você veja os clientes de toda a equipe:</div>
        <div class="pam-box">
          <div class="pam-item"><span class="pam-ic">🔑</span><div><b>Sua senha de master</b><small>É esta que você acabou de usar. Só sua. Dá acesso aos clientes de <b>toda a equipe</b> e à gestão dos corretores.</small></div></div>
          <div class="pam-item"><span class="pam-ic">🔓</span><div><b>Senha da equipe</b><small>${nCor ? 'Os <b>' + nCor + ' corretores</b> entram com ela' : 'Seus corretores entram com ela'} — cada um vê <b>só os próprios clientes</b>. Crie agora:</small></div></div>
        </div>
        <input id="pam-equipe" type="password" placeholder="senha da equipe (mín. 4)" autocomplete="new-password">
        <div class="pam-alerta">⚠️ Seus corretores <b>conhecem a senha que você acabou de usar</b> (era a senha de todos). Se não trocar a sua, eles ainda conseguem entrar como master. Recomendo trocar agora:</div>
        <input id="pam-master" type="password" placeholder="nova senha de master (opcional, recomendado)" autocomplete="new-password">
        <button class="btn-lime" id="pam-ok" style="margin-top:6px">Salvar e continuar</button>
        <div class="pam-rodape">Sem a senha da equipe seus corretores não conseguem entrar — por isso esta tela fica aqui. Depois de criar, ela não aparece mais.</div>
        <div id="pam-erro" class="lg-erro"></div>
      </div></div>`;
    $('#pam-ok').onclick = async () => {
      const eq = ($('#pam-equipe').value || '').trim();
      const mst = ($('#pam-master').value || '').trim();
      const err = $('#pam-erro'); err.textContent = '';
      if (eq.length < 4) { err.textContent = 'A senha da equipe precisa de pelo menos 4 caracteres.'; return; }
      if (mst && mst.length < 4) { err.textContent = 'A nova senha de master precisa de pelo menos 4 caracteres.'; return; }
      if (mst && mst === eq) { err.textContent = 'A senha da equipe e a do master precisam ser diferentes.'; return; }
      const btn = $('#pam-ok'); btn.disabled = true; btn.textContent = 'salvando…';
      try {
        await STORE.setSenhaEquipe(eq);
        if (mst) await STORE.trocarMinhaSenha(mst); // troca a do master (a sessão segue com o hash novo)
        _painelEquipe = false;
        toast('Pronto! Senha da equipe criada ✓');
        location.hash = '#/home'; render();
      } catch (e) { err.textContent = e.message; btn.disabled = false; btn.textContent = 'Salvar e continuar'; }
    };
  }

  // ---------- QUEM ESTÁ ACESSANDO (empresa com login compartilhado) ----------
  function vEscolherCorretor() {
    _painelEquipe = false;
    $('#topo').innerHTML = '';
    const u = STORE.getUser() || {};
    // quem entrou com a senha da EQUIPE não pode se passar pelo master → o 1º (master) fica fora do seletor
    const cors = (u.corretores || []).filter((c) => (c.nome || '').trim()).slice(u.ehMaster ? 0 : 1);
    app().innerHTML = `
      <div class="login-wrap"><div class="login-card quem-card">
        <img src="wordmark.png" class="login-logo" alt="DIAMOND">
        <div class="login-sub">${esc(u.nome || 'Empresa')} · quem está acessando?</div>
        <div class="quem-lista">
          ${cors.length ? cors.map((c, i) => `<button class="quem-btn" data-i="${i}"><span class="quem-ava">${esc((c.nome || '?').trim().charAt(0).toUpperCase())}</span>${esc(c.nome)}${u.ehMaster && i === 0 ? '<span class="quem-master">master</span>' : ''}${c.telefone ? '<span class="quem-tel">' + esc(c.telefone) + '</span>' : ''}</button>`).join('')
            : '<div class="nota" style="text-align:center">Nenhum corretor cadastrado ainda — peça ao responsável (master) para cadastrar você na equipe.</div>'}
        </div>
        <div class="quem-rodape">
          ${u.ehMaster ? '<button class="btn-mini quem-link" id="quem-gerenciar">＋ gerenciar equipe</button>' : ''}
          <button class="btn-mini quem-link" id="quem-sair">sair</button>
        </div>
      </div></div>`;
    $$('.quem-btn').forEach((b) => {
      b.onclick = () => { const c = cors[+b.dataset.i]; _trocaPedida = false; STORE.setCorretorAtivo(c.nome, c.telefone); _uniDraft = {}; sim = null; location.hash = '#/home'; render(); }; // rascunho limpo (o espelho de leads é re-escopado pelo setCorretorAtivo)
    });
    const gq = $('#quem-gerenciar'); if (gq) gq.onclick = () => vGerenciarCorretores();
    $('#quem-sair').onclick = () => { STORE.logout(); location.hash = '#/login'; location.reload(); };
  }

  // ---------- LOGIN ÚNICO: escolher o nome entre TODOS os corretores ----------
  // Chega aqui quem entrou com o usuário "corretor" + a senha única. O elenco (todos
  // os nomes, de todas as imobiliárias) veio no login; ao clicar, a sessão vira a da
  // imobiliária da pessoa como membro de equipe (STORE.entrarComoUniversal).
  function vEscolherCorretorUniversal() {
    _painelEquipe = false;
    $('#topo').innerHTML = '';
    const u = STORE.getUser() || {};
    const elenco = Array.isArray(u.elenco) ? u.elenco.slice() : [];
    const item = (c, i) => `<button class="quem-btn" data-i="${i}"><span class="quem-ava">${esc((c.nome || '?').trim().charAt(0).toUpperCase())}</span><span class="quem-nome">${esc(c.nome)}</span>${c.empresaNome ? '<span class="quem-tel">' + esc(c.empresaNome) + '</span>' : ''}</button>`;
    app().innerHTML = `
      <div class="login-wrap"><div class="login-card quem-card">
        <img src="wordmark.png" class="login-logo" alt="DIAMOND">
        <div class="login-sub">Toque no seu nome</div>
        ${elenco.length > 8 ? '<input id="quem-busca" placeholder="buscar seu nome…" autocomplete="off" style="width:100%;margin:10px 0;padding:12px;border-radius:10px;border:1px solid #333;background:#111;color:#eee">' : ''}
        <div class="quem-lista" id="quem-lista">
          ${elenco.length ? elenco.map(item).join('')
            : '<div class="nota" style="text-align:center">Nenhum corretor cadastrado ainda — peça ao responsável para cadastrar você.</div>'}
        </div>
        <div class="quem-rodape"><button class="btn-mini quem-link" id="quem-sair">sair</button></div>
      </div></div>`;
    const irPara = (c) => { STORE.entrarComoUniversal(c); _uniDraft = {}; sim = null; STORE.pull().finally(() => { location.hash = '#/home'; render(); }); };
    $$('.quem-btn').forEach((b) => { b.onclick = () => irPara(elenco[+b.dataset.i]); });
    const busca = $('#quem-busca');
    if (busca) busca.oninput = () => {
      const q = busca.value.trim().toLowerCase();
      $$('#quem-lista .quem-btn').forEach((b) => {
        const c = elenco[+b.dataset.i];
        const txt = ((c.nome || '') + ' ' + (c.empresaNome || '')).toLowerCase();
        b.style.display = (!q || txt.includes(q)) ? '' : 'none';
      });
    };
    $('#quem-sair').onclick = () => { STORE.logout(); location.hash = '#/login'; location.reload(); };
  }

  // painel de autoatendimento: a EMPRESA gerencia a própria equipe (add/remover corretores + trocar senha).
  // O 1º corretor é o MASTER (responsável): não pode ser removido pela empresa (só pelo admin).
  function vGerenciarCorretores() {
    if (STORE.isAdmin()) { location.hash = '#/admin/corretores'; render(); return; } // admin usa o painel completo
    if (!(STORE.getUser() || {}).ehMaster) { toast('Só o master gerencia a equipe.', true); return; } // servidor também barra
    _painelEquipe = true;
    $('#topo').innerHTML = '';
    const u = STORE.getUser() || {};
    const cors = u.corretores || [];
    const linha = (c, i) => `
      <div class="cor-row" data-master="${i === 0 ? '1' : '0'}" data-nome0="${esc(c.nome || '')}">
        ${i === 0 ? '<span class="master-tag">master</span>' : `<span class="cor-num">${i + 1}</span>`}
        <input class="ce-nome" value="${esc(c.nome || '')}" placeholder="nome" ${i === 0 ? 'disabled title="o master é fixo — só o admin pode alterar"' : ''}>
        <input class="ce-tel" type="tel" inputmode="tel" value="${esc(c.telefone || '')}" placeholder="telefone" ${i === 0 ? 'disabled' : ''}>
        ${i === 0 ? '<span class="cor-fix" title="responsável — não pode ser removido">🔒</span>' : '<button class="cor-del" title="remover corretor">✕</button>'}
      </div>`;
    app().innerHTML = `
      <div class="login-wrap"><div class="login-card quem-card gc-card">
        <img src="wordmark.png" class="login-logo" alt="DIAMOND">
        <div class="login-sub">${esc(u.nome || 'Empresa')} · equipe</div>
        <div class="gc-nota">Edite o <b>nome</b> e o <b>telefone</b> dos corretores, ou remova com ✕. O 1º é o <b>master</b> (responsável) e fica fixo. Toque em <b>salvar equipe</b> ao terminar.</div>
        <div class="cor-rows gc-rows" id="gc-rows">
          ${cors.length ? cors.map(linha).join('') : ''}
          <div class="cor-row cor-novo"><span class="cor-num">+</span><input class="ce-nome" id="gc-nome" placeholder="${cors.length ? 'novo corretor: nome' : 'nome do master (1º corretor)'}"><input class="ce-tel" type="tel" inputmode="tel" id="gc-tel" placeholder="telefone"></div>
        </div>
        ${cors.length ? '' : '<div class="nota" style="text-align:center">nenhum corretor ainda — o 1º que você adicionar será o master</div>'}
        <div class="gc-botoes">
          <button class="btn-mini gc-mais" id="gc-mais">＋ outra linha</button>
          <button class="btn-lime gc-salvar" id="gc-salvar">salvar equipe</button>
        </div>
        <div class="gc-senhas">
          <div class="gc-senha-lin">
            <span class="gc-senha-tag">🔓 senha da equipe</span>
            <input id="gc-eq" type="password" placeholder="nova senha (mín. 4)" autocomplete="new-password">
            <button class="btn-mini" id="gc-eqbtn">trocar</button>
          </div>
          <div class="nota gc-senha-exp">Todos os <b>${Math.max(0, cors.length - 1)} corretores</b> entram com esta. Cada um vê só os próprios clientes.</div>
          <div class="gc-senha-lin">
            <span class="gc-senha-tag master">🔑 sua senha de master</span>
            <input id="gc-senha" type="password" placeholder="nova senha (mín. 4)" autocomplete="new-password">
            <button class="btn-mini" id="gc-senhabtn">trocar</button>
          </div>
          <div class="nota gc-senha-exp">Só sua. Dá acesso aos clientes de <b>toda a equipe</b> e a esta tela.</div>
        </div>
        <div class="gc-logo">
          <div class="gc-logo-tag">🖼️ Logo da sua imobiliária <span class="opcional">(opcional)</span></div>
          <div class="gc-logo-row">
            <div class="gc-logo-preview ${u.logoId ? '' : 'vazia'}" id="gc-logo-preview" data-logoid="${esc(u.logoId || '')}">${u.logoId ? '' : 'sem logo'}</div>
            <div class="gc-logo-acoes">
              <input type="file" id="gc-logo-file" accept="image/png,image/jpeg,image/*" style="display:none">
              <button class="btn-mini" id="gc-logo-btn">${u.logoId ? 'trocar logo' : 'adicionar logo'}</button>
              ${u.logoId ? '<button class="btn-mini gc-logo-del" id="gc-logo-del">remover</button>' : ''}
            </div>
          </div>
          <div class="nota gc-senha-exp">Aparece no rodapé das propostas (PDF), na página que o cliente abre e no topo do sistema. Se não colocar, tudo funciona igual.</div>
        </div>
        <button class="btn gc-concluir" id="gc-voltar">concluir</button>
      </div></div>`;
    const rowsData = () => $$('#gc-rows .cor-row').map((r) => ({ nome: (($('.ce-nome', r) || {}).value || '').trim(), telefone: (($('.ce-tel', r) || {}).value || '').trim() })).filter((c) => c.nome);
    const ligarDel = () => $$('#gc-rows .cor-del').forEach((b) => { b.onclick = () => b.closest('.cor-row').remove(); });
    ligarDel();
    $('#gc-mais').onclick = () => {
      const nova = document.createElement('div'); nova.className = 'cor-row';
      nova.innerHTML = '<span class="cor-num">•</span><input class="ce-nome" placeholder="nome"><input class="ce-tel" type="tel" inputmode="tel" placeholder="telefone"><button class="cor-del" title="remover corretor">✕</button>';
      $('#gc-rows').insertBefore(nova, $('#gc-rows .cor-novo')); ligarDel(); $('.ce-nome', nova).focus();
    };
    // renomeados = linhas cujo nome mudou → o servidor guarda alias p/ os leads antigos não ficarem órfãos
    const renomeadosDoForm = () => $$('#gc-rows .cor-row').map((r) => ({ de: r.dataset.nome0 || '', para: (($('.ce-nome', r) || {}).value || '').trim() }))
      .filter((x) => x.de && x.para && x.de !== x.para);
    const salvar = async () => {
      const btn = $('#gc-salvar'); btn.disabled = true; const txt = btn.textContent; btn.textContent = 'salvando…';
      const dados = rowsData(); const renom = renomeadosDoForm();
      // quem foi removido? (compara os corretores atuais, exceto master, com a lista salva — desconta os renomeados)
      const mapaRenome = {}; renom.forEach((x) => { mapaRenome[x.de] = x.para; });
      const depois = new Set(dados.map((c) => c.nome));
      const removidos = (u.corretores || []).slice(1).map((c) => (c.nome || '').trim()).filter(Boolean)
        .filter((nome) => !depois.has(mapaRenome[nome] || nome));
      try {
        await STORE.setMeusCorretores(dados, renom); toast('Equipe salva ✓');
        if (removidos.length && confirm('Você removeu ' + (removidos.length > 1 ? removidos.length + ' corretores' : '"' + removidos[0] + '"') + '.\n\nEssa pessoa ainda SABE a senha da equipe e pode continuar entrando. Quer trocar a senha da equipe agora para revogar o acesso?')) {
          vGerenciarCorretores();
          setTimeout(() => { const eq = $('#gc-eq'); if (eq) { eq.focus(); eq.scrollIntoView({ block: 'center' }); } }, 60);
          return;
        }
        vGerenciarCorretores();
      }
      catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = txt; }
    };
    $('#gc-salvar').onclick = salvar;
    $('#gc-senhabtn').onclick = async () => {
      const nova = ($('#gc-senha').value || '').trim();
      if (nova.length < 6) { toast('Senha muito curta (mínimo 6).', true); return; }
      const el = $('#gc-senhabtn'); el.disabled = true;
      try { await STORE.trocarMinhaSenha(nova); toast('Sua senha de master foi trocada ✓'); const s = $('#gc-senha'); if (s) s.value = ''; }
      catch (e) { toast(e.message, true); }
      el.disabled = false;
    };
    $('#gc-eqbtn').onclick = async () => {
      const nova = ($('#gc-eq').value || '').trim();
      if (nova.length < 6) { toast('Senha muito curta (mínimo 6).', true); return; }
      const el = $('#gc-eqbtn'); el.disabled = true;
      try { await STORE.setSenhaEquipe(nova); toast('Senha da equipe trocada ✓ — avise os corretores'); const s = $('#gc-eq'); if (s) s.value = ''; }
      catch (e) { toast(e.message, true); }
      el.disabled = false;
    };
    // logo da imobiliária: preview + upload + remover
    (async () => { const pv = $('#gc-logo-preview'); const fid = pv && pv.dataset.logoid;
      if (pv && fid) { const f = await STORE.obterFoto(fid); if (f) pv.style.backgroundImage = `url(data:${f.mime};base64,${f.base64})`; } })();
    const lf = $('#gc-logo-file');
    $('#gc-logo-btn').onclick = () => lf.click();
    lf.onchange = async () => {
      const file = lf.files && lf.files[0]; if (!file) return;
      const btn = $('#gc-logo-btn'); btn.disabled = true; const t = btn.textContent; btn.textContent = 'enviando…';
      try { await STORE.anexarLogo(file); toast('Logo salva ✓'); vGerenciarCorretores(); }
      catch (e) { toast('Erro ao enviar a logo: ' + e.message, true); btn.disabled = false; btn.textContent = t; }
    };
    const ld = $('#gc-logo-del'); if (ld) ld.onclick = async () => {
      if (!confirm('Remover a logo da imobiliária?')) return;
      ld.disabled = true;
      try { await STORE.removerLogo(); toast('Logo removida'); vGerenciarCorretores(); }
      catch (e) { toast(e.message, true); ld.disabled = false; }
    };
    $('#gc-voltar').onclick = () => { _painelEquipe = false; location.hash = '#/home'; render(); };
  }

  // identidade que assina a proposta (admin = ele mesmo; empresa = corretor ativo)
  function ator() {
    const u = STORE.getUser() || {};
    if (u.papel === 'admin') return { nome: u.nome, telefone: u.telefone || '', empresa: u.empresa || '', usuario: u.usuario, papel: 'admin' };
    const a = u.corretorAtivo || {};
    return { nome: a.nome || u.nome, telefone: a.telefone || u.telefone || '', empresa: u.nome || '', usuario: u.usuario, papel: 'corretor' };
  }
  // lista de possíveis autores de uma proposta (p/ o admin escolher no simulador em NOME de qual corretor):
  // o próprio usuário logado + todos os corretores cadastrados das imobiliárias.
  function corretoresParaProposta() {
    const u = STORE.getUser() || {};
    const out = [{ nome: u.nome, usuario: u.usuario, empresa: u.empresa || '', telefone: u.telefone || '', papel: u.papel || 'corretor' }];
    const seen = new Set([(u.usuario || '') + '|' + (u.nome || '')]);
    (STORE.getUsuarios() || []).forEach((e) => {
      if (e.papel === 'admin' || e.papel === 'cliente') return;
      (e.corretores || []).forEach((c) => {
        const nome = (c.nome || '').trim(); if (!nome) return;
        const k = e.usuario + '|' + nome; if (seen.has(k)) return; seen.add(k);
        out.push({ nome, usuario: e.usuario, empresa: e.nome || '', telefone: c.telefone || '', papel: 'corretor' });
      });
    });
    return out;
  }
  const chaveAutor = r => r.chave || (r.usuario || '')+'|'+(r.nome || '');
  function seletorRede(id,draft,aoEscolher) {
    if (!window.ComercialStore?.podeAcessar()) return;
    const el=$('#'+id); if (!el) return;
    const atual=ator(), lista=corretoresParaProposta();
    if(!lista.some(r=>chaveAutor(r)===chaveAutor(atual)))lista.unshift(atual);
    if(draft.autor&&!lista.some(r=>chaveAutor(r)===chaveAutor(draft.autor)))lista.push(draft.autor);
    for(const r of lista)el.add(new Option(corrLabel(r),chaveAutor(r)));
    el.value=chaveAutor(draft.autor||atual);
    el.onchange=()=>{draft.autor=lista.find(r=>chaveAutor(r)===el.value);draft.propostaId=null;draft.criadoEm=null;aoEscolher?.(draft.autor||atual);};
    window.DiamondRede.preencherAutores(el,lista,el.value);
  }
  const autoriaProposta = c => ({corretor:c.nome,corretorUsuario:c.usuario,corretorTel:c.telefone||'',corretorPapel:c.papel,corretorEmpresa:c.empresa||'',...(c.corretorId?{corretorId:c.corretorId}:{})});
  const corrLabel = (r) => r.nome + (r.empresa ? ' · ' + r.empresa : (r.papel === 'admin' ? ' · Domo' : ''));

  // ---------- HOME (espelho) ----------
  const filtros = { busca: '', andar: '', status: '' };
  function vHome() {
    const cfg = STORE.getCfg() || {};
    const cli = ehCliente(); const cc = cliCfg(); // acesso cliente: espelho só-leitura
    if (cli) filtros.verVendidas = true; // cliente vê o quadro completo: disponíveis, reservadas E vendidas
    const uns = STORE.getUnidades().slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1);
    const disp = uns.filter((u) => u.status === 'Disponível');
    const res = uns.filter((u) => u.status === 'Reservado');
    const somaDisp = disp.reduce((s, u) => s + valorNegociadoTabela(u, cfg), 0);
    const resPend = Object.fromEntries(STORE.getReservas().map((r) => [r.unidadeId, r])); // pedidos de reserva pendentes
    const andares = [...new Set(uns.map((u) => u.andar))].sort((a, b) => a - b);

    const vend = uns.filter((u) => u.status === 'Vendido');
    const lista = uns.filter((u) =>
      (!filtros.busca || String(u.unidade).includes(filtros.busca))
      && (filtros.andar === '' || String(u.andar) === filtros.andar)
      && (!filtros.status || u.status === filtros.status)
      // vendidas ficam fora por padrão: são 1/4 da lista e não há o que fazer com elas
      && (filtros.verVendidas || filtros.status === 'Vendido' || u.status !== 'Vendido'));

    const somaRes = res.reduce((s, u) => s + valorNegociadoTabela(u, cfg), 0);
    const somaVend = vend.reduce((s, u) => s + valorNegociadoTabela(u, cfg), 0);
    const chip = (label, arr, soma, status, cls) =>
      `<button class="chip ${cls} ${filtros.status === status ? 'on' : ''}" data-status="${status}">
        ${uiIcon(status==='Disponível'?'key':status==='Reservado'?'calendar':'building')}<span>${label}: <b>${arr.length}</b></span>${podeSimularCompleto() && soma > 0 ? ' · ' + fmt(soma) : ''}</button>`;
    app().innerHTML = `
      ${window.DiamondVisual?.heading('home','Espelho de unidades','Disponibilidade, plantas e tabela comercial.')||''}
      <div class="espelho-top">
        ${STORE.podeVerPainel()?'<a class="btn-crm" href="#/admin/reservas">🔖 Reservar apartamento</a>':''}
        ${cli ? '' : `${ehLoginDomo() ? '<a class="btn-crm" href="#/scp">💠 SCP</a> <a class="btn-crm" href="#/admin/painel">◫ Painel de gestão</a>' : ''}
        ${window.ComercialStore?.podeAcessar() ? '<a class="btn-crm" href="#/comercial">Gestão comercial</a>' : ''}
        ${(STORE.isAdmin() || ehLoginDomo()) ? '<a class="btn-crm" href="#/retorno">📈 Retorno financeiro</a>' : ''}
        ${STORE.podeVerPainel() ? '' : '<a class="btn-crm" href="#/clientes">👥 Clientes</a>'}`}
        ${!cli ? '<button class="btn-baixar" id="baixar-vagas">⬇ Vagas disponíveis (PDF)</button>' : ''}
        ${!cli || cc.baixarPdf ? '<button class="btn-baixar" id="baixar-tabela">⬇ Baixar tabela (PDF)</button>' : ''}
      </div>
      <div class="chips">
        ${chip('Disponíveis', disp, somaDisp, 'Disponível', 'ok')}
        ${chip('Reservadas', res, somaRes, 'Reservado', 'warn')}
        ${chip('Vendidas', vend, somaVend, 'Vendido', 'red')}
        ${!cli || cc.predio ? '<button class="chip chip-predio" id="chip-predio">◆ Apresentação Diamond</button>' : ''}
      </div>
      <div class="filtros">
        <input id="f-busca" placeholder="buscar unidade…" value="${esc(filtros.busca)}">
        <select id="f-andar"><option value="">Todos os andares</option>
          ${andares.map((a) => `<option value="${a}" ${String(a) === filtros.andar ? 'selected' : ''}>${a === 0 ? 'Térreo' : a + 'º andar'}</option>`).join('')}</select>
        <select id="f-status"><option value="">Todos os status</option>
          ${[['Disponível', 'Disponíveis'], ['Reservado', 'Reservadas'], ['Vendido', 'Vendidas']].map(([v, lab]) => `<option value="${v}" ${filtros.status === v ? 'selected' : ''}>${lab}</option>`).join('')}</select>
      </div>
      <div class="lista">
        ${lista.map((u) => {
          const vt = valorNegociadoTabela(u, cfg); // preço EFETIVO (aplica desconto da unidade)
          const temDesc = (u.desconto || 0) > 0;
          const restrito = u.status === 'Reservado' && !STORE.podeVerPainel();
          const pedida = resPend[u.id]; // pedido de reserva pendente → todos veem (evita 2 corretores no mesmo apto)
          const clicavel = !cli && (u.status === 'Disponível' || podeSimularCompleto()); // corretor não abre vendido/reservado; cliente não abre nada
          return `<${clicavel ? 'a' : 'div'} class="lin ${u.status === 'Vendido' ? 'vendido' : u.status === 'Reservado' ? 'reservado' : ''} ${clicavel ? '' : 'lin-travada'}" data-un="${esc(String(u.unidade))}" ${clicavel ? `href="#/sim/${encodeURIComponent(u.id)}"` : ''}>
            <span class="lin-foto" data-fotoid="${fotoDe(u, cfg)}"></span>
            <span class="lin-un">${esc(u.unidade)}</span>
            <span class="lin-info">${u.andar === 0 ? 'Térreo' : u.andar + 'º andar'} · ${u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '—'}</span>
            <span class="lin-preco">${restrito ? '<span class="sem-preco">Valor restrito</span>' : cli
              ? (u.status !== 'Disponível' ? '' /* cliente: sem valor em vendido/reservado */
                  : (cc.precos && u.precoBase ? fmt(vt) + (u.area ? '<small>' + fmt(vt / u.area) + '/m²</small>' : '') : '<span class="sem-preco">consultar</span>'))
              : (u.precoBase ? (temDesc ? '<s class="preco-de">' + fmt(valorTabela(u, cfg)) + '</s> ' : '') + fmt(vt) + (temDesc ? ' <span class="preco-desc">−' + pct(u.desconto) + '</span>' : '') : (u.status === 'Disponível' ? '<span class="sem-preco">consultar</span>' : '')) + (u.precoBase && u.area ? '<small>' + fmt(vt / u.area) + '/m²</small>' : '')}</span>
            ${pedida && u.status === 'Disponível' ? `<span class="badge b-pedida" title="${esc(cli ? 'Reserva solicitada — aguardando confirmação' : pedida.deOutraEmpresa ? 'Outra imobiliária pediu a reserva desta unidade — aguardando a Domo confirmar' : 'Reserva solicitada por ' + (pedida.corretor || '') + ' — aguardando a Domo confirmar')}">⏳ reserva pedida</span>` : `<span class="badge ${u.status === 'Disponível' ? 'b-ok' : u.status === 'Vendido' ? 'b-red' : 'b-warn'}">${u.status}</span>`}
          </${clicavel ? 'a' : 'div'}>`;
        }).join('')}
        ${vend.length && !filtros.status ? `<button class="ver-vendidas" id="ver-vend">${filtros.verVendidas ? '− ocultar as ' + vend.length + ' vendidas' : '+ ver as ' + vend.length + ' vendidas'}</button>` : ''}
      </div>`;
    const vv = $('#ver-vend'); if (vv) vv.onclick = () => { filtros.verVendidas = !filtros.verVendidas; vHome(); };
    $$('.chip').forEach((c) => {
      if (c.id === 'chip-predio') { c.onclick = () => { location.hash = '#/predio'; }; return; }
      c.onclick = () => { filtros.status = filtros.status === c.dataset.status ? '' : c.dataset.status; vHome(); };
    });
    // estado-vazio ÚNICO (evita empilhar 2 mensagens): considera nº de cards, quantos estão visíveis e os filtros ativos
    const atualizaVazio = () => {
      const cards = $$('.lista .lin');
      const visiveis = cards.filter((el) => el.style.display !== 'none').length;
      const q = (filtros.busca || '').trim();
      let msg = '';
      if (!cards.length) msg = (filtros.andar || filtros.status || q) ? 'Nenhuma unidade com esse filtro.' : (uns.length ? 'Nenhuma unidade para mostrar.' : 'Carregando as unidades…');
      else if (!visiveis) msg = q ? 'Nenhuma unidade com "' + q + '".' : 'Nenhuma unidade com esse filtro.';
      let vaz = $('#lista-vazia');
      if (msg) { if (!vaz) { vaz = document.createElement('div'); vaz.id = 'lista-vazia'; vaz.className = 'vazio'; $('.lista').appendChild(vaz); } vaz.textContent = msg; }
      else if (vaz) vaz.remove();
    };
    // busca por unidade: filtra os cards no cliente (sem vHome → sem reconstruir o DOM, recarregar fotos nem chamar pullReservas a cada tecla)
    $('#f-busca').oninput = (e) => {
      filtros.busca = e.target.value; // guarda o estado p/ sobreviver a um vHome posterior (troca de andar/status)
      const q = e.target.value.trim();
      $$('.lista .lin').forEach((el) => { el.style.display = (!q || (el.dataset.un || '').includes(q)) ? '' : 'none'; });
      atualizaVazio();
    };
    atualizaVazio(); // estado inicial (lista vazia por filtro de andar/status, inventário ainda carregando, etc.)
    $('#f-andar').onchange = (e) => { filtros.andar = e.target.value; vHome(); };
    $('#f-status').onchange = (e) => { filtros.status = e.target.value; vHome(); };
    { const bt = $('#baixar-tabela'); if (bt) bt.onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'gerando…';
      try { const { doc, nome } = await gerarTabelaPDF(cfg, uns); doc.save(nome); } catch (err) { toast('Erro ao gerar: ' + err.message, true); }
      b.disabled = false; b.textContent = '⬇ Baixar tabela (PDF)';
    }; }
    const bv=$('#baixar-vagas'); if(bv)bv.onclick=()=>window.DiamondVagasDisponiveis.baixar(bv);
    ativarFotos();
    montarFabDomo();
    // reservas pendentes vêm do servidor: se mudou, repinta o espelho (sem isso o 2º corretor não vê o pedido do 1º)
    // compara por CONTEÚDO (unidade+data+de-outra-empresa), não só quantidade — troca de reserva com mesma contagem também repinta
    const sigRes = (arr) => arr.map((r) => (r.unidadeId || '') + ':' + (r.em || '') + ':' + (r.deOutraEmpresa ? 1 : 0)).sort().join('|');
    const resAntes = sigRes(Object.values(resPend));
    STORE.pullReservas().then((rs) => { if (sigRes(rs) !== resAntes && location.hash.replace(/^#/, '').replace(/^\//, '') === 'home') vHome(); });
  }

  // ---------- UNIDADE (corretor: estática, sem cálculo de venda) ----------
  let _uniDraft = {};
  // O master PEDIU para trocar de corretor. Sem esta marca, o roteador reassume
  // a identidade dele (o 1º da lista) assim que ela fica vazia, e o seletor nunca
  // chegava a aparecer. Vive só na memória: recarregar a página volta ao master.
  let _trocaPedida = false;
  let _painelEquipe = false; // true enquanto o painel de equipe (fora de rota) está aberto — evita o pull de 30s destruí-lo
  const vagaTexto = v => v ? v.codigo + ' · ' + v.pavimento : 'A escolher';
  function vagaHTML(id, d) {
    return `<details class="proposta-vaga" id="${id}"><summary>Vaga de garagem · <span id="${id}-resumo">${esc(vagaTexto(d.vaga))}</span></summary><div class="proposta-vaga-conteudo"><label for="${id}-lista">Escolha uma vaga disponível</label><select id="${id}-lista"><option value="">Escolher depois</option></select><button type="button" class="btn btn-sec" id="${id}-atualizar">Atualizar vagas</button><p class="nota" id="${id}-estado" role="status">Escolha opcional. A vaga entra na proposta; a reserva depende da confirmação da Domo.</p></div></details>`;
  }
  async function consultarVagas() {
    const r = await STORE.api('vagas', {operacao:'paraProposta'});
    if (r.erro || !Array.isArray(r.vagas)) throw Error(r.erro || 'Não foi possível carregar as vagas.');
    return r.vagas;
  }
  function wireVaga(id, d) {
    const box=$('#'+id), select=$('#'+id+'-lista'), estado=$('#'+id+'-estado');
    let carregando=false;
    const carregar=async()=>{
      if(carregando)return; carregando=true; select.disabled=true; estado.textContent='Consultando vagas…';
      try {
        const vagas=await consultarVagas();
        select.innerHTML='<option value="">Escolher depois</option>'+vagas.map(v=>`<option value="${esc(v.codigo)}">${esc(vagaTexto(v))}</option>`).join('');
        if(d.vaga&&!vagas.some(v=>v.codigo===d.vaga.codigo)) { d.vaga=null; $('#'+id+'-resumo').textContent='A escolher'; }
        select.value=d.vaga?.codigo||'';
        select.onchange=()=>{d.vaga=vagas.find(v=>v.codigo===select.value)||null;$('#'+id+'-resumo').textContent=vagaTexto(d.vaga);};
        estado.textContent=vagas.length?'A escolha entra na proposta. Reserva sujeita à confirmação da Domo.':'Nenhuma vaga disponível. Você pode continuar e escolher depois.';
        select.disabled=false;
      }catch(e){estado.textContent=e.message+' Use Atualizar vagas para tentar novamente.';}
      finally{carregando=false;}
    };
    box.ontoggle=()=>{if(box.open)carregar();};
    $('#'+id+'-atualizar').onclick=carregar;
  }
  async function conferirVaga(d) {
    if(!d.vaga)return true;
    try { const atual=(await consultarVagas()).find(v=>v.codigo===d.vaga.codigo);
      if(!atual)throw Error('A vaga escolhida não está mais disponível. Abra a escolha de vagas e atualize a lista.');
      d.vaga=atual;return true;
    }catch(e){toast(e.message,true);return false;}
  }

  function vUnidade(id) {
    if(bloquearSimuladorIndisponivel())return;
    const cfg = STORE.getCfg() || {};
    const u = STORE.unidadePorId(id);
    if (!u) { app().innerHTML = '<div class="vazio">Unidade não encontrada. <a href="#/home">voltar ao espelho</a></div>'; return; }
    if (!STORE.isAdmin() && u.status !== 'Disponível') { app().innerHTML = '<div class="vazio">Unidade indisponível. <a href="#/home">voltar ao espelho</a></div>'; return; }
    const usuarioPadrao = ator();
    const baseQuartos = valorNegociadoTabela(u, cfg);
    const temDesc = (u.desconto || 0) > 0;
    // Nos planos de 36 e 48 mensais, a final acompanha automaticamente o prazo.
    const entDefault = Math.round((cfg.planoEntradaPct ?? 0.20) * 100);
    const finDefault = Math.round((cfg.planoFinalPct ?? 0.30) * 100);
    const entradaOpts = [...new Set([entDefault, ...(Array.isArray(cfg.planoEntradaOpcoes) ? cfg.planoEntradaOpcoes : [10, 20, 30])])].filter((n) => n > 0 && n < 100).sort((a, b) => a - b);
    const parcelasOpts = PLANO.opcoesParcelasProposta(cfg);
    const parcelaDefault = parcelasOpts[Math.min(1, parcelasOpts.length - 1)]; // 2ª opção (ex.: 24x) ou a 1ª
    const d = _uniDraft[id] || (_uniDraft[id] = { cliente: '', clienteTel: '', planoOn: false, parcelas: parcelaDefault, entradaPct: entDefault, finalPct: finDefault, entradaCustom: false, diluirBaloes: false });
    let user = window.ComercialStore?.podeAcessar() && d.autor || usuarioPadrao;
    d.quartos = window.DiamondProposta.quartos(u,d.quartos);
    const vt = window.DiamondProposta.valorComQuartos(baseQuartos,u,d.quartos);
    if (!parcelasOpts.includes(d.parcelas)) d.parcelas = parcelaDefault; // sanitiza se a opção mudou
    // entradaCustom: o corretor digitou um valor em R$ que não é nenhum dos botões.
    // Só sanitiza contra as opções quando NÃO é personalizada (senão apagaria o que ele digitou).
    if (!d.entradaCustom && !entradaOpts.includes(d.entradaPct)) d.entradaPct = entradaOpts.includes(entDefault) ? entDefault : entradaOpts[0];
    const condicoes = () => PLANO.condicoesProposta(d.parcelas, cfg);
    const minimoFinal = () => PLANO.valorPercentual(vt, condicoes().minimoFinalPct);
    function ajustarFinal() {
      const regra = condicoes();
      if (regra.minimoFinalPct) {
        if (d.finalCustom || !regra.opcoesFinal.includes(d.finalPct)) d.finalPct = regra.finalPadraoPct;
        d.finalCustom = false; d.finalBotao = d.finalPct;
        return;
      }
      if (!d.finalCustom && !regra.opcoesFinal.includes(d.finalPct)) d.finalPct = regra.finalPadraoPct;
      if (PLANO.valorPercentual(vt, d.finalPct) < minimoFinal()) {
        d.finalPct = regra.minimoFinalPct; d.finalCustom = false; d.finalBotao = regra.minimoFinalPct;
      }
    }
    ajustarFinal();
    // Balões diluídos: o motor já distribui tudo nas parcelas quando não há balão
    // (vParc = (valor − entrada − final) / nº de parcelas). Então "diluir" é
    // simplesmente calcular com balQtde 0 — sem regra nova, sem risco de divergir
    // do que sai no PDF, porque a proposta usa o mesmo balQtde.
    // FUNÇÃO, não constante: o bloco do plano se repinta sem re-renderizar a tela,
    // então isto precisa ser lido no MOMENTO do cálculo. Como const, marcar
    // "diluir" mudava o texto mas não a conta (o valor ficava preso ao render anterior).
    const balQtdeEfetiva = () => (d.diluirBaloes ? 0 : (cfg.balQtde ?? 0));
    const buildPlano = (n) => PLANO.calc({
      arredondamento: 'decimal-v1',
      neg: vt, forma: 'perso', entradaPct: d.entradaPct / 100, finalPct: d.finalPct / 100, nParcelas: n,
      balQtde: balQtdeEfetiva(), balValor: cfg.balValor ?? 0,
      balPrimeiro: cfg.balPrimeiro ?? 6, balIntervalo: cfg.balIntervalo ?? 6,
      chavesMes: condicoes().mesFinal, correcaoMensal: cfg.correcaoMensal || 0,
      correcaoDesde: cfg.correcaoDesde || 1, dataProposta: new Date(), diaVenc: cfg.diaVenc || 10,
    });
    const plano = d.planoOn && u.precoBase ? buildPlano(d.parcelas) : null;

    // Um plano em que a parcela mensal é ZERO (entrada + final já cobrem tudo) é
    // tão inválido quanto uma parcela negativa: a tela e o WhatsApp anunciariam
    // "24 parcelas de R$ 0,00" e o PDF sairia sem nenhuma linha de parcela, porque
    // o cronograma só imprime meses com valor. Uma régua só para os dois casos.
    const planoInviavel = (p) => !!p && (p.parcelaNegativa || (p.nParc > 0 && p.vParc < 0.005));
    // Mostra centavos só quando existem — assim o campo devolve o que a pessoa
    // digitou (antes, "100.000,50" voltava "R$ 100.001" e um 2º toque comitava o
    // valor arredondado).
    const fmtValor = (v) => fmt(v, Math.round(v * 100) % 100 === 0 ? 0 : 2);
    const pctTxt = (p) => (Math.round(p * 10) / 10).toLocaleString('pt-BR');

    // O bloco do plano se repinta SOZINHO (planoBoxHTML + wirePlanoBox), sem
    // recriar a tela inteira. Isto não é estética: o re-render geral destruía os
    // botões "Baixar PDF"/"Enviar no WhatsApp" entre o mousedown e o mouseup, e o
    // clique do corretor logo depois de digitar a entrada simplesmente sumia.
    let ponteiroAtivo = false, repinturaPendente = false;
    function planoBoxHTML(p) {
      const balCfg = cfg.balQtde ?? 0;
      const inviavel = planoInviavel(p);
      const regra = condicoes(), finalOpts = regra.opcoesFinal;
      return `
            <div class="uni-escolha">
              <div class="uni-campo"><label>Entrada</label>
                <div class="uni-parc">${entradaOpts.map((n) => `<button class="parc-btn ${(!d.entradaCustom && d.entradaPct === n) ? 'on' : ''}" data-ent="${n}">${n}%</button>`).join('')}</div>
                <div class="ent-livre">
                  <span class="ent-livre-lbl">Entrada personalizada</span>
                  <input id="u-ent-valor" type="text" inputmode="decimal" placeholder="mín. ${fmt(vt * Math.min(...entradaOpts) / 100)}" value="${d.entradaCustom ? fmtValor(p.ent) : ''}">
                  <span class="ent-livre-pct" id="u-ent-pct">${d.entradaCustom ? '= ' + pctTxt(d.entradaPct) + '% do valor' : ''}</span>
                </div>
              </div>
              <div class="uni-campo"><label>Parcelas mensais</label><div class="uni-parc">${parcelasOpts.map((n) => `<button class="parc-btn ${d.parcelas === n ? 'on' : ''}" data-n="${n}">${n}x</button>`).join('')}</div></div>
              <div class="uni-campo"><label${regra.minimoFinalPct ? '' : ' for="u-fin-valor"'}>Parcela final · mês ${regra.mesFinal}</label>
                <div class="uni-parc">${finalOpts.map((n) => `<button class="parc-btn ${(!d.finalCustom && d.finalPct === n) ? 'on' : ''}" data-fin="${n}">${n}%</button>`).join('')}</div>
                ${regra.minimoFinalPct ? `<p class="uni-final-regra" id="u-final-regra"><strong>${d.finalPct}% · ${fmt(p.fin,2)}</strong> no mês ${regra.mesFinal}. As parcelas mensais são recalculadas conforme sua escolha.</p>` : `
                <div class="ent-livre">
                  <span class="ent-livre-lbl">Parcela final personalizada</span>
                  <input id="u-fin-valor" type="text" inputmode="decimal" placeholder="0 = sem parcela final" value="${d.finalCustom ? fmtValor(p.fin) : ''}">
                  <span class="ent-livre-pct" id="u-fin-pct">${d.finalCustom ? (p.fin > 0 ? '= ' + pctTxt(d.finalPct) + '% do valor' : 'sem parcela final — tudo nas mensais') : ''}</span>
                </div>`}
              </div>
              ${balCfg > 0 ? `<div class="uni-campo"><label>Balões</label>
                <label class="uni-toggle uni-toggle-inline"><input type="checkbox" id="u-diluir" ${d.diluirBaloes ? 'checked' : ''}> Diluir os balões nas parcelas</label>
                <span class="nota">${d.diluirBaloes
                  ? 'Sem balões: o valor deles foi somado às parcelas mensais.'
                  : `${balCfg}x de ${fmt(cfg.balValor ?? 0)} a cada ${cfg.balIntervalo ?? 6} meses, a partir do mês ${cfg.balPrimeiro ?? 6}.`}</span>
              </div>` : ''}
            </div>
            <div class="uni-resultados" aria-live="polite"><div class="linhas uni-plano">
              <div><span>Entrada (${pctTxt(d.entradaPct)}%)</span><b>${fmt(p.ent,2)}</b></div>
              <div><span>Parcelas mensais (${p.nParc}x)${d.diluirBaloes && balCfg > 0 ? ' · com balões diluídos' : ''}</span><b>${inviavel ? '—' : PLANO.resumoMensais(p,fmt)}</b></div>
              ${p.balQtde ? `<div><span>Balões (${p.balQtde}x de ${fmt(p.balValor,2)})</span><b>${fmt(p.somaBaloes,2)}</b></div>` : ''}
              ${p.fin > 0 ? `<div><span>Parcela final (${pctTxt(d.finalPct)}%) · mês ${p.chavesMes}</span><b>${fmt(p.fin,2)}</b></div>` : '<div><span>Parcela final</span><b>sem parcela final</b></div>'}
              <div class="uni-total-plano"><span>Total do plano</span><b>${fmt(p.totalNominal,2)}</b></div>
            </div>
            ${inviavel ? `<div class="nota nota-alerta">⚠ Não sobra valor para as parcelas mensais: a entrada + a parcela final${p.balQtde ? ' + os balões' : ''} já cobrem a unidade. Reduza a entrada ou a parcela final${p.balQtde ? ', ou marque "Diluir os balões nas parcelas"' : ''}.</div>` : ''}
            <div class="nota">Correção ${esc(cfg.indice || 'INCC')} nas parcelas${p.balQtde ? ' e balões' : ''}. Escolha a entrada, as parcelas e a parcela final acima.</div></div>`;
    }
    // Repinta só o bloco do plano e religa os controles dele.
    function repintarPlano(preservarControles = false) {
      // Confirmar o campo altera o estado imediatamente. O desenho espera o
      // clique terminar para um aviso novo não deslocar o botão sob o mouse.
      if (preservarControles && ponteiroAtivo) { repinturaPendente = true; return; }
      const box = $('#u-plano-box');
      if (!box) { vUnidade(id); return; }
      repinturaPendente = false;
      const html = planoBoxHTML(buildPlano(d.parcelas));
      if (preservarControles) {
        // O blur acontece antes do clique/Tab. Preservar estes nós mantém
        // o botão de destino e o foco, mesmo ao confirmar um valor digitado.
        const novo = document.createElement('div'); novo.innerHTML = html;
        $('.uni-resultados', box).innerHTML = $('.uni-resultados', novo).innerHTML;
        for (const id of ['u-ent-valor', 'u-fin-valor']) {
          const atual = $('#'+id, box), proximo = $('#'+id, novo);
          if (atual && proximo) atual.value = proximo.value;
        }
        for (const id of ['u-ent-pct', 'u-fin-pct']) {
          const atual = $('#'+id, box), proximo = $('#'+id, novo);
          if (atual && proximo) atual.textContent = proximo.textContent;
        }
        $$('.parc-btn',box).forEach(b=>{
          const attr = ['ent','fin','n'].find(k=>b.dataset[k]);
          b.className = $(`[data-${attr}="${b.dataset[attr]}"]`,novo).className;
        });
        return;
      }
      const ativo = document.activeElement;
      const foco = box.contains(ativo) ? ativo.id ? '#'+ativo.id : ['ent','fin','n'].map(k=>ativo.dataset[k] ? `[data-${k}="${ativo.dataset[k]}"]` : '').find(Boolean) : null;
      box.innerHTML = html;
      wirePlanoBox();
      if (foco) $(foco,box)?.focus({preventScroll:true});
    }

    app().innerHTML = `
      <div class="sim">
        <a class="volta" href="#/home">← espelho</a>
        <div class="painel uni-painel">
          ${quartosHTML(u,d.quartos)}
          ${plantaHTML(u,cfg,d.quartos)}
          <h2 class="dv-unit-title">${uiIcon('key')}Unidade ${esc(u.unidade)} ${u.status !== 'Disponível' ? `<span class="badge ${u.status === 'Vendido' ? 'b-red' : 'b-warn'}">${u.status}</span>` : ''}</h2>
          <div class="linhas">
            <div><span>Andar</span><b>${u.andar === 0 ? 'Térreo' : u.andar + 'º'}</b></div>
            <div><span>Área</span><b>${u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '—'}</b></div>
            <div><span>R$/m²</span><b>${u.precoBase && u.area ? fmt(vt / u.area) : '—'}</b></div>
            ${temDesc && u.precoBase ? `<div><span>Valor de tabela</span><b><s>${fmt(valorTabela(u, cfg))}</s></b></div>
            <div><span>Desconto</span><b class="txt-desc">−${pct(u.desconto)}</b></div>` : ''}
            <div class="destaque"><span>VALOR</span><b>${u.precoBase ? fmt(vt,2) : 'consultar'}</b></div>
          </div>

          ${u.precoBase ? `
          ${vagaHTML('u-vaga', d)}
          <h3>Plano de pagamento</h3>
          <label class="uni-toggle"><input type="checkbox" id="u-plano" ${d.planoOn ? 'checked' : ''}> Incluir plano de pagamento na proposta</label>
          ${d.planoOn && plano
            ? `<div id="u-plano-box">${planoBoxHTML(plano)}</div>`
            : '<div class="nota">Sem plano, a proposta sai só com o valor da unidade.</div>'}
          ` : ''}

          ${(() => { const p = STORE.getReservas().find((r) => r.unidadeId === u.id); // já pedida? avisa ANTES de trabalhar à toa
            if (!p || u.status !== 'Disponível') return '';
            // fora da própria empresa NÃO se revela cliente nem corretor (o espelho é compartilhado com concorrentes)
            return p.deOutraEmpresa
              ? `<div class="aviso-pedida">⏳ <b>Já existe pedido de reserva</b> para esta unidade, feito por <b>outra imobiliária</b> em ${fmtData(p.em)}. A Domo ainda não confirmou.</div>`
              : `<div class="aviso-pedida">⏳ <b>Já existe pedido de reserva</b> para esta unidade — ${esc(p.cliente || '')} (por ${esc(p.corretor || '')}, ${fmtData(p.em)}). A Domo ainda não confirmou.</div>`; })()}
          <div class="registro-acoes uni-conexoes"><a class="btn-mini" href="${esc(rotaRegistro('conexoes', u.id))}">📄 Histórico desta unidade</a></div>
          <h3>Proposta</h3>
          <div class="form">
            ${window.ComercialStore?.podeAcessar() ? '<label>Corretor da proposta<select id="u-corretor"></select></label>' : ''}
            <label>Cliente<input id="u-cliente" value="${esc(d.cliente)}" placeholder="nome do cliente"></label>
            <label>Telefone do cliente<input id="u-tel" type="tel" inputmode="tel" value="${esc(d.clienteTel)}" placeholder="(34) 9 9999-9999"></label>
            ${window.ComercialStore?.podeAcessar() ? '' : `<label>Corretor<input value="${esc(user.nome)}${user.empresa ? ' · ' + esc(user.empresa) : ''}" disabled></label>`}
          </div>
          <div class="acoes">
            <button class="btn btn-whats" id="u-whats">Enviar proposta no WhatsApp</button>
            <button class="btn btn-sec" id="u-pdf">📄 Baixar PDF</button>
            <button class="btn btn-reserva" id="u-reserva">🔖 Solicitar reserva à Domo</button>
          </div>
        </div>
      </div>`;
    const painelUnidade = $('.uni-painel');
    painelUnidade.onpointerdown = () => { ponteiroAtivo = true; };
    const finalizarPonteiro = () => {
      ponteiroAtivo = false;
      setTimeout(() => {
        if (repinturaPendente && painelUnidade.isConnected) { repinturaPendente = false; repintarPlano(true); }
      },0);
    };
    painelUnidade.onpointerup = finalizarPonteiro;
    painelUnidade.onpointercancel = finalizarPonteiro;
    painelUnidade.onpointerleave = finalizarPonteiro;
    painelUnidade.onclick = () => {
      ponteiroAtivo = false;
      if (repinturaPendente && painelUnidade.isConnected) repintarPlano(true);
    };
    ativarFotos();
    // planta clicável → abre o visor com zoom (o mesmo da galeria do prédio)
    ligarQuartos(q=>{if(d.emitindo||d.quartos===q)return;d.quartos=q;d.propostaId=null;d.criadoEm=null;vUnidade(id);});
    const fotoUn = fotoDe(u, cfg,d.quartos);
    if (fotoUn) { const sf = $('.sim-foto'); if (sf) { sf.style.cursor = 'zoom-in'; sf.onclick = () => abrirVisor([fotoUn], 0); } }
    // trocar de cliente = proposta NOVA (não sobrescreve a anterior no Histórico)
    seletorRede('u-corretor',d,selecionado=>{user=selecionado;});
    $('#u-cliente').oninput = (e) => { d.cliente = e.target.value; d.propostaId = null; d.criadoEm = null; };
    $('#u-tel').oninput = (e) => { d.clienteTel = e.target.value; d.propostaId = null; d.criadoEm = null; };
    const pl = $('#u-plano'); if (pl) pl.onchange = () => { d.planoOn = pl.checked; vUnidade(id); };
    // Lê o valor digitado em reais. O ponto é separador de MILHAR no Brasil, mas
    // no teclado numérico do celular ele também sai como decimal: "350000.00"
    // virava 35 milhões (e o teto de 95% cortava calado). Se o ponto vier com 1-2
    // casas no fim e não houver vírgula, é decimal.
    const lerValor = PLANO.lerValorMonetario;
    // Aplica um valor digitado a um campo de % (entrada ou parcela final).
    // `voltarPara` guarda o % que estava selecionado nos botões, para apagar o
    // campo devolver ao que a pessoa tinha escolhido — e não ao padrão do ADM.
    const aplicarCampo = ({ el, opts, rotulo, setPct, setCustom, voltarPara, permiteZero, pisoPct }) => {
      const minPct = pisoPct ?? Math.min(...opts);
      // O piso é comparado pelo valor ANUNCIADO (arredondado como o texto mostra),
      // senão o app recusava exatamente o mínimo que ele mesmo pede.
      const minVal = pisoPct == null ? Math.round(vt * minPct / 100) : PLANO.valorPercentual(vt, minPct);
      const teto = vt * 0.95; // sempre sobra espaço para o resto do plano
      return () => {
        const txt = String(el.value || '').trim();
        const v = lerValor(txt);
        // ZERO ESCRITO À MÃO é uma escolha ("quero quitar antes das chaves"), e não
        // o mesmo que deixar o campo em branco (que volta ao botão). Só a parcela
        // final aceita: sem ela, o valor todo cai nas parcelas mensais.
        if (permiteZero && txt !== '' && isFinite(v) && v === 0) { setPct(0); setCustom(true); repintarPlano(true); return; }
        if (txt === '') { setCustom(false); setPct(voltarPara()); repintarPlano(true); return; }
        if (!isFinite(v)) {
          toast(`${rotulo}: informe um valor válido, sem sinal negativo e com até duas casas decimais.`,true);
          repintarPlano(true); return;
        }
        if (!permiteZero && (pisoPct == null ? Math.round(v) < minVal : Math.round(v * 100) < Math.round(minVal * 100))) {
          toast(`${rotulo}: mínimo ${fmt(minVal,pisoPct == null ? 0 : 2)} (${minPct}% do valor).`, true);
          repintarPlano(true);
          return;
        }
        if (v <= 0) { setCustom(false); setPct(voltarPara()); repintarPlano(true); return; }
        if (v > teto) toast(`${rotulo}: máximo ${fmt(teto)} (95% do valor) — ajustei para esse limite.`, true);
        const val = Math.min(v, teto);
        setPct((val / vt) * 100);
        setCustom(true);
        repintarPlano(true);
      };
    };
    // Liga os controles do BLOCO do plano. Chamado no primeiro render e a cada
    // repintura do bloco — nunca recria a tela toda, para não engolir cliques.
    function wirePlanoBox() {
      $$('#u-plano-box .parc-btn').forEach((b) => { b.onclick = () => {
        // clicar num % volta ao modo botão (desliga o valor digitado)
        if (b.dataset.ent) { d.entradaPct = +b.dataset.ent; d.entradaCustom = false; d.entradaBotao = +b.dataset.ent; }
        else if (b.dataset.fin) { d.finalPct = +b.dataset.fin; d.finalCustom = false; d.finalBotao = +b.dataset.fin; }
        else {
          d.parcelas = +b.dataset.n;
          ajustarFinal();
        }
        repintarPlano();
      }; });
      const entVal = $('#u-ent-valor');
      if (entVal) {
        const aplicar = aplicarCampo({
          el: entVal, opts: entradaOpts, rotulo: 'Entrada personalizada',
          setPct: (p) => { d.entradaPct = p; }, setCustom: (b) => { d.entradaCustom = b; },
          voltarPara: () => (entradaOpts.includes(d.entradaBotao) ? d.entradaBotao : entDefault),
        });
        entVal.onblur = aplicar;
        entVal.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicar(); } };
      }
      const finVal = $('#u-fin-valor');
      if (finVal) {
        const regra = condicoes(), finalOpts = regra.opcoesFinal;
        const aplicarFin = aplicarCampo({
          el: finVal, opts: finalOpts, rotulo: 'Parcela final personalizada',
          setPct: (p) => { d.finalPct = p; }, setCustom: (b) => { d.finalCustom = b; },
          voltarPara: () => (finalOpts.includes(d.finalBotao) ? d.finalBotao : regra.finalPadraoPct),
          pisoPct: regra.minimoFinalPct || undefined,
          permiteZero: !regra.minimoFinalPct,
        });
        finVal.onblur = aplicarFin;
        finVal.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicarFin(); } };
      }
      const dil = $('#u-diluir');
      if (dil) dil.onchange = () => { d.diluirBaloes = dil.checked; repintarPlano(); };
    }
    wirePlanoBox();
    wireVaga('u-vaga', d);

    const montaP = (comPlano) => {
      const criadoEm = d.criadoEm || (d.criadoEm = new Date().toISOString());
      const dataProposta = STORE.diaLocalISO(criadoEm); // mesma data local usada no cronograma inicial
      return {
        id: d.propostaId || (d.propostaId = 'p-' + Date.now() + '-' + u.unidade),
        unidadeId: u.id, unidade: u.unidade, area: u.area, vaga: d.vaga || null,
        cliente: d.cliente.trim(), clienteTel: d.clienteTel.trim(),
        corretor: user.nome, corretorUsuario: user.usuario, corretorTel: user.telefone || '', corretorPapel: user.papel, corretorEmpresa: user.empresa || '', ...(user.corretorId?{corretorId:user.corretorId}:{}),
        ...dadosQuartos(u,cfg,d.quartos,baseQuartos),
        neg: vt, forma: comPlano ? 'perso' : 'avista', formaLabel: comPlano ? 'Personalizado' : 'À vista',
        inp: comPlano
          // balQtde vai o EFETIVO (0 quando o corretor diluiu): o PDF, o WhatsApp e o
          // simulador recalculam a partir daqui, então precisam ver o mesmo plano da tela.
          ? { forma: 'perso', regrasPlano: '36-48-v2', arredondamento: 'decimal-v1', entradaPct: d.entradaPct, finalPct: d.finalPct, nParcelas: d.parcelas, balQtde: balQtdeEfetiva(), balValor: cfg.balValor ?? 0, balPrimeiro: cfg.balPrimeiro ?? 6, balIntervalo: cfg.balIntervalo ?? 6, chavesMes: condicoes().mesFinal, diaVenc: cfg.diaVenc || 10, indice: cfg.indice || 'INCC', dataProposta }
          : { forma: 'avista', diaVenc: cfg.diaVenc || 10, indice: cfg.indice || 'INCC', dataProposta },
        criadoEm,
      };
    };
    const saud = () => `Olá ${d.cliente}! 😊 Aqui é ${user.nome}${user.empresa ? ' (' + user.empresa + ')' : ''}.\n\n`;
    const assina = () => `\n\nQualquer dúvida, estou à disposição!\n${user.nome}${user.telefone ? ' — ' + user.telefone : ''}`;
    const msgSimples = () => saud() + `Segue a proposta da unidade ${u.unidade} do Edifício Diamond — Domo Construtora:\n\n`
      + `• Unidade ${u.unidade} · ${u.andar === 0 ? 'Térreo' : u.andar + 'º andar'} · ${u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : ''}\n`
      + (d.quartos ? `• Apartamento: ${quartosLabel(d.quartos)}${d.quartos===2?' · acréscimo de '+fmt(15000):''}\n` : '')
      + (d.vaga ? `• Vaga: ${vagaTexto(d.vaga)}\n` : '')
      + `• Valor: ${u.precoBase ? fmt(vt,2) + (temDesc ? ' (de ' + fmt(valorTabela(u, cfg)) + ' · −' + pct(u.desconto) + ')' : '') : 'sob consulta'}` + assina();
    const msgComPlano = (p, pln) => saud() + `Proposta da unidade ${u.unidade} — Edifício Diamond:\n\n${resumoTexto(pln, p)}` + assina();

    const preparar = async () => {
      if (!d.cliente.trim()) { toast('Preencha o nome do cliente.', true); return null; }
      const comPlano = d.planoOn && !!u.precoBase;
      const pln = comPlano ? buildPlano(d.parcelas) : null;
      if (comPlano && condicoes().minimoFinalPct && !condicoes().opcoesFinal.includes(d.finalPct)) {
        toast(`Em ${d.parcelas} vezes, escolha ${condicoes().opcoesFinal.join('%, ')}% para a parcela final.`,true); return null;
      }
      if (comPlano && Math.round(pln.fin * 100) < Math.round(minimoFinal() * 100)) {
        toast(`Em ${d.parcelas} vezes, a parcela final deve ser de pelo menos ${condicoes().minimoFinalPct}% (${fmt(minimoFinal(),2)}).`,true); return null;
      }
      // Com entrada personalizada e parcela final até 80%, é fácil a soma passar de
      // 100% e a parcela virar negativa. A trava já existia; o recado é que dizia
      // "fale com a administração" quando na verdade o corretor resolve sozinho.
      // planoInviavel cobre parcela negativa E parcela zero. A zero passava nas
      // travas antigas: a tela e o WhatsApp anunciavam "24 parcelas de R$ 0,00" e
      // o PDF saía sem nenhuma linha de parcela (o cronograma só imprime mês com
      // valor) — mensagem e anexo discordando na frente do cliente.
      if (comPlano && planoInviavel(pln)) { toast('Não sobra valor para as parcelas mensais: a entrada + a parcela final já cobrem a unidade. Reduza uma das duas (ou dilua os balões) antes de enviar.', true); return null; }
      if (comPlano && !pln.fecha) { toast('Plano indisponível para esta unidade — fale com a administração.', true); return null; }
      if (!await conferirVaga(d)) return null;
      const p = montaP(comPlano);
      p.inp.dataProposta=STORE.ymdLocal(pln?pln.cronograma[0].data:new Date());
      const validade=new Date((p.inp.dataProposta||STORE.diaLocalISO(p.criadoEm))+'T12:00:00');validade.setDate(validade.getDate()+7);
      p.resumoEnvio={modalidade:comPlano?pln.formaLabel:'À vista',validade:STORE.ymdLocal(validade),itens:comPlano?[
        {rotulo:'Entrada',valor:fmt(pln.ent,2)},
        {rotulo:'Parcelas mensais',valor:PLANO.resumoMensais(pln,fmt)+' (valores nominais)'},
        {rotulo:'Balões',valor:pln.balQtde?pln.balQtde+' × '+fmt(pln.balValor,2)+' · primeiro no mês '+pln.balPrimeiro+', a cada '+pln.balIntervalo+' meses':'Sem balões'},
        {rotulo:'Parcela final',valor:fmt(pln.fin,2)+' · mês '+pln.chavesMes},
        {rotulo:'Correção',valor:p.inp.indice||'INCC'}
      ]:[{rotulo:'Pagamento à vista',valor:fmt(p.neg,2)}]};
      p.resumoEnvio.itens.unshift(...itensQuartos(p));
      STORE.salvarProposta(p); // rastreio: fica no Histórico com corretor + empresa
      if (comPlano) { const g = await gerarPDF(p, pln, cfg); return { ...g, proposta: p, msg: msgComPlano(p, pln) }; }
      const g = await gerarPropostaSimples(u, cfg, d.cliente, d.clienteTel, user, d.vaga, p); return { ...g, proposta: p, msg: msgSimples()+'\nVálida até '+fmtData(p.resumoEnvio.validade) };
    };

    const travarQuartos = ativo => {d.emitindo=ativo;$$('[data-quartos]').forEach(b=>b.disabled=ativo);};
    $('#u-pdf').onclick = async () => {
      if(d.emitindo)return;
      travarQuartos(true);
      const b = $('#u-pdf'), label = b.textContent;
      b.disabled = true; b.textContent = 'Gerando…';
      try { const r = await preparar(); if (r) { await baixarPropostaArquivada(r.doc,r.nome,r.proposta); toast('PDF salvo no CRM e baixado ✓'); } }
      catch (e) { toast('Não foi possível gerar o PDF: ' + e.message, true); }
      finally { travarQuartos(false); b.disabled = false; b.textContent = label; }
    };
    // WhatsApp por LINK: gera o PDF → hospeda na plataforma → manda saudação + link (o cliente clica e abre o PDF)
    $('#u-whats').onclick = async () => {
      if(d.emitindo)return;
      if (!d.cliente.trim()) { toast('Preencha o nome do cliente.', true); return; }
      if (!d.clienteTel.trim()) { toast('Preencha o telefone do cliente para enviar no WhatsApp.', true); return; }
      const win = window.open('about:blank', '_blank'); // pré-abre no clique (evita bloqueio de popup depois do await)
      travarQuartos(true);
      const btn = $('#u-whats'); btn.disabled = true; btn.textContent = 'gerando…';
      try {
        const r = await preparar(); if (!r) { if (win) win.close(); return; }
        // CRM primeiro: o link nasce amarrado ao cliente → as aberturas/interesse voltam pro corretor certo
        const cr = await crmRegistrar({ autor: d.autor, cliente: d.cliente, clienteTel: d.clienteTel, unidade: u.unidade, estagio: 'proposta' });
        if (cr && cr.id) STORE.salvarProposta({ ...r.proposta, leadId: cr.id });
        const base64 = r.doc.output('datauristring').split(',')[1];
        const link = await STORE.enviarPropostaPdf(base64, { unidade: u.unidade, valor: u.precoBase ? vt : 0, area: u.area || 0, andar: u.andar, cliente: d.cliente, corretor: user.nome, corretorTel: user.telefone, empresa: user.empresa, propostaId: d.propostaId, leadId: (cr && cr.id) || '' });
        const msg = r.msg + `\n\n📄 Abra sua proposta aqui: ${link}`;
        const url = 'https://wa.me/' + telWa(d.clienteTel) + '?text=' + encodeURIComponent(msg);
        if (win) win.location.href = url; else window.open(url, '_blank');
        toast('WhatsApp aberto' + (cr && cr.acao === 'novo' ? ' · cliente salvo no CRM 👥' : cr && cr.acao === 'atualizado' ? ' · CRM atualizado 👥' : '') + ' ✓');
      } catch (e) { if (win) win.close(); toast('Erro ao preparar o link: ' + e.message, true); }
      finally { travarQuartos(false); btn.disabled = false; btn.textContent = 'Enviar proposta no WhatsApp'; }
    };
    // Solicitar reserva → WhatsApp da Domo (dono) com unidade + cliente + corretor. Não muda o status (a Domo confirma e reserva).
    $('#u-reserva').onclick = async (ev) => {
      if (!d.cliente.trim()) { toast('Preencha o nome do cliente para solicitar a reserva.', true); return; }
      const quartosReserva=d.quartos;
      const rb = ev.currentTarget; if (rb.disabled) return; rb.disabled = true; // trava contra duplo-toque (evita lead/mensagem duplicados)
      // registra o pedido: se JÁ existe um de outro corretor, avisa antes de mandar (dois no mesmo apto = briga)
      try {
        const pr = await STORE.pedirReserva({ unidadeId: u.id, unidade: u.unidade, cliente: d.cliente.trim(), telefone: d.clienteTel.trim(), corretor: user.nome });
        if(pr?.jaPedida){toast('Já existe um pedido para esta unidade. A Domo precisa resolver o primeiro pedido.',true);rb.disabled=false;return;}

      } catch (e) { toast('Pedido não registrado: '+e.message,true); rb.disabled=false; return; }
      const num = telWa(cfg.contatoWhats || '11972746113');
      const msg = [
        '🔖 *Solicitação de reserva* — Edifício Diamond',
        '',
        `*Unidade:* ${u.unidade}${u.andar != null ? ' · ' + (u.andar === 0 ? 'Térreo' : u.andar + 'º andar') : ''}${u.area ? ' · ' + u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : ''}`,
        ...(quartosReserva?[`*Apartamento:* ${quartosLabel(quartosReserva)}${quartosReserva===2?' · acréscimo de '+fmt(15000):''}`]:[]),
        `*Valor:* ${u.precoBase ? fmt(vt,2) : 'a combinar'}`,
        `*Cliente:* ${d.cliente.trim()}${d.clienteTel.trim() ? ' · ' + d.clienteTel.trim() : ''}`,
        `*Corretor:* ${user.nome}${user.empresa ? ' · ' + user.empresa : ''}`,
        '',
        'Por favor, confirmar a reserva desta unidade. 🙏',
      ].join('\n');
      window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(msg), '_blank');
      try {
        const cr = await crmRegistrar({ autor: d.autor, cliente: d.cliente, clienteTel: d.clienteTel, unidade: u.unidade, estagio: 'negociando', temp: 'quente', forceTemp: true });
        toast('Pedido registrado · aguardando confirmação da Domo' + (cr && cr.acao === 'novo' ? ' · cliente salvo no CRM 👥' : cr && cr.acao === 'atualizado' ? ' · CRM atualizado 👥' : '') + ' ✓');
      } finally { rb.disabled = false; }
    };
    montarFabDomo();
  }

  // ---------- SIMULADOR ----------
  function inputsPadrao(u, cfg) {
    return {
      cliente: '', clienteTel: '',
      forma: 'perso',
      entradaPct: (cfg.entradaPct ?? 0.2) * 100,
      finalPct: (cfg.finalPct ?? 0.4) * 100,
      nParcelas: cfg.nParcelas ?? 30,
      balQtde: cfg.balQtde ?? 5, balValor: cfg.balValor ?? 10000,
      balPrimeiro: cfg.balPrimeiro ?? 6, balIntervalo: cfg.balIntervalo ?? 6,
      chavesMes: cfg.chavesMes ?? 36,
      dataProposta: hoje(), diaVenc: cfg.diaVenc ?? 10,
      indice: cfg.indice || 'INCC',
      semComissao: false, corretagemPct: (cfg.corretagem || 0) * 100,
      quemPagaCorretagem: cfg.quemPaga || 'Construtora',
      correcaoMensal: cfg.correcaoMensal || 0, correcaoDesde: cfg.correcaoDesde || 1,
    };
  }
  let sim = null; // estado do simulador corrente
  let _simCorretorKey = ''; // último corretor escolhido no simulador (persiste entre unidades p/ lançamento em série)

  function vSim(unidadeId, propostaId) {
    const cfg = STORE.getCfg() || {};
    const u = STORE.unidadePorId(unidadeId);
    if (!u) { app().innerHTML = '<div class="vazio">Unidade não encontrada. <a href="#/home">voltar</a></div>'; return; }
    if(propostaId&&!STORE.getPropostas().some(p=>p.id===propostaId)){
      sim=null;
      app().innerHTML='<div class="vazio">A proposta ainda não está disponível neste dispositivo. Aguarde a sincronização ou abra novamente pelo histórico. <a href="#/admin/historico">Ver propostas</a></div>';
      return;
    }
    if (!sim || sim.unidadeId !== unidadeId || sim.rotaPropostaId !== propostaId) {
      let tabelaInicial;
      try{if(u.precoTabelaReferencia===undefined)tabelaInicial=window.DiamondProposta.tabelas(u,cfg,[])[0];}catch(e){/* a conferência será repetida no servidor antes de habilitar o valor */}
      sim = { unidadeId, propostaId, rotaPropostaId: propostaId, inp: inputsPadrao(u, cfg), tabela: tabelaInicial, tabelas: [], historicoEstado: 'inicial' };
      if (propostaId) {
        const p = STORE.getPropostas().find((x) => x.id === propostaId);
        if (p) {
          sim.inp = { ...sim.inp, ...p.inp, cliente: p.cliente || '', clienteTel: p.clienteTel || '' };
          sim.inp.quartos = window.DiamondProposta.quartos(u,p.quartos ?? p.inp?.quartos);
          sim.vaga = p.vaga || null;
          sim.criadoEm = p.criadoEm; // preserva a data original da proposta ao re-salvar
          sim.original = p;
          // Propostas antigas não registraram a versão. Preservar o valor sem atribuir a tabela atual.
          const baseSalva = p.valorBaseQuartos ?? (p.neg - window.DiamondProposta.adicionalQuartos(u,sim.inp.quartos));
          sim.tabela = p.tabela ? {...p.tabela, key:'salva', neg:baseSalva} : {key:'salva',versao:'',dataTabela:'',neg:baseSalva,valorTabela:null,desconto:null,origem:'sem_registro',observacao:'Esta proposta não guardou a versão da tabela. O valor salvo foi preservado.'};
          if (p.corretor) sim.corretorKey = p.corretorId ? 'rede:'+p.corretorId : (p.corretorUsuario || '') + '|' + p.corretor; // reabre já no corretor da proposta
        }
      }
    }
    const inp = sim.inp;
    inp.quartos = window.DiamondProposta.quartos(u,inp.quartos);
    let neg, plano, comissao, liquido;
    const calcular = () => {
      const base = Number(sim.tabela?.neg || 0);
      neg = base ? window.DiamondProposta.valorComQuartos(base,u,inp.quartos) : 0;
      plano = PLANO.calc({
        arredondamento: inp.arredondamento,
        neg, forma: inp.forma, entradaPct: inp.entradaPct / 100, finalPct: inp.finalPct / 100,
        nParcelas: inp.nParcelas, balQtde: inp.balQtde, balValor: inp.balValor,
        balPrimeiro: inp.balPrimeiro, balIntervalo: inp.balIntervalo,
        chavesMes: inp.chavesMes, correcaoMensal: inp.correcaoMensal || 0,
        correcaoDesde: inp.correcaoDesde || 1,
        dataProposta: new Date(inp.dataProposta + 'T12:00:00'), diaVenc: inp.diaVenc,
      });
      comissao = window.DiamondProposta.comissao(inp,cfg,neg);
      liquido = plano.totalNominal - (comissao.quemPaga === 'Construtora' ? comissao.valor : 0);
    };
    calcular();
    const user = STORE.getUser();
    // AUTORIA DA PROPOSTA — o admin escolhe em nome de qual corretor a proposta sai (padrão: ele mesmo).
    // Propostas NOVAS gravam o corretor escolhido; propostas já existentes mantêm o autor original (regra do servidor).
    const rosterCorr = corretoresParaProposta();
    if (!sim.corretorKey) sim.corretorKey = _simCorretorKey || ((user.usuario || '') + '|' + (user.nome || ''));
    const resolveCorr = () => {
      const achou = rosterCorr.find((r) => chaveAutor(r) === sim.corretorKey);
      if (achou) return achou;
      const p = sim.propostaId ? STORE.getPropostas().find((x) => x.id === sim.propostaId) : null;
      if (p && p.corretor) return { ...(p.corretorId?{corretorId:p.corretorId,chave:'rede:'+p.corretorId}:{}), nome: p.corretor, usuario: p.corretorUsuario || '', empresa: p.corretorEmpresa || '', telefone: p.corretorTel || '', papel: p.corretorPapel || 'corretor' };
      return { nome: user.nome, usuario: user.usuario, empresa: user.empresa || '', telefone: user.telefone || '', papel: user.papel };
    };
    // se o corretor da proposta reaberta não está na lista (ex.: renomeado), inclui como 1ª opção p/ não sumir
    if (!rosterCorr.some((r) => chaveAutor(r) === sim.corretorKey)) rosterCorr.unshift(resolveCorr());
    const perso = inp.forma === 'perso';
    const resumoHTML = () => `<h3>Resumo</h3><p class="sim-referencia">${!sim.tabela ? 'Consultando a referência da tabela…' : sim.tabela?.versao ? 'Tabela '+esc(sim.tabela.versao)+' · '+esc(sim.tabela.dataTabela || 'Data não registrada') : 'Valor da proposta salva · tabela não registrada'}</p><div class="linhas">
      <div><span>Entrada${perso ? ' ('+pctStr(inp.entradaPct)+')' : ''} · ${fmtData(plano.cronograma[0]?.data)}</span><b>${fmt(plano.ent,2)}</b></div>
      ${plano.nParc ? `<div><span>Parcelas mensais (${plano.nParc}x)</span><b>${PLANO.resumoMensais(plano,fmt)}</b></div>` : ''}
      ${plano.balQtde ? `<div><span>Balões (${plano.balQtde}x)</span><b>${fmt(plano.balValor,2)}</b></div>` : ''}
      ${plano.fin ? `<div><span>Parcela final${perso ? ' ('+pctStr(inp.finalPct)+')' : ''} · mês ${plano.chavesMes}</span><b>${fmt(plano.fin,2)}</b></div>` : ''}
      ${perso && !plano.balQtde && !plano.fin ? '<div class="sim-sem-balao"><span>Sem balão e sem parcela final</span><b>Saldo nas mensais</b></div>' : ''}
      <div><span>Total nominal</span><b>${fmt(plano.totalNominal,2)}</b></div>
      ${podeSimularCompleto() ? `<div><span>${inp.semComissao ? 'Sem comissão' : 'Corretagem '+pctStr(comissao.percentual)+' ('+esc(comissao.quemPaga)+')'}</span><b class="${comissao.valor?'neg':''}">${fmt(comissao.valor,2)}</b></div><div class="destaque"><span>LÍQUIDO DA VENDA</span><b>${fmt(liquido,2)}</b></div>` : ''}
      </div>`;
    const cronogramaHTML = () => `<h3>Cronograma</h3><div class="tabela-wrap"><table class="tabela"><thead><tr><th>Mês</th><th>Vencimento</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>${PLANO.linhasSeparadas(plano).map(l=>{
      const de=[];if(l.entrada)de.push(perso?'Entrada ('+pctStr(inp.entradaPct)+')':'Entrada / sinal');if(l.parcela)de.push('Parcela mensal');if(l.balao)de.push('Balão');if(l.chaves)de.push('Parcela final'+(perso?' ('+pctStr(inp.finalPct)+')':''));
      return `<tr><td>${l.m}</td><td>${fmtData(l.data)}</td><td>${de.join(' + ')}</td><td>${fmt(l.total,2)}</td></tr>`;
    }).join('')}</tbody><tfoot><tr><td colspan="3">TOTAL</td><td>${fmt(plano.totalNominal,2)}</td></tr></tfoot></table></div>`;
    // Cada proposta mantém a regra com que foi emitida. As novas escolhas não
    // alteram os mínimos nem os percentuais de documentos anteriores.
    const opcoesFinalRegra = () => inp.regrasPlano === '36-48-v2' && inp.forma === 'perso' && [36,48].includes(+inp.nParcelas)
      ? PLANO.condicoesProposta(inp.nParcelas,cfg).opcoesFinal : null;
    const minimoRegra = () => inp.forma !== 'perso' ? 0
      : inp.regrasPlano === '36-48-v1' ? ({36:30,48:20})[inp.nParcelas] || 0
      : opcoesFinalRegra() ? Math.min(...opcoesFinalRegra()) : 0;
    const avisoRegra = () => {
      if (!minimoRegra()) return '';
      if (opcoesFinalRegra() && !opcoesFinalRegra().includes(inp.finalPct)) return `Em ${inp.nParcelas} vezes, escolha ${opcoesFinalRegra().join('%, ')}% para a parcela final.`;
      const minimo = PLANO.valorPercentual(neg,minimoRegra());
      if (plano.fin < minimo) return `Em ${inp.nParcelas} vezes, a parcela final deve ser de pelo menos ${minimoRegra()}% (${fmt(minimo,2)}).`;
      if (+inp.nParcelas === 48 && plano.chavesMes !== 48) return 'No plano de 48 vezes, a parcela final deve vencer no mês 48.';
      return '';
    };
    const avisosHTML = () => `${avisoRegra() ? '<div class="aviso">'+esc(avisoRegra())+'</div>' : ''}${plano.parcelaNegativa ? '<div class="aviso">Entrada, parcela final e balões ultrapassam o valor negociado.</div>' : !plano.fecha ? '<div class="aviso">O plano não fecha com o valor negociado. Confira os valores.</div>' : ''}`;
    const atualizarResultados = () => {
      calcular();
      $('#s-resumo').innerHTML=resumoHTML();$('#s-cronograma').innerHTML=cronogramaHTML();$('#s-avisos').innerHTML=avisosHTML();
      $('#s-valor-tabela').textContent=fmt(sim.tabela?.valorTabela,2);$('#s-valor-negociado').textContent=fmt(neg,2);
      const diluir=$('#s-diluir');if(diluir)diluir.disabled=minimoRegra()?inp.balQtde===0:inp.finalPct===0&&inp.balQtde===0;
      const desconto=$('#s-desconto');if(desconto)desconto.textContent=sim.tabela?.desconto == null ? 'Não registrado' : pct(sim.tabela.desconto);
      for(const [id,valor,sufixo] of [['s-entpct',plano.ent,''],['s-finpct',plano.fin,''],['s-nparc',plano.vParc,'/mês']]){const hint=$('#'+id)?.parentElement.querySelector('.hint');if(hint)hint.textContent=fmt(valor,2)+sufixo;}
      sim.atualizarSalvamento?.();
    };

    app().innerHTML = `
      <div class="sim">
        <a class="volta" href="#/home">← espelho</a>
        <div class="sim-grid">
          <div class="painel">
            ${quartosHTML(u,inp.quartos)}
            ${plantaHTML(u,cfg,inp.quartos)}
            ${STORE.isAdmin() ? `<div class="foto-acao">
              <input type="file" id="s-foto" accept="image/jpeg,image/png,image/*" style="display:none">
              <button class="btn-mini" id="s-fotobtn">📷 Planta ${quartosLabel(inp.quartos)} do tipo ${tipoDe(u)}${tipoDe(u) === 'LOJA' ? '' : ' — vale para todas as unidades final ' + tipoDe(u)}</button>
              <button class="btn-mini" id="s-girar" title="girar 90°">↻ girar imagem</button>
            </div>` : ''}
            <h2 class="dv-unit-title">${uiIcon('key')}Unidade ${esc(u.unidade)} ${u.status !== 'Disponível' ? `<span class="badge ${u.status === 'Vendido' ? 'b-red' : 'b-warn'}">${u.status}</span>` : ''}</h2>
            <div class="linhas">
              <div><span>Andar</span><b>${u.andar === 0 ? 'Térreo' : u.andar + 'º'}</b></div>
              <div><span>Área</span><b>${u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '—'}</b></div>
              <div><span>Valor da tabela escolhida</span><b id="s-valor-tabela">${fmt(sim.tabela?.valorTabela,2)}</b></div>
              <div><span>Desconto na tabela escolhida</span><b id="s-desconto">${sim.tabela?.desconto == null ? 'Não registrado' : pct(sim.tabela.desconto)}</b></div>
              <div class="destaque"><span>VALOR NEGOCIADO</span><b id="s-valor-negociado">${fmt(neg,2)}</b></div>
            </div>

            <section id="s-tabela-box" class="sim-tabela-box" aria-label="Tabela de preços da proposta"></section>
            <h3>Negociação</h3>
            <div class="form">
              <label>Cliente<input id="s-cliente" value="${esc(inp.cliente)}" placeholder="nome do cliente"></label>
              <label>Telefone do cliente<input id="s-clientetel" type="tel" inputmode="tel" value="${esc(inp.clienteTel)}" placeholder="(34) 9 9999-9999"></label>
              <label>Corretor <span class="nota" style="font-weight:400">— em nome de quem sai a proposta</span>
                <select id="s-corretor">${rosterCorr.map((r) => { const k = chaveAutor(r); return `<option value="${esc(k)}" ${k === sim.corretorKey ? 'selected' : ''}>${esc(corrLabel(r))}</option>`; }).join('')}</select></label>
              <label>Data da proposta<input id="s-data" type="date" value="${inp.dataProposta}"></label>
              <label>Dia de vencimento<input id="s-dia" type="number" min="1" max="28" value="${inp.diaVenc}"></label>
            </div>

            <h3>Pagamento</h3>
            ${perso ? `<div class="sim-pagamento-atalho"><button type="button" class="btn-lime" id="s-diluir" ${(minimoRegra()?inp.balQtde===0:inp.finalPct===0 && inp.balQtde===0) ? 'disabled' : ''}>${minimoRegra()?'Diluir balões nas parcelas':'Diluir balão nas parcelas'}</button>${sim.antesDiluir ? '<button type="button" class="btn-mini" id="s-restaurar">Restaurar balão</button>' : ''}<span class="nota">${minimoRegra()?'Distribui os balões nas mensais, mantendo a parcela final e seu mínimo.':'Distribui a parcela final e os balões nas mensais. Mantém a entrada e a quantidade de parcelas.'}</span></div>` : ''}
            <div class="form">
              <label>Forma<select id="s-forma">${PLANO.FORMAS.map((f) => `<option value="${f.id}" ${inp.forma === f.id ? 'selected' : ''}>${f.label}</option>`).join('')}</select></label>
              ${perso ? `
              <label>Entrada (%)<input id="s-entpct" type="number" step="0.5" value="${inp.entradaPct}"><span class="hint">${fmt(plano.ent,2)}</span></label>
              <label>Parcela final — chaves (%)<input id="s-finpct" type="number" step="0.5" value="${inp.finalPct}"><span class="hint">${fmt(plano.fin,2)}</span></label>
              <label>Parcelas mensais (nº)<input id="s-nparc" type="number" value="${inp.nParcelas}"><span class="hint">${fmt(plano.vParc, 2)}/mês</span></label>
              <label>Balões (qtde)<input id="s-balq" type="number" value="${inp.balQtde}"></label>
              <label>Valor do balão<input id="s-balv" type="number" value="${inp.balValor}"></label>
              <label>1º balão no mês<input id="s-balp" type="number" value="${inp.balPrimeiro}"></label>
              <label>Repete a cada (meses)<input id="s-bali" type="number" value="${inp.balIntervalo}"></label>
              <label>Parcela final — mês<input id="s-chaves" type="number" value="${inp.chavesMes}"></label>` : ''}
              <label>Comissão<select id="s-comissao"><option value="padrao" ${!inp.semComissao?'selected':''}>Com comissão (${pctStr(inp.corretagemPct)})</option><option value="sem" ${inp.semComissao?'selected':''}>Sem comissão</option></select><span class="nota sim-comissao-nota">Nesta proposta. O valor do imóvel permanece igual.</span></label>
              <label>Índice de correção<select id="s-indice">${['INCC', 'IPCA'].map((x) => `<option ${inp.indice === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
            </div>
            <div id="s-avisos" role="status">${avisosHTML()}</div>
            ${u.status === 'Vendido' ? '<div class="aviso">⚠ Esta unidade está VENDIDA.</div>' : ''}
          </div>

          <div class="painel">
            <div id="s-resumo" aria-live="polite">${resumoHTML()}</div>
            <div class="acoes">
              <button class="btn" id="s-salvar">💾 Salvar proposta</button>
              <button class="btn" id="s-pdf">📄 PDF</button>
            </div>
            <p class="nota" id="s-salvo" role="status"></p>
            <div id="s-cronograma">${cronogramaHTML()}</div>
          </div>
        </div>
      </div>`;
    ativarFotos();
    ligarQuartos(q=>{inp.quartos=q;_sujo=true;vSim(unidadeId,propostaId);});
    { const fz = fotoDe(u, cfg,inp.quartos); const sf = $('.sim-foto'); if (fz && sf) { sf.style.cursor = 'zoom-in'; sf.onclick = () => abrirVisor([fz], 0); } }

    const fbtn = $('#s-fotobtn');
    if (fbtn) {
      fbtn.onclick = () => $('#s-foto').click();
      $('#s-foto').onchange = async (e) => {
        const tipoAntes = tipoDe(u); // revalida contexto pós-await (blueprint)
        const file = e.target.files[0]; if (!file) return;
        toast('Enviando foto…');
        await STORE.anexarFotoTipo(tipoAntes, file,inp.quartos);
        toast('Foto do tipo ' + tipoAntes + ' salva ✓ (vale para todas)');
        vSim(unidadeId, propostaId);
      };
      $('#s-girar').onclick = async () => {
        const tipoAntes = tipoDe(u);
        toast('Girando imagem…');
        const ok = await STORE.girarFotoTipo(tipoAntes,inp.quartos);
        toast(ok ? 'Imagem girada ✓' : 'Sem imagem para girar', !ok);
        vSim(unidadeId, propostaId);
      };
    }

    // Entradas atualizam só os resultados, preservando foco e cliques no formulário.
    const liga = (id,campo,num) => {const el=$(id);if(!el)return;el.oninput=()=>{inp[campo]=num?(parseFloat(el.value)||0):el.value;_sujo=true;atualizarResultados();};};
    const contexto=sim, renderId=Symbol('sim');sim.renderId=renderId;
    const redesenhar=()=>vSim(unidadeId,propostaId);
    const pintarTabelas=()=>{
      const box=$('#s-tabela-box');if(!box||sim!==contexto||sim.renderId!==renderId)return;
      const escolhida=sim.tabela;
      const igual=t=>t.versao===escolhida?.versao&&t.dataTabela===escolhida?.dataTabela&&t.tabelaId===escolhida?.tabelaId&&t.neg===escolhida?.neg&&t.desconto===escolhida?.desconto;
      const opcoes=[...(escolhida?[{...escolhida,key:'selecionada'}]:[]),...sim.tabelas.filter(t=>!igual(t))];
      box.innerHTML=`<label for="s-tabela">Versão da tabela para esta proposta</label><select id="s-tabela">${opcoes.map(t=>`<option value="${esc(t.key)}">${t.key==='selecionada'?'Em uso · ':''}${esc(t.versao||'Valor salvo sem versão')}${t.dataTabela?' · '+esc(t.dataTabela):''} · ${fmt(t.neg,2)}${t.origem==='reconstruida'?' · base reconstruída':''}</option>`).join('')}</select><p class="nota" role="status">${escolhida?.observacao?esc(escolhida.observacao):'A escolha altera somente esta proposta e será identificada no PDF.'}</p>${sim.historicoEstado==='carregando'?'<p class="nota" role="status">Consultando versões anteriores…</p>':sim.historicoEstado==='erro'?'<p class="aviso">Não foi possível carregar as versões anteriores. O valor em uso foi mantido.</p><button type="button" class="btn-mini" id="s-tabela-retentar">Tentar novamente</button>':''}`;
      $('#s-tabela').onchange=e=>{const t=opcoes.find(x=>x.key===e.target.value);if(!t)return;sim.tabela={...t};_sujo=true;pintarTabelas();atualizarResultados();};
      const retry=$('#s-tabela-retentar');if(retry)retry.onclick=carregarTabelas;
    };
    const carregarTabelas=async()=>{
      if(sim.historicoEstado==='carregando')return;sim.historicoEstado='carregando';pintarTabelas();
      try{
        if(u.precoTabelaReferencia!==undefined){
          const r=await STORE.api('vendasCondicoes',{operacao:'carregar',unidadeId:u.id});if(sim!==contexto)return;
          if(!Array.isArray(r.tabelas))throw Error('Referência incompleta');sim.tabelas=r.tabelas;
        }else{
          const r=await STORE.api('precosHistorico');if(sim!==contexto)return;if(!Array.isArray(r.historico))throw Error('Histórico incompleto');sim.tabelas=window.DiamondProposta.tabelas(u,cfg,r.historico);
        }
        if(!sim.tabela&&sim.tabelas[0]){sim.tabela={...sim.tabelas[0]};atualizarResultados();}
        sim.historicoEstado='pronto';
      }
      catch(e){if(sim!==contexto)return;sim.historicoEstado='erro';}
      sim.pintarTabelas?.();
    };
    sim.pintarTabelas=pintarTabelas;
    pintarTabelas();if(sim.historicoEstado==='inicial')carregarTabelas();
    window.DiamondRede?.preencherAutores($('#s-corretor'),rosterCorr,sim.corretorKey);
    {const el=$('#s-corretor');if(el)el.onchange=e=>{sim.corretorKey=e.target.value;_simCorretorKey=e.target.value;_sujo=true;sim.atualizarSalvamento?.();};}
    liga('#s-cliente','cliente');liga('#s-clientetel','clienteTel');liga('#s-data','dataProposta');liga('#s-dia','diaVenc',1);
    $('#s-forma').onchange=e=>{inp.forma=e.target.value;_sujo=true;redesenhar();};liga('#s-indice','indice');
    liga('#s-entpct','entradaPct',1);liga('#s-finpct','finalPct',1);liga('#s-nparc','nParcelas',1);liga('#s-balq','balQtde',1);liga('#s-balv','balValor',1);liga('#s-balp','balPrimeiro',1);liga('#s-bali','balIntervalo',1);liga('#s-chaves','chavesMes',1);
    $('#s-comissao').onchange=e=>{inp.semComissao=e.target.value==='sem';_sujo=true;atualizarResultados();};
    const diluir=$('#s-diluir');if(diluir)diluir.onclick=()=>{try{const novo=window.DiamondProposta.diluir(inp);if(minimoRegra())novo.finalPct=Math.max(minimoRegra(),inp.finalPct);sim.antesDiluir={finalPct:inp.finalPct,balQtde:inp.balQtde,balValor:inp.balValor};Object.assign(inp,novo);_sujo=true;redesenhar();}catch(e){toast(e.message,true);}};
    const restaurar=$('#s-restaurar');if(restaurar)restaurar.onclick=()=>{Object.assign(inp,sim.antesDiluir);sim.antesDiluir=null;_sujo=true;redesenhar();};

    const montaProposta = () => {
      const c = resolveCorr(); // corretor escolhido no seletor (resolvido na hora de salvar/gerar)
      return {
        ...sim.original,
        ...dadosQuartos(u,cfg,inp.quartos,Number(sim.tabela?.neg||0)),
        tabela: {...sim.tabela},
        id: sim.propostaId || ('p-' + Date.now() + '-' + u.unidade), vaga: sim.vaga || null,
        unidadeId: u.id, unidade: u.unidade, area: u.area,
        cliente: inp.cliente.trim(), clienteTel: inp.clienteTel.trim(),
        ...autoriaProposta(c),
        neg, forma: inp.forma, formaLabel: plano.formaLabel,
        inp: { ...inp }, criadoEm: sim.criadoEm || new Date().toISOString(),
      };
    };
    const valida = () => {
      calcular();
      if(!neg || !Number.isFinite(neg)){toast('Selecione uma tabela com preço válido para a unidade.',true);return false;}
      if (!inp.cliente.trim()) { toast('Preencha o nome do cliente.', true); return false; }
      if (u.status === 'Vendido' && !podeSimularCompleto()) { toast('Unidade vendida — fale com o administrador.', true); return false; }
      if (inp.forma==='perso' && [inp.entradaPct,inp.finalPct,inp.nParcelas,inp.balQtde,inp.balValor,inp.balPrimeiro,inp.balIntervalo,inp.chavesMes].some(n=>!Number.isFinite(n)||n<0)){toast('Confira os valores do pagamento: não use números negativos.',true);return false;}
      if (avisoRegra()) { toast(avisoRegra(),true); return false; }
      if (plano.parcelaNegativa) { toast('Ajuste o plano: entrada + parcela final + balões passam de 100%.', true); return false; }
      if (!plano.fecha) { toast('O plano não fecha com o valor negociado — confira parcelas e balões.', true); return false; }
      return true;
    };
    sim.atualizarSalvamento=()=>{
      if(sim!==contexto||sim.renderId!==renderId||!sim.salvamento)return;
      const estado=$('#s-salvo');if(!estado)return;
      const {p,corretorKey}=sim.salvamento;
      const pendente=STORE.filaGet().some(x=>x.action==='upsertProposta'&&x.proposta?.id===p.id);
      const local=STORE.getPropostas().find(x=>x.id===p.id);
      const igual=local?.neg===p.neg&&local?.cliente===p.cliente&&JSON.stringify(local?.tabela)===JSON.stringify(p.tabela)&&JSON.stringify(local?.inp)===JSON.stringify(p.inp);
      const erroSync=STORE.status().estado==='erro';
      const mudou=JSON.stringify(inp)!==JSON.stringify(p.inp)||JSON.stringify(sim.tabela)!==JSON.stringify(p.tabela)||sim.corretorKey!==corretorKey;
      estado.textContent=mudou?'Você fez novas alterações. Salve novamente para registrá-las.':!igual?'A proposta mudou na nuvem. Reabra o registro antes de continuar.':erroSync?'Não foi possível confirmar a sincronização. Confira o aviso no topo.':pendente?'Salva neste dispositivo. Aguardando sincronização com a nuvem.':'✓ Proposta salva na nuvem com a tabela e as condições escolhidas.';
      if(!mudou&&igual&&!erroSync&&!pendente)_sujo=false;
    };
    sim.atualizarSalvamento();
    $('#s-salvar').onclick = async () => {
      if (!valida()) return;
      const p = montaProposta();
      const b=$('#s-salvar'),estado=$('#s-salvo');b.disabled=true;
      try{
        const salva=STORE.salvarProposta(p);sim.propostaId=p.id;sim.criadoEm=p.criadoEm;sim.original=salva;
        sim.salvamento={p,corretorKey:sim.corretorKey};
        estado.textContent='Proposta salva neste dispositivo. Sincronizando…';
        await STORE.trySync();
        if(contexto===sim)sim.atualizarSalvamento?.();
      }catch(e){if(contexto===sim&&estado.isConnected)estado.textContent='Não foi possível confirmar a gravação: '+e.message;}
      finally{b.disabled=false;}
    };
    $('#s-pdf').onclick = async () => {
      if (!valida()) return;
      const b=$('#s-pdf');b.disabled=true;
      try{const p=montaProposta();p.resumoEnvio=resumoDoPlano(p,plano);const {doc,nome}=await gerarPDF(p,plano,cfg);await baixarPropostaArquivada(doc,nome,p);sim.propostaId=p.id;sim.criadoEm=p.criadoEm;sim.original=STORE.getPropostas().find(x=>x.id===p.id)||p;sim.salvamento={p,corretorKey:sim.corretorKey};if(contexto===sim)sim.atualizarSalvamento?.();toast('PDF salvo no CRM e baixado ✓');}
      catch(e){toast('Não foi possível gerar o PDF: '+e.message,true);}
      finally{b.disabled=false;}
    };
    // (botão WhatsApp removido — voltará quando integrar a API oficial do WhatsApp)
  }

  async function baixarPropostaArquivada(doc,nome,proposta){
    const base64=doc.output('datauristring').split(',')[1];
    await STORE.arquivarPropostaPdf(base64,proposta);
    doc.save(nome);
  }
  function resumoDoPlano(p,plano){
    const validade=new Date((p.inp.dataProposta||STORE.diaLocalISO(p.criadoEm))+'T12:00:00');validade.setDate(validade.getDate()+7);
    return{modalidade:plano.formaLabel,validade:STORE.ymdLocal(validade),itens:[
      ...itensQuartos(p),
      {rotulo:'Entrada',valor:fmt(plano.ent,2)},
      {rotulo:'Parcelas mensais',valor:PLANO.resumoMensais(plano,fmt)+' (valores nominais)'},
      {rotulo:'Balões',valor:plano.balQtde?plano.balQtde+' × '+fmt(plano.balValor,2):'Sem balões'},
      {rotulo:'Parcela final',valor:fmt(plano.fin,2)+' · mês '+plano.chavesMes},
      {rotulo:'Correção',valor:p.inp.indice||'INCC'}]};
  }

  // Recupera a planta antes de liberar qualquer PDF. A segunda tentativa ignora
  // o cache, incluindo imagens antigas que existem mas não podem ser decodificadas.
  async function plantaParaProposta(u, cfg, proposta = {}) {
    const quartos = window.DiamondProposta.quartos(u, proposta.quartos);
    const fileId = proposta.fotoPlantaId || (u && window.DiamondProposta.fotoPlanta(u, cfg, quartos));
    if (!fileId && quartos === 2) return { pendente: 'Planta de 2 quartos a cadastrar' };
    if (!fileId) throw new Error('Planta não cadastrada para esta unidade. Cadastre a imagem em Configurações antes de gerar a proposta.');
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      try {
        const foto = await STORE.obterFoto(fileId, { atualizar: tentativa > 0 });
        if (!foto) continue;
        const durl = `data:${foto.mime};base64,${foto.base64}`;
        const dim = await new Promise((res, rej) => {
          const i = new Image();
          const timer = setTimeout(() => { i.onload = i.onerror = null; rej(new Error('Tempo de leitura da planta esgotado')); }, 8000);
          i.onload = () => { clearTimeout(timer); i.width > 0 && i.height > 0 ? res({ w: i.width, h: i.height }) : rej(new Error('Planta inválida')); };
          i.onerror = () => { clearTimeout(timer); rej(new Error('Planta inválida')); };
          i.src = durl;
        });
        return { foto, durl, dim };
      } catch (e) { /* mais uma tentativa, diretamente na nuvem */ }
    }
    throw new Error('Não foi possível carregar a planta desta unidade. A proposta não foi gerada. Confira a conexão e tente novamente; se persistir, confira a imagem em Configurações.');
  }

  function fichaQuartosPDF(u, proposta = {}) {
    const quartos = window.DiamondProposta.quartos(u, proposta.quartos);
    if (!quartos) return [];
    const adicional = proposta.acrescimoQuartos ?? window.DiamondProposta.adicionalQuartos(u, quartos);
    return [[['Apartamento', quartos === 2 ? '2 quartos' : '1 quarto'], ['Acréscimo', adicional ? fmt(adicional, 2) : 'Sem acréscimo']]];
  }
  function tituloPlantaPDF(u, proposta = {}) {
    const quartos = window.DiamondProposta.quartos(u, proposta.quartos);
    return `Unidade ${u?.unidade || proposta.unidade} · planta ilustrada${quartos ? ' · ' + (quartos === 2 ? '2 quartos' : '1 quarto') : ''}`;
  }

  // ---------- PDF ----------
  const _imgCache = {};
  async function imgData(url) {
    if (url in _imgCache) return _imgCache[url];
    try {
      const blob = await (await fetch(url)).blob();
      _imgCache[url] = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
    } catch (e) { return null; } // NÃO grava a falha: uma queda de rede desligaria as logos de TODOS os PDFs até recarregar
    return _imgCache[url];
  }
  // logo da imobiliária p/ o rodapé do PDF (co-marca). null se a empresa não tem logo (ou é o admin/Domo).
  async function carregarLogoImob(corretorUsuario) {
    // Com corretorUsuario (proposta reaberta do Histórico), usa a logo da
    // empresa DONA da proposta — senão o admin regenerava o PDF sem marca.
    let logoId = null;
    if (corretorUsuario) {
      const dono = (STORE.getUsuarios() || []).find((x) => x.usuario === corretorUsuario);
      if (dono && dono.logoId) logoId = dono.logoId;
    }
    if (!logoId) {
      const s = STORE.getUser() || {};
      if (!s.logoId || s.papel === 'admin') return null;
      logoId = s.logoId;
    }
    const f = await STORE.obterFoto(logoId);
    if (!f) return null;
    const dataUrl = `data:${f.mime};base64,${f.base64}`;
    const dim = await new Promise((res) => { const i = new Image(); i.onload = () => res({ w: i.width, h: i.height }); i.onerror = () => res(null); i.src = dataUrl; });
    if (!dim || !dim.w || !dim.h) return null;
    return { dataUrl, fmt: f.mime.includes('png') ? 'PNG' : 'JPEG', w: dim.w, h: dim.h };
  }
  // desenha "apresentado por [logo]" centralizado, com a base em baseY
  function desenhaLogoRodape(doc, logo, CX, baseY) {
    if (!logo) return;
    const lh = 20, lw = Math.min(150, lh * (logo.w / logo.h));
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(150, 150, 154);
    doc.text('apresentado por', CX, baseY - lh - 3, { align: 'center' });
    doc.addImage(logo.dataUrl, logo.fmt, CX - lw / 2, baseY - lh, lw, lh);
  }
  async function gerarPDF(p, plano, cfg) {
    if(p.tabela)cfg={...cfg,versao:p.tabela.versao||'versão não registrada',dataTabela:p.tabela.dataTabela||'data não registrada'};
    if (!window.jspdf) await window.DiamondAssets?.pdf();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = 595, H = 842, M = 40;
    const perso = plano.forma === 'perso';
    const LIME = [228, 247, 43];
    const [logoD, logoM, logoImob] = await Promise.all([imgData('pdf-diamond.jpg'), imgData('pdf-domo.jpg'), carregarLogoImob(p.corretorUsuario)]);
    const BAND = 74, CTOP = 90, CX = W / 2;
    // CABEÇALHO: o texto é centrado no ESPAÇO LIVRE entre as duas logos, não no
    // meio da página. As logos têm larguras diferentes (Diamond 149, Domo 81),
    // então o meio da página cai 34pt à esquerda do meio real do vão: o texto
    // encostava na Diamond e sobrava um buraco antes da Domo. Na página 2 era
    // pior, porque o "· pág. 2" alarga a linha e ela cresce para os dois lados.
    // Se ainda assim não couber, a fonte encolhe até caber — nunca invade a logo.
    const cab = (pag) => {
      doc.setFillColor(0, 0, 0); doc.rect(0, 0, W, BAND, 'F');
      let bordaEsq = M, bordaDir = W - M;
      if (logoD) { const h = 20, w = h * 640 / 86; doc.addImage(logoD, 'JPEG', M, (BAND - h) / 2, w, h); bordaEsq = M + w; }        // Diamond amarela (esq.)
      if (logoM) { const h = 26, w = h * 520 / 167; doc.addImage(logoM, 'JPEG', W - M - w, (BAND - h) / 2, w, h); bordaDir = W - M - w; } // Domo branca (dir.)
      const GAP = 16;                                   // respiro obrigatório até cada logo
      const x0 = bordaEsq + GAP, x1 = bordaDir - GAP;
      const cxLivre = (x0 + x1) / 2, largLivre = Math.max(60, x1 - x0);
      // Reduz o corpo da fonte até o texto caber no vão (piso para não sumir).
      const ajusta = (txt, tam, min) => {
        let t = tam;
        while (t > min) { doc.setFontSize(t); if (doc.getTextWidth(txt) <= largLivre) break; t -= 0.5; }
        doc.setFontSize(t);
        return t;
      };
      const titulo = 'PLANO DE PAGAMENTO';
      doc.setTextColor(LIME[0], LIME[1], LIME[2]); doc.setFont('helvetica', 'bold');
      ajusta(titulo, 13, 8);
      doc.text(titulo, cxLivre, 34, { align: 'center' });
      const sub = `Edifício Diamond · Domo Construtora · tabela ${cfg.dataTabela || ''} · ${cfg.versao || ''}${pag > 1 ? ' · pág. ' + pag : ''}`;
      doc.setTextColor(190, 190, 190); doc.setFont('helvetica', 'italic');
      ajusta(sub, 7.5, 5.5);
      doc.text(sub, cxLivre, 48, { align: 'center' });
    };
    cab(1);
    let y = CTOP;

    // logomarca da imobiliária cadastrada — centralizada, abaixo da barra (só pág. 1)
    if (logoImob) {
      const lh = 34, lw = Math.min(220, lh * (logoImob.w / logoImob.h));
      doc.addImage(logoImob.dataUrl, logoImob.fmt, CX - lw / 2, y - 6, lw, lh);
      y += 40;
    }

    // ---- ficha compacta com linhas zebradas (rótulo + valor na mesma linha, 2 colunas)
    const propData = plano.cronograma[0] && plano.cronograma[0].data ? new Date(plano.cronograma[0].data) : new Date();
    const validade = new Date(propData.getTime()); validade.setDate(validade.getDate() + 7);
    const area = p.area ? ' · ' + p.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '';
    const fichas = [
      ...(p.tabela ? [[['Tabela escolhida',p.tabela.versao||'Não registrada'],['Data da tabela',p.tabela.dataTabela||'Não registrada']]] : []),
      ...fichaQuartosPDF(STORE.unidadePorId(p.unidadeId) || { unidade: p.unidade }, p),
      ...(p.inp?.semComissao ? [[['Comissão','Sem comissão'],['Condição','Nesta proposta']]] : []),
      ...(p.vaga ? [[['Vaga', p.vaga.codigo], ['Pavimento', p.vaga.pavimento]]] : []),
      [['Cliente', p.cliente || '—'], ['Telefone', p.clienteTel || '—']],
      [['Corretor', p.corretor || '—'], ['Telefone', p.corretorTel || '—']],
      [['Unidade', p.unidade + area], ['Forma', plano.formaLabel]],
      [['Valor negociado', fmt(plano.neg,2)], ['Proposta em', fmtData(propData)]],
      [['Vencimentos', 'todo dia ' + (p.inp.diaVenc || 10)], ['Correção', (p.inp && p.inp.indice) || 'INCC']],
    ];
    const RH = 20, COLW = (W - 2 * M) / 2, colX = [M, M + COLW];
    fichas.forEach((row, i) => {
      if (i % 2 === 0) { doc.setFillColor(244, 244, 246); doc.rect(M, y, W - 2 * M, RH, 'F'); }
      row.forEach((f, c) => {
        const x = colX[c] + 8;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(122, 122, 128);
        const lab = String(f[0]) + ':';
        doc.text(lab, x, y + 13);
        const lw = doc.getTextWidth(lab);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(26, 26, 26);
        doc.text(String(f[1] || '—'), x + lw + 5, y + 13, { maxWidth: COLW - lw - 24 });
      });
      y += RH;
    });

    // ---- faixa de validade (7 dias)
    y += 6;
    doc.setFillColor(245, 249, 218); doc.rect(M, y, W - 2 * M, 18, 'F');
    doc.setFillColor(LIME[0], LIME[1], LIME[2]); doc.rect(M, y, 3, 18, 'F'); // filete lima à esquerda
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(60, 66, 0);
    doc.text(`PROPOSTA VÁLIDA POR 7 DIAS — até ${fmtData(validade)}`, M + 12, y + 12);
    y += 28;

    doc.setFillColor(245,245,238);doc.rect(M,y,W-2*M,54,'F');
    doc.setTextColor(26,26,26);doc.setFont('helvetica','bold');doc.setFontSize(9);
    doc.text('RESUMO DO PAGAMENTO (VALORES NOMINAIS)',M+10,y+13);
    doc.setFont('helvetica','normal');doc.setFontSize(8.5);
    doc.text('Entrada: '+fmt(plano.ent,2)+' | Mensais: '+PLANO.resumoMensais(plano,fmt),M+10,y+29);
    doc.text((plano.balQtde?'Balões: '+plano.balQtde+' x '+fmt(plano.balValor,2):'Sem balões')+' | Final: '+fmt(plano.fin,2)+(plano.fin?' no mês '+plano.chavesMes:''),M+10,y+44);
    y+=66;
    const linhas = PLANO.linhasSeparadas(plano);
    const col = [M, M + 40, M + 120, W - M];
    const cabecalhoTab = () => {
      doc.setFillColor(26, 26, 26); doc.rect(M, y, W - 2 * M, 20, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      doc.text('Mês', col[0] + 6, y + 14); doc.text('Vencimento', col[1] + 6, y + 14);
      doc.text('Descrição', col[2] + 6, y + 14); doc.text('Valor', col[3] - 6, y + 14, { align: 'right' });
      y += 20;
    };
    cabecalhoTab();
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    let pag = 1, nBal = 0;
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i];
      if (y > H - 62) { doc.addPage(); pag++; cab(pag); y = CTOP; cabecalhoTab(); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); }
      if (i % 2) { doc.setFillColor(247, 247, 247); doc.rect(M, y, W - 2 * M, 16, 'F'); }
      const de = [];
      if (l.entrada) de.push(perso ? `Entrada (${pctStr(p.inp.entradaPct)})` : 'Entrada / sinal');
      if (l.parcela) de.push(`Parcela ${l.m}/${plano.nParc}`);
      if (l.balao) { nBal++; de.push(plano.balQtde > 1 ? `Balão ${nBal} de ${plano.balQtde}` : 'Balão'); }
      if (l.chaves) de.push(perso ? `Parcela final (${pctStr(p.inp.finalPct)})` : 'Parcela final');
      doc.setTextColor(26, 26, 26);
      doc.text(String(l.m), col[0] + 6, y + 12);
      doc.text(fmtData(l.data), col[1] + 6, y + 12);
      doc.text(de.join(' + '), col[2] + 6, y + 12);
      doc.text(fmt(l.total, 2), col[3] - 6, y + 12, { align: 'right' });
      y += 16;
    }
    // O total e as duas notas precisam caber juntos, inclusive com a ficha ampliada.
    if (y + 46 > H - 24) { doc.addPage(); pag++; cab(pag); y = CTOP; }
    doc.setFillColor(LIME[0], LIME[1], LIME[2]); doc.rect(M, y, W - 2 * M, 20, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(26, 26, 26);
    doc.text('TOTAL', col[0] + 6, y + 14);
    doc.text(fmt(plano.totalNominal, 2), col[3] - 6, y + 14, { align: 'right' });
    y += 34;
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(115, 115, 115);
    // Sem balões (plano à vista, ou balões diluídos nas parcelas) o rodapé não
    // pode prometer correção "de balões" que não existem no cronograma.
    doc.text(`Valores nominais na data da proposta. ${plano.balQtde ? 'Parcelas e balões corrigidos' : 'Parcelas corrigidas'} por ${(p.inp && p.inp.indice) || 'INCC'} conforme contrato.`, M, y);
    doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')} por ${p.corretor}${p.corretorTel ? ' · ' + p.corretorTel : ''}.`, M, y + 12);
    y += 30;

    {
      const unidade = STORE.unidadePorId(p.unidadeId) || { unidade: p.unidade };
      const planta = await plantaParaProposta(unidade, cfg, p);
      if (planta.pendente) {
        if (y + 35 > H - 30) { doc.addPage(); pag++; cab(pag); y = CTOP; }
        doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(115, 115, 115);
        doc.text(planta.pendente, M, y + 14); y += 35;
      } else {
      const { foto, durl, dim } = planta;
      // Insere após o texto; usa outra página apenas se a planta não couber.
      const TITULO_H = 22, RESPIRO = 14, RODAPE = 30;
      const maxW = W - 2 * M;
      const maxH = H - RODAPE - CTOP - TITULO_H - RESPIRO - 10;
      const escl = Math.min(maxW / dim.w, maxH / dim.h);
      const dw = dim.w * escl, dh = dim.h * escl;
      if (y + 10 + TITULO_H + dh + RESPIRO > H - RODAPE) { doc.addPage(); pag++; cab(pag); y = CTOP; }
      y += 10;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(26, 26, 26);
      doc.text(tituloPlantaPDF(unidade, p), M, y);
      y += RESPIRO;
      doc.addImage(durl, foto.mime.includes('png') ? 'PNG' : 'JPEG', M + (maxW - dw) / 2, y, dw, dh);
      y += dh;
      }
    }

    // (a logomarca da imobiliária agora sai centralizada abaixo da barra do
    // topo, na 1ª página — não mais no fim do documento)

    const nome = `Proposta-Diamond-${p.unidade}-${(p.cliente || 'cliente').replace(/\s+/g, '_')}.pdf`;
    return { doc, nome };
  }

  // ---------- banda preta compartilhada (logos + título centralizado) ----------
  async function carregarLogos() {
    const [dd, mm] = await Promise.all([imgData('pdf-diamond.jpg'), imgData('pdf-domo.jpg')]);
    return { d: dd, m: mm };
  }
  function drawBanda(doc, cfg, titulo, pag, logos) {
    const W = 595, M = 40, BAND = 74, LIME = [228, 247, 43], GAP = 14;
    doc.setFillColor(0, 0, 0); doc.rect(0, 0, W, BAND, 'F');
    let esq = M, dir = W - M; // bordas internas das logos, quando elas existem
    if (logos.d) { const h = 20, w = h * 640 / 86; doc.addImage(logos.d, 'JPEG', M, (BAND - h) / 2, w, h); esq = M + w; }
    if (logos.m) { const h = 26, w = h * 520 / 167; doc.addImage(logos.m, 'JPEG', W - M - w, (BAND - h) / 2, w, h); dir = W - M - w; }
    // Centraliza no ESPAÇO LIVRE entre as logos, encolhendo se não couber. Centralizar
    // na página inteira encostava o texto na logo DIAMOND — as logos são assimétricas,
    // e o subtítulo com "pág. N" chegava a invadi-la em 6,6pt.
    const cx = (esq + dir) / 2, livre = Math.max(60, (dir - esq) - 2 * GAP);
    // encolhe até o piso; se AINDA não couber (data/versão muito longas), corta —
    // o piso de fonte sozinho não garante nada, e o texto invadiria as duas logos
    const ajusta = (txt, base, min) => {
      let s = base; doc.setFontSize(s);
      while (s > min && doc.getTextWidth(txt) > livre) { s -= 0.25; doc.setFontSize(s); }
      let t = txt;
      while (t.length > 1 && doc.getTextWidth(t) > livre) t = t.slice(0, -1);
      return t === txt ? txt : t.slice(0, -1) + '…';
    };
    doc.setTextColor(LIME[0], LIME[1], LIME[2]); doc.setFont('helvetica', 'bold');
    doc.text(ajusta(titulo, 13, 8), cx, 34, { align: 'center' });
    doc.setTextColor(190, 190, 190); doc.setFont('helvetica', 'italic');
    const sub = `Edifício Diamond · Domo Construtora · tabela ${cfg.dataTabela || ''} · ${cfg.versao || ''}${pag > 1 ? ' · pág. ' + pag : ''}`;
    doc.text(ajusta(sub, 7.5, 5.5), cx, 48, { align: 'center' });
  }

  // ---------- proposta simples (só o valor da unidade — usada pelo corretor) ----------
  async function gerarPropostaSimples(u, cfg, cliente, clienteTel, user, vaga = null, proposta = {}) {
    if (!window.jspdf) await window.DiamondAssets?.pdf();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = 595, H = 842, M = 40, CX = W / 2, LIME = [228, 247, 43];
    const logos = await carregarLogos();
    const logoImob = await carregarLogoImob();
    drawBanda(doc, cfg, 'PROPOSTA', 1, logos);
    let y = 92;
    // logomarca da imobiliária — centralizada abaixo da banda (igual ao plano)
    if (logoImob) {
      const lh = 34, lw = Math.min(220, lh * (logoImob.w / logoImob.h));
      doc.addImage(logoImob.dataUrl, logoImob.fmt, CX - lw / 2, y - 6, lw, lh);
      y += 40;
    }
    const vt = Number.isFinite(proposta.neg) ? proposta.neg : window.DiamondProposta.valorComQuartos(valorNegociadoTabela(u, cfg), u, proposta.quartos);
    const temDesc = (u.desconto || 0) > 0;
    const areaS = u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '—';
    const prop = new Date();
    const validade = new Date(prop.getTime()); validade.setDate(validade.getDate() + 7);
    const fichas = [
      ...(vaga ? [[['Vaga', vaga.codigo], ['Pavimento', vaga.pavimento]]] : []),
      ...fichaQuartosPDF(u, proposta),
      [['Cliente', cliente || '—'], ['Telefone', clienteTel || '—']],
      [['Corretor', (user && user.nome) || '—'], ['Telefone', (user && user.telefone) || '—']],
      [['Unidade', String(u.unidade)], ['Andar', u.andar === 0 ? 'Térreo' : u.andar + 'º']],
      [['Área', areaS], ['Proposta em', fmtData(prop)]],
      ...(temDesc ? [[['Valor de tabela', fmt(valorTabela(u, cfg))], ['Desconto', '− ' + pct(u.desconto)]]] : []),
    ];
    const RH = 20, COLW = (W - 2 * M) / 2, colX = [M, M + COLW];
    fichas.forEach((row, i) => {
      if (i % 2 === 0) { doc.setFillColor(244, 244, 246); doc.rect(M, y, W - 2 * M, RH, 'F'); }
      row.forEach((f, c) => {
        const x = colX[c] + 8;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(122, 122, 128);
        const lab = String(f[0]) + ':'; doc.text(lab, x, y + 13);
        const lw = doc.getTextWidth(lab);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(26, 26, 26);
        doc.text(String(f[1] || '—'), x + lw + 5, y + 13, { maxWidth: COLW - lw - 24 });
      });
      y += RH;
    });
    y += 14;
    // caixa de valor em destaque
    doc.setFillColor(245, 249, 218); doc.rect(M, y, W - 2 * M, 52, 'F');
    doc.setFillColor(LIME[0], LIME[1], LIME[2]); doc.rect(M, y, 4, 52, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 96, 20);
    doc.text('VALOR DA UNIDADE', M + 18, y + 19);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(23); doc.setTextColor(26, 26, 26);
    doc.text(u.precoBase ? fmt(vt, 2) : 'Sob consulta', M + 18, y + 43);
    y += 52 + 10;
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(115, 115, 115);
    doc.text(`Proposta válida por 7 dias — até ${fmtData(validade)}.`, M, y); y += 18;
    // Mantém a planta legível; abre uma página se não houver espaço suficiente.
    {
      const planta = await plantaParaProposta(u, cfg, proposta);
      if (planta.pendente) {
        doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(115, 115, 115);
        doc.text(planta.pendente, M, y + 14); y += 35;
      } else {
      const { foto, durl, dim } = planta;
      const maxW = W - 2 * M;
      if (H - y - 90 < 180) { doc.addPage(); drawBanda(doc, cfg, 'PROPOSTA', doc.getNumberOfPages(), logos); y = 100; }
      const escala = Math.min(maxW / dim.w, (H - y - 90) / dim.h);
      const dw = dim.w * escala, dh = dim.h * escala;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(26, 26, 26);
      doc.text(tituloPlantaPDF(u, proposta), M, y); y += 14;
      doc.addImage(durl, foto.mime.includes('png') ? 'PNG' : 'JPEG', M + (maxW - dw) / 2, y, dw, dh);
      y += dh;
      }
    }
    // (logo da imobiliária agora sai grande, centralizada abaixo da banda)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(174, 174, 178);
    // o corretor é da IMOBILIÁRIA dele — o prédio é que é da Domo (o cabeçalho já diz isso)
    doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')}${user && user.nome ? ' · ' + user.nome : ''}${user && user.empresa ? ' · ' + user.empresa : ''}`, CX, H - 30, { align: 'center' });
    const nome = `Proposta-Diamond-${u.unidade}-${(cliente || 'cliente').replace(/\s+/g, '_')}.pdf`;
    return { doc, nome };
  }

  // ---------- PDF da SCP (co-marca Diamond/Domo) ----------
  async function gerarPdfScp(u, base, opts, cfg, user, cliente, tel) {
    if (!window.jspdf) await window.DiamondAssets?.pdf();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = 595, H = 842, M = 40, CX = W / 2, LIME = [228, 247, 43];
    const logos = await carregarLogos();
    const logoImob = await carregarLogoImob();
    drawBanda(doc, cfg, 'PROPOSTA SCP', 1, logos);
    let y = 92;
    if (logoImob) {
      const lh = 34, lw = Math.min(220, lh * (logoImob.w / logoImob.h));
      doc.addImage(logoImob.dataUrl, logoImob.fmt, CX - lw / 2, y - 6, lw, lh);
      y += 40;
    }
    const s = scpCalcular(base, opts, cfg);
    const areaS = u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '—';
    const fichas = [
      ...(opts.vaga ? [[['Vaga', opts.vaga.codigo], ['Pavimento', opts.vaga.pavimento]]] : []),
      ...fichaQuartosPDF(u, opts),
      [['Cliente', cliente || '—'], ['Telefone', tel || '—']],
      [['Corretor', (user && user.nome) || '—'], ['Telefone', (user && user.telefone) || '—']],
      [['Unidade', String(u.unidade)], ['Andar', u.andar === 0 ? 'Térreo' : u.andar + 'º']],
      [['Área', areaS], ['Proposta em', fmtData(new Date())]],
    ];
    const RH = 20, COLW = (W - 2 * M) / 2, colX = [M, M + COLW];
    fichas.forEach((row, i) => {
      if (i % 2 === 0) { doc.setFillColor(244, 244, 246); doc.rect(M, y, W - 2 * M, RH, 'F'); }
      row.forEach((f, c) => {
        const x = colX[c] + 8;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(122, 122, 128);
        const lab = String(f[0]) + ':'; doc.text(lab, x, y + 13); const lw = doc.getTextWidth(lab);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(26, 26, 26);
        doc.text(String(f[1] || '—'), x + lw + 5, y + 13, { maxWidth: COLW - lw - 24 });
      });
      y += RH;
    });
    y += 14;
    // VALOR em destaque — com desconto mostra o valor NEGOCIADO (grande) e o de tabela riscado ao lado
    doc.setFillColor(245, 249, 218); doc.rect(M, y, W - 2 * M, 52, 'F');
    doc.setFillColor(LIME[0], LIME[1], LIME[2]); doc.rect(M, y, 4, 52, 'F');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 96, 20);
    const comDesc = s.descPct > 0;
    doc.text(s.adicionalQuartos ? 'VALOR COM 2 QUARTOS' : comDesc ? 'VALOR (' + s.descTxt + '% DE DESCONTO)' : 'VALOR DE TABELA', M + 18, y + 19);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(23); doc.setTextColor(26, 26, 26);
    doc.text(fmt(s.valor, 2), M + 18, y + 43);
    if (comDesc && !s.adicionalQuartos) { // valor de tabela "de R$ X" riscado, no canto direito
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(120, 120, 120);
      const deTxt = 'de ' + fmt(s.base); const tw = doc.getTextWidth(deTxt); const rx = W - M - 18;
      doc.text(deTxt, rx, y + 32, { align: 'right' });
      doc.setDrawColor(120, 120, 120); doc.setLineWidth(0.8); doc.line(rx - tw, y + 29, rx, y + 29);
    }
    y += 52 + 18;
    // condições SCP
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(26, 26, 26);
    const scpValidade=new Date();scpValidade.setDate(scpValidade.getDate()+7);
    doc.setFontSize(9);doc.text('Válida até '+fmtData(scpValidade),M,y);y+=18;doc.setFontSize(11);
    doc.text('Condições SCP', M, y); y += 7;
    doc.setDrawColor(LIME[0], LIME[1], LIME[2]); doc.setLineWidth(1.5); doc.line(M, y, W - M, y); y += 18;
    const linhaC = (lab, val, forte) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(90, 90, 90); doc.text(lab, M, y);
      doc.setFont('helvetica', forte ? 'bold' : 'normal'); doc.setTextColor(26, 26, 26); doc.text(val, W - M, y, { align: 'right' }); y += 21;
    };
    const idx = cfg.indice || 'INCC';
    if (comDesc) linhaC('Desconto ' + s.descTxt + '% (sobre o valor ' + (s.adicionalQuartos ? 'de 1 quarto' : 'de tabela') + ')', '- ' + fmt(s.desc));
    if (s.adicionalQuartos) linhaC('Acréscimo de 2 quartos', fmt(s.adicionalQuartos));
    if (comDesc || s.adicionalQuartos) linhaC('Valor negociado', fmt(s.valor), true);
    if (s.nParc) linhaC(s.nParc + 'x sem juros', fmt(s.pParc, 2) + '/mês', true);
    if (s.nTot) { const nm = s.nFix + ' + ' + s.nCor; linhaC(nm + ' · parcela' + (s.nFix > 1 ? 's ' : ' ') + scpFaixa(1, s.nFix, ' a ') + ' (fixas)', fmt(s.pNom, 2) + '/mês', true); linhaC(nm + ' · parcela' + (s.nCor > 1 ? 's ' : ' ') + scpFaixa(s.nFix + 1, s.nTot, ' a ') + ' (' + idx + ')', fmt(s.pCor1, 2) + (s.nCor > 1 ? ' a ' + fmt(s.pCorN, 2) : '') + '/mês', true); }
    if (s.corrPct > 0) { linhaC('Corretagem ' + scpPct(s.corrPct) + '%', '- ' + fmt(s.corrValor)); linhaC('Valor líquido (Domo recebe)', fmt(s.liquido), true); }
    y += 6;
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(115, 115, 115);
    const notas = [];
    if (s.nTot) notas.push(scpNotaCor(s, idx) + ' (estimativa pela taxa mensal vigente).');
    if (s.corrPct > 0) notas.push('A corretagem é deduzida do valor que a Domo recebe.');
    notas.push('SCP — Sociedade em Conta de Participação. Valores nominais, sujeitos a análise e formalização em contrato.');
    const wrap = doc.splitTextToSize(notas.join(' '), W - 2 * M);
    doc.text(wrap, M, y); y += wrap.length * 11 + 10;
    // Mantém a planta legível; abre uma página se não houver espaço suficiente.
    {
      const planta = await plantaParaProposta(u, cfg, opts);
      if (planta.pendente) {
        if (H - y - 90 < 35) { doc.addPage(); drawBanda(doc, cfg, 'PROPOSTA SCP', doc.getNumberOfPages(), logos); y = 100; }
        doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(115, 115, 115);
        doc.text(planta.pendente, M, y + 14); y += 35;
      } else {
      const { foto, durl, dim } = planta;
      const maxW = W - 2 * M;
      if (H - y - 90 < 180) { doc.addPage(); drawBanda(doc, cfg, 'PROPOSTA SCP', doc.getNumberOfPages(), logos); y = 100; }
      const escala = Math.min(maxW / dim.w, (H - y - 90) / dim.h);
      const dw = dim.w * escala, dh = dim.h * escala;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(26, 26, 26);
      doc.text(tituloPlantaPDF(u, opts), M, y); y += 14;
      doc.addImage(durl, foto.mime.includes('png') ? 'PNG' : 'JPEG', M + (maxW - dw) / 2, y, dw, dh);
      y += dh;
      }
    }
    // (logo da imobiliária agora sai grande, centralizada abaixo da banda)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(174, 174, 178);
    doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')}${user && user.nome ? ' · ' + user.nome : ''} · Domo Construtora`, CX, H - 30, { align: 'center' });
    return { doc, nome: `SCP-Diamond-${u.unidade}-${(cliente || 'cliente').replace(/\s+/g, '_')}.pdf` };
  }

  // ---------- tabela em GRADE por andar (estilo espelho) — A4 inteiro, uma página ----------
  async function gerarTabelaPDF(cfg, unidades) {
    if (!window.jspdf) await window.DiamondAssets?.pdf();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = 595, H = 842, M = 22;
    const logos = await carregarLogos();
    drawBanda(doc, cfg, 'ESPELHO DE VENDAS', 1, logos);

    const disp = unidades.filter((u) => u.status === 'Disponível');
    const res = unidades.filter((u) => u.status === 'Reservado');
    const vend = unidades.filter((u) => u.status === 'Vendido');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(60, 60, 65);
    doc.text(`Total ${unidades.length}`, M, 92);
    const leg = [['Disponível', disp.length, [46, 125, 50]], ['Reservado', res.length, [94, 53, 177]], ['Vendido', vend.length, [198, 40, 40]]];
    let lx = M + 70;
    leg.forEach(([nome, n, c]) => {
      doc.setFillColor(c[0], c[1], c[2]); doc.circle(lx + 3, 89, 3.2, 'F');
      doc.setTextColor(60, 60, 65); doc.text(`${nome} ${n}`, lx + 10, 92);
      lx += doc.getTextWidth(`${nome} ${n}`) + 34;
    });

    // andares presentes (des.) + LOJA (térreo)
    const aptos = unidades.filter((u) => String(u.unidade).toUpperCase() !== 'LOJA');
    const loja = unidades.find((u) => String(u.unidade).toUpperCase() === 'LOJA');
    const andares = [...new Set(aptos.map((u) => u.andar))].sort((a, b) => b - a);
    const porAndar = {};
    aptos.forEach((u) => { const col = parseInt(String(u.unidade).slice(-2), 10) - 1; (porAndar[u.andar] = porAndar[u.andar] || {})[col] = u; });

    const top = 104, bottom = H - 22;
    const nRows = andares.length + (loja ? 1 : 0);
    const vistasH = andares.length ? 14 : 0;
    const rh = Math.min(64, (bottom - top - vistasH) / nRows);
    const labW = 34, gap = 3;
    const cellW = (W - 2 * M - labW - gap) / 8;
    const cor = {
      'Disponível': { bg: [233, 246, 234], bd: [165, 214, 167], tx: [46, 125, 50] },
      'Reservado': { bg: [237, 231, 246], bd: [179, 157, 219], tx: [94, 53, 177] },
      'Vendido': { bg: [255, 235, 238], bd: [239, 154, 154], tx: [198, 40, 40] },
    };
    const corDe = (s) => cor[s] || { bg: [245, 245, 245], bd: [220, 220, 220], tx: [110, 110, 110] };

    let y = top;
    andares.forEach((andar) => {
      // rótulo do andar (caixa preta)
      doc.setFillColor(17, 17, 17); doc.roundedRect(M, y, labW, rh - gap, 4, 4, 'F');
      doc.setTextColor(228, 247, 43); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
      doc.text(andar + 'º', M + labW / 2, y + (rh - gap) / 2 + 3, { align: 'center' });
      for (let c = 0; c < 8; c++) {
        const u = (porAndar[andar] || {})[c];
        const x = M + labW + gap + c * cellW;
        const cw = cellW - gap, ch = rh - gap;
        if (!u) { doc.setDrawColor(230, 230, 230); doc.setLineWidth(0.5); doc.roundedRect(x, y, cw, ch, 4, 4, 'S'); continue; }
        const k = corDe(u.status);
        doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]); doc.setDrawColor(k.bd[0], k.bd[1], k.bd[2]); doc.setLineWidth(0.7);
        doc.roundedRect(x, y, cw, ch, 4, 4, 'FD');
        doc.setTextColor(k.tx[0], k.tx[1], k.tx[2]); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
        doc.text(String(u.unidade), x + 6, y + 14);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.3); doc.setTextColor(90, 90, 95);
        doc.text(u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : '', x + 6, y + 24);
        if (u.status === 'Disponível' && u.precoBase) {
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(26, 26, 26);
          doc.text(fmt(valorNegociadoTabela(u, cfg)), x + 6, y + 36);
          if ((u.desconto || 0) > 0) { doc.setFont('helvetica', 'bold'); doc.setFontSize(5.6); doc.setTextColor(198, 40, 40); doc.text('−' + pct(u.desconto) + ' desc.', x + 6, y + 44); }
        }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(5.6); doc.setTextColor(k.tx[0], k.tx[1], k.tx[2]);
        doc.text(String(u.status).toUpperCase(), x + 6, y + ch - 5);
      }
      y += rh;
    });
    // Identificação por final, abaixo das colunas dos apartamentos.
    if (andares.length) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.3); doc.setTextColor(70, 70, 75);
      for (let c = 0; c < 8; c++) {
        const x = M + labW + gap + c * cellW;
        doc.text((c + 1) % 2 ? 'Vista Cidade' : 'Vista Parque', x + (cellW - gap) / 2, y + 8, { align: 'center' });
      }
      y += vistasH;
    }
    // Loja (linha inteira)
    if (loja) {
      doc.setFillColor(17, 17, 17); doc.roundedRect(M, y, labW, rh - gap, 4, 4, 'F');
      doc.setTextColor(228, 247, 43); doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
      doc.text('Loja', M + labW / 2, y + (rh - gap) / 2 + 3, { align: 'center' });
      const k = corDe(loja.status);
      const x = M + labW + gap, cw = W - M - x, ch = rh - gap;
      doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]); doc.setDrawColor(k.bd[0], k.bd[1], k.bd[2]); doc.setLineWidth(0.7);
      doc.roundedRect(x, y, cw, ch, 4, 4, 'FD');
      doc.setTextColor(26, 26, 26); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
      doc.text('Térreo · ' + (loja.area ? loja.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : ''), x + 8, y + ch / 2 + 3);
      if (loja.precoBase && loja.status === 'Disponível') doc.text(fmt(valorNegociadoTabela(loja, cfg)) + ((loja.desconto || 0) > 0 ? '  (−' + pct(loja.desconto) + ')' : ''), x + cw / 2, y + ch / 2 + 3, { align: 'center' });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(k.tx[0], k.tx[1], k.tx[2]);
      doc.text(String(loja.status).toUpperCase(), x + cw - 8, y + ch / 2 + 3, { align: 'right' });
    }

    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(174, 174, 178);
    doc.text(`Tabela ${cfg.dataTabela || ''} · ${cfg.versao || ''} · gerada em ${new Date().toLocaleDateString('pt-BR')} · preços sujeitos a alteração · Domo Construtora`, W / 2, H - 12, { align: 'center' });
    return { doc, nome: `Espelho-Diamond-${(cfg.dataTabela || '').replace(/\//g, '-')}.pdf` };
  }

  // ---------- lista de vendas em PDF (uso interno: quem vendeu cada unidade) ----------
  // É a MESMA lista da aba Vendas, em papel: mesmos dados, MESMAS cores da tela, e o
  // que estiver filtrado na tela sai filtrado aqui — com o filtro escrito no topo,
  // senão uma lista parcial passaria por espelho completo do prédio. Sai também a
  // fila de pedidos de reserva, que é o que a tela tem e o espelho do cliente não.
  async function gerarListaVendasPDF(cfg, unidades, pedidos, filtro) {
    if (!window.jspdf) await window.DiamondAssets?.pdf();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = 595, H = 842, M = 40;
    const logos = await carregarLogos();
    const COR = {
      'Disponível': { bg: [233, 246, 234], tx: [46, 125, 50] },
      'Reservado': { bg: [237, 231, 246], tx: [94, 53, 177] },
      'Vendido': { bg: [255, 235, 238], tx: [198, 40, 40] },
    };
    const corDe = (s) => COR[s] || { bg: [245, 245, 245], tx: [110, 110, 110] };
    const RODAPE = 36, RH = 15; // faixa do rodapé reservada em TODA página; altura da linha
    const X = { un: 50, andar: 96, area: 140, valorR: 284, status: 296, vend: 372 };
    const LARG = { un: 40, area: 56, vend: W - M - X.vend - 6 }; // -6: respiro até a borda da linha
    let pag = 0, y = 0;

    const corta = (txt, larg) => { // depende da fonte/tamanho ATUAIS: chamar sempre depois de setFont/setFontSize
      let s = String(txt ?? '');
      if (doc.getTextWidth(s) <= larg) return s;
      while (s.length > 1 && doc.getTextWidth(s + '…') > larg) s = s.slice(0, -1);
      return s + '…';
    };
    const rodape = () => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(198, 40, 40);
      doc.text('USO INTERNO — mostra quem vendeu cada unidade. Não enviar ao cliente.', W / 2, H - 22, { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(174, 174, 178);
      doc.text(`Tabela ${cfg.dataTabela || ''} · ${cfg.versao || ''} · gerada em ${new Date().toLocaleString('pt-BR')} · Domo Construtora`, W / 2, H - 12, { align: 'center' });
    };
    const novaPagina = () => {
      if (pag > 0) { rodape(); doc.addPage(); }
      pag += 1;
      drawBanda(doc, cfg, 'LISTA DE VENDAS · USO INTERNO', pag, logos);
      y = 92;
      // o aviso de recorte vai em TODA folha: quem receber só a página 2 não pode
      // ler uma lista filtrada como se fosse o prédio inteiro
      if (filtro && filtro.texto) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(154, 100, 0);
        doc.text(corta(`Lista filtrada por ${filtro.texto} — ${unidades.length} de ${filtro.total} unidades do prédio.`, W - 2 * M), M, y);
        y += 15;
      }
    };
    // garante espaço para `h` pontos antes de desenhar; se não couber, vira a página
    // e redesenha o cabeçalho da tabela — senão a página 2 sairia sem dizer o que é cada coluna.
    const espaco = (h, repetirCab) => {
      if (y + h <= H - RODAPE) return;
      novaPagina();
      if (repetirCab) repetirCab();
    };

    novaPagina();

    // resumo DESTA lista (não do prédio: se veio filtrada, os números são os da folha)
    const cont = (s) => unidades.filter((u) => (u.status || 'Disponível') === s).length;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(60, 60, 65);
    doc.text(`Total ${unidades.length}`, M, y);
    let lx = M + 66;
    ['Disponível', 'Reservado', 'Vendido'].forEach((nome) => {
      const c = corDe(nome).tx; const txt = `${nome} ${cont(nome)}`;
      doc.setFillColor(c[0], c[1], c[2]); doc.circle(lx + 3, y - 3, 3.2, 'F');
      doc.setTextColor(60, 60, 65); doc.text(txt, lx + 10, y);
      lx += doc.getTextWidth(txt) + 34;
    });
    y += 15;

    // fila de pedidos de reserva (não sofre o filtro da lista: é uma fila, não um recorte).
    // `pedidos` chega pronto para impressão — {unidade, cliente, corretor, em} já em texto.
    if (pedidos && pedidos.length) {
      const P = { un: 46, cli: 150, cor: 170 };
      const cabPed = () => {
        doc.setFillColor(154, 100, 0); doc.rect(M, y, W - 2 * M, 16, 'F');
        doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7);
        doc.text('UNID.', M + 6, y + 11); doc.text('CLIENTE', M + 6 + P.un, y + 11);
        doc.text('CORRETOR', M + 6 + P.un + P.cli, y + 11); doc.text('PEDIDO EM', M + 6 + P.un + P.cli + P.cor, y + 11);
        y += 18;
      };
      espaco(52);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(154, 100, 0);
      doc.text(`Pedidos de reserva aguardando resposta (${pedidos.length})`, M, y + 9);
      y += 18;
      cabPed();
      pedidos.forEach((r, i) => {
        espaco(RH, cabPed);
        if (i % 2) { doc.setFillColor(250, 246, 238); doc.rect(M, y, W - 2 * M, RH - 1, 'F'); }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(26, 26, 26);
        doc.text(corta(r.unidade, P.un - 8), M + 6, y + 10);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(70, 70, 75);
        doc.text(corta(r.cliente || '—', P.cli - 8), M + 6 + P.un, y + 10);
        doc.text(corta(r.corretor || '—', P.cor - 8), M + 6 + P.un + P.cli, y + 10);
        doc.text(corta(r.em || '—', W - M - (M + 6 + P.un + P.cli + P.cor)), M + 6 + P.un + P.cli + P.cor, y + 10);
        y += RH;
      });
      y += 12;
    }

    // a lista em si
    const cabTab = () => {
      doc.setFillColor(17, 17, 17); doc.rect(M, y, W - 2 * M, 16, 'F');
      doc.setTextColor(228, 247, 43); doc.setFont('helvetica', 'bold'); doc.setFontSize(7);
      doc.text('UNID.', X.un, y + 11); doc.text('ANDAR', X.andar, y + 11); doc.text('ÁREA', X.area, y + 11);
      doc.text('VALOR TABELA', X.valorR, y + 11, { align: 'right' }); // é o preço de tabela de hoje, NÃO o valor pelo qual a unidade foi vendida
      doc.text('STATUS', X.status, y + 11); doc.text('VENDEDOR', X.vend, y + 11);
      y += 18;
    };
    espaco(34); cabTab();
    unidades.forEach((u) => {
      espaco(RH, cabTab);
      const st = u.status || 'Disponível';
      const k = corDe(st);
      doc.setFillColor(k.bg[0], k.bg[1], k.bg[2]); doc.rect(M, y, W - 2 * M, RH - 1, 'F');
      doc.setFillColor(k.tx[0], k.tx[1], k.tx[2]); doc.rect(M, y, 4, RH - 1, 'F'); // a mesma barra colorida da tela
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(26, 26, 26);
      doc.text(corta(u.unidade, LARG.un), X.un, y + 10);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(70, 70, 75);
      doc.text(u.andar === 0 ? 'Térreo' : (u.andar == null ? '—' : u.andar + 'º'), X.andar, y + 10);
      doc.text(u.area ? corta(u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²', LARG.area) : '—', X.area, y + 10);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(26, 26, 26);
      doc.text(u.precoBase ? fmt(valorNegociadoTabela(u, cfg)) : '—', X.valorR, y + 10, { align: 'right' });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(k.tx[0], k.tx[1], k.tx[2]);
      doc.text(st.toUpperCase(), X.status, y + 10);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(70, 70, 75);
      // sem vendedor marcado é informação, não vazio: é o que falta alguém preencher
      const vend = st === 'Disponível' ? '—'
        : ((u.vendedorNome || '').trim() ? u.vendedorNome + ' · ' + ((u.vendedorEmpresa || '').trim() || 'Domo') : 'sem vendedor marcado');
      doc.text(corta(vend, LARG.vend), X.vend, y + 10);
      y += RH;
    });

    rodape();
    return { doc, nome: `Lista-Vendas-INTERNO-Diamond-${(cfg.dataTabela || '').replace(/\//g, '-')}.pdf` };
  }

  function resumoTexto(plano, p) {
    const perso = plano.forma === 'perso';
    const li = itensQuartos(p).map(i=>'• '+i.rotulo+': '+i.valor);
    if(p.vaga)li.push('• Vaga: '+vagaTexto(p.vaga));
    li.push(`• Valor: ${fmt(plano.neg,2)}`);
    li.push(`• Entrada${perso ? ' (' + pctStr(p.inp.entradaPct) + ')' : ''}: ${fmt(plano.ent,2)} (${fmtData(plano.cronograma[0] && plano.cronograma[0].data)})`);
    if (plano.nParc) li.push(`• ${PLANO.resumoMensais(plano,fmt)} (todo dia ${p.inp.diaVenc})`);
    if (plano.balQtde) li.push(`• ${plano.balQtde} balões de ${fmt(plano.balValor,2)} a cada ${plano.balIntervalo} meses`);
    if (plano.fin) li.push(`• Parcela final${perso ? ' (' + pctStr(p.inp.finalPct) + ')' : ''}: ${fmt(plano.fin,2)} no mês ${plano.chavesMes}`);
    const prop = plano.cronograma[0] && plano.cronograma[0].data ? new Date(plano.cronograma[0].data) : new Date();
    const val = new Date(prop.getTime()); val.setDate(val.getDate() + 7);
    li.push(`\n_Proposta válida por 7 dias — até ${fmtData(val)}._`);
    return li.join('\n');
  }
  // ---------- O PRÉDIO (empreendimento) ----------
  function vPredio() {
    document.body.classList.add('tema-predio');
    const cfg = STORE.getCfg() || {};
    const fotos = cfg.empFotos || [];
    const paras = esc(cfg.empTexto || 'Texto do empreendimento — edite no ADM › Prédio.')
      .split('\n').map((p) => p.trim()).filter(Boolean);
    // APARTAMENTOS (tipos + planta humanizada): lista própria, cada foto navegável entre as do grupo
    const aparts = cfg.apartamentos || [];
    const apartFotos = aparts.filter((a) => a.fotoId).map((a) => a.fotoId);
    const apartLabels = aparts.filter((a) => a.fotoId).map((a) => a.nome);
    let _ka = -1;
    const apartChips = aparts.map((a) => a.fotoId
      ? `<button class="amen amen-link-chip" data-set="apart" data-idx="${++_ka}">${esc(a.nome || '')} <span class="amen-ico">◉</span></button>`
      : `<span class="amen">${esc(a.nome || '')}</span>`).join('');
    // AMENIDADES: navegação limitada às fotos das próprias amenidades (não a galeria inteira)
    const amenList = cfg.empAmenidades || [];
    const amenComFoto = amenList.filter((a) => (cfg.amenFotos || {})[a]); // rótulos, na ordem
    const amenFotosArr = amenComFoto.map((a) => (cfg.amenFotos || {})[a]);
    let _km = -1;
    const amenChips = amenList.map((a) => (cfg.amenFotos || {})[a]
      ? `<button class="amen amen-link-chip" data-set="amen" data-idx="${++_km}">${esc(a)} <span class="amen-ico">◉</span></button>`
      : `<span class="amen">${esc(a)}</span>`).join('');
    app().innerHTML = `
      <div class="predio-dark">
        <a class="volta volta-dark" href="#/home">← voltar ao espelho</a>
        ${fotos.length ? `<div class="carrossel">
          <div class="car-viewport" id="car-vp">
            <div class="car-track" id="car-track">
              ${fotos.map((f, i) => `<div class="car-slide" data-fotoid="${f}" data-idx="${i}"></div>`).join('')}
            </div>
          </div>
          ${fotos.length > 1 ? `<button class="car-nav car-prev" id="car-prev" aria-label="anterior">‹</button>
          <button class="car-nav car-next" id="car-next" aria-label="próxima">›</button>
          <div class="car-cont" id="car-cont">1 / ${fotos.length}</div>
          <div class="car-dots" id="car-dots">${fotos.map((_, i) => `<span class="car-dot ${i === 0 ? 'on' : ''}" data-idx="${i}"></span>`).join('')}</div>` : ''}
        </div>` : ''}
        <div class="emp-content">
          <h1 class="emp-titulo">${esc(cfg.empTitulo || 'Edifício Diamond')}</h1>
          <div class="emp-texto">${paras.map((p, i) => `<p class="${i === 0 ? 'emp-lead' : ''}">${p}</p>`).join('')}</div>
          ${aparts.length ? `<h3 class="emp-h3">Apartamentos</h3>
          <div class="amenidades apartamentos-chips">${apartChips}</div>` : ''}
          ${amenList.length ? `<h3 class="emp-h3">Amenidades</h3>
          <div class="amenidades">${amenChips}</div>` : ''}
        </div>
      </div>`;
    ativarFotos();
    const n = fotos.length;
    if (n) {
      let idx = 0;
      const track = $('#car-track');
      const dots = $$('.car-dot');
      const cont = $('#car-cont');
      const go = (i) => {
        idx = (i + n) % n;
        if (track) track.style.transform = `translateX(-${idx * 100}%)`;
        dots.forEach((d, k) => d.classList.toggle('on', k === idx));
        if (cont) cont.textContent = (idx + 1) + ' / ' + n;
      };
      const prev = $('#car-prev'); if (prev) prev.onclick = () => go(idx - 1);
      const next = $('#car-next'); if (next) next.onclick = () => go(idx + 1);
      dots.forEach((d) => { d.onclick = () => go(+d.dataset.idx); });
      const vp = $('#car-vp');
      let x0 = null;
      vp.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
      vp.addEventListener('touchend', (e) => {
        if (x0 == null) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 40) go(idx + (dx < 0 ? 1 : -1));
        x0 = null;
      });
      $$('.car-slide').forEach((s) => { s.onclick = () => abrirVisor(fotos, +s.dataset.idx); });
      if (window._predioKey) document.removeEventListener('keydown', window._predioKey); // não acumular
      const onKey = (e) => {
        if (location.hash !== '#/predio') { document.removeEventListener('keydown', onKey); window._predioKey = null; return; }
        if (e.key === 'ArrowLeft') go(idx - 1);
        if (e.key === 'ArrowRight') go(idx + 1);
      };
      window._predioKey = onKey;
      document.addEventListener('keydown', onKey);
    }
    // chips de apartamento / amenidade → abrem a foto e navegam DENTRO do próprio grupo
    $$('.amen-link-chip').forEach((c) => {
      c.onclick = () => c.dataset.set === 'apart'
        ? abrirVisor(apartFotos, +c.dataset.idx, apartLabels)
        : abrirVisor(amenFotosArr, +c.dataset.idx, amenComFoto);
    });
  }

  function abrirVisor(fotos, start, labels) {
    const n = fotos.length;
    let i = start;
    const ov = document.createElement('div');
    ov.className = 'visor';
    ov.innerHTML = `
      <button class="visor-x">✕</button>
      ${n > 1 ? '<button class="visor-nav vn-prev">‹</button><button class="visor-nav vn-next">›</button>' : ''}
      <div class="visor-img"></div>
      <div class="visor-cont"></div>`;
    document.body.appendChild(ov);
    const img = ov.querySelector('.visor-img');
    const cont = ov.querySelector('.visor-cont');
    const mostra = async () => {
      const f = await STORE.obterFoto(fotos[i]);
      if (f) img.style.backgroundImage = `url(data:${f.mime};base64,${f.base64})`;
      const lab = labels && labels[i] ? labels[i] + '  ·  ' : '';
      cont.textContent = lab + (i + 1) + ' / ' + n;
    };
    const move = (d) => { i = (i + d + n) % n; mostra(); };
    const key = (e) => { if (e.key === 'Escape') fechar(); if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); };
    const onHash = () => fechar(); // fecha o visor se o usuário navegar
    const fechar = () => { ov.remove(); document.removeEventListener('keydown', key); window.removeEventListener('hashchange', onHash); };
    window.addEventListener('hashchange', onHash);
    ov.querySelector('.visor-x').onclick = fechar;
    ov.onclick = (e) => { if (e.target === ov) fechar(); };
    const p = ov.querySelector('.vn-prev'); if (p) p.onclick = (e) => { e.stopPropagation(); move(-1); };
    const nx = ov.querySelector('.vn-next'); if (nx) nx.onclick = (e) => { e.stopPropagation(); move(1); };
    let x0 = null;
    ov.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    ov.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1); x0 = null; });
    document.addEventListener('keydown', key);
    mostra();
  }

  // ================= CRM / CLIENTES =================
  const CRM_TEMPS = [['quente', '🔥', 'Quente'], ['morno', '🌤', 'Morno'], ['frio', '❄️', 'Frio']];
  const CRM_ESTAGIOS = [['novo', 'Novo'], ['contato', 'Contato'], ['proposta', 'Proposta'], ['negociando', 'Negociando'], ['fechado', 'Fechado'], ['perdido', 'Perdido']];
  const tempIc = (t) => (CRM_TEMPS.find((x) => x[0] === t) || CRM_TEMPS[1])[1];
  const estLab = (e) => (CRM_ESTAGIOS.find((x) => x[0] === e) || ['', '—'])[1];
  const leadAtivo = (l) => l.estagio !== 'fechado' && l.estagio !== 'perdido';
  const leadVenc = (l) => leadAtivo(l) && l.proximoContato && l.proximoContato < hoje();
  const desdeTxt = (iso) => {
    if (!iso) return '';
    const d = Math.round((Date.parse(hoje()) - Date.parse(iso)) / 86400000);
    if (isNaN(d)) return '';
    if (d <= 0) return 'hoje'; if (d === 1) return 'ontem'; if (d < 30) return 'há ' + d + ' dias';
    return fmtData(iso);
  };
  const leadInteresse = (l) => !!(_sinais[l.id] && _sinais[l.id].interesse) && leadAtivo(l); // cliente levantou a mão
  function ordenaLeads(leads) {
    return leads.slice().sort((a, b) => {
      if (leadAtivo(a) !== leadAtivo(b)) return leadAtivo(a) ? -1 : 1; // fechados/perdidos ao fim
      const ia = leadInteresse(a), ib = leadInteresse(b);
      if (ia !== ib) return ia ? -1 : 1; // quem demonstrou interesse vem PRIMEIRO (sinal mais quente que existe)
      const va = leadVenc(a), vb = leadVenc(b);
      if (va !== vb) return va ? -1 : 1; // retornos vencidos primeiro
      const pa = a.proximoContato || '9999-99-99', pb = b.proximoContato || '9999-99-99';
      if (pa !== pb) return pa < pb ? -1 : 1; // follow-up mais próximo primeiro
      return (b.atualizadoEm || '').localeCompare(a.atualizadoEm || '');
    });
  }
  function leadCard(l, admin) {
    const venc = leadVenc(l), fim = !leadAtivo(l);
    const sg = _sinais[l.id] || null;
    const temInteresse = leadInteresse(l);
    // faixa com o que o CLIENTE fez (o corretor precisa ver isso — antes só o admin via)
    const faixa = sg && (sg.aberturas || sg.interesse || sg.duvida) ? `
      <div class="lead-sinal${sg.interesse ? ' sinal-quente' : ''}">
        ${sg.interesse ? `<b>🙋 O cliente disse que TEM INTERESSE</b> <span>${desdeTxt(STORE.diaLocalISO(sg.interesse))}</span>` : ''}
        ${!sg.interesse && sg.duvida ? `<b>💬 O cliente pediu para tirar uma dúvida</b> <span>${desdeTxt(STORE.diaLocalISO(sg.duvida))}</span>` : ''}
        ${sg.aberturas ? `<span class="sinal-abre">👀 abriu a proposta ${sg.aberturas}×</span>` : ''}
      </div>` : '';
    const quando = l.proximoContato
      ? `<span class="lead-quando ${venc ? 'venc' : ''}">${venc ? '⚠ ' : '↻ '}${fmtData(l.proximoContato)}</span>`
      : (l.primeiroContato ? `<span class="lead-quando suave">${desdeTxt(l.primeiroContato)}</span>` : '');
    return `
      <div class="lead-card temp-${l.temp || 'morno'} ${fim ? 'lead-fim' : ''} ${venc ? 'lead-venc' : ''} ${temInteresse ? 'lead-interesse' : ''} recolhido" data-id="${esc(l.id)}" data-temp="${esc(l.temp || 'morno')}" data-est="${esc(l.estagio || 'novo')}">
        <button type="button" class="lead-cab" aria-expanded="false">
          <span class="lead-temp">${tempIc(l.temp)}</span>
          <span class="lead-nome">${esc(l.cliente || '(sem nome)')}</span>
          ${temInteresse ? '<span class="selo-interesse" title="o cliente clicou em “Tenho interesse”">🙋 interesse</span>' : ''}
          ${(() => { // mostra TODOS os aptos do cliente (não só o 1º) — 1 cliente pode ter levado vários
            const aps = _aptosPorCliente.get(l.id) || [];
            if (aps.length > 1) return `<span class="lead-un" title="${aps.length} apartamentos">Aptos ${esc(aps.join(' · '))}</span>`;
            return l.unidade ? `<span class="lead-un">Apto ${esc(l.unidade)}</span>` : '';
          })()}
          <span class="lead-badge est-${esc(l.estagio || 'novo')}">${estLab(l.estagio)}</span>
          ${isScpLead(l) ? '<span class="selo-scp" title="Proposta de SCP — Sociedade em Conta de Participação">💠 SCP</span>' : ''}
          ${admin && l.corretorNome ? `<span class="lead-cor">${esc(l.corretorNome)}${l.empresaNome ? ' · ' + esc(l.empresaNome) : ''}</span>` : ''}
          ${quando}
          <span class="lead-chevron">▾</span>
        </button>
        <div class="lead-corpo">
          ${faixa}
          <div class="lead-form">
            <label>Cliente<input class="l-cliente" value="${esc(l.cliente || '')}" placeholder="nome do cliente"></label>
            <label>Telefone<input class="l-tel" type="tel" inputmode="tel" value="${esc(l.clienteTel || '')}" placeholder="(34) 9 9999-9999"></label>
            <label>Apto de interesse<input class="l-un" value="${esc(l.unidade || '')}" placeholder="ex.: 404"></label>
          </div>
          <div class="lead-campo"><span class="lead-lbl">Temperatura</span><div class="seg-btns l-temp">${CRM_TEMPS.map(([k, ic, lab]) => `<button type="button" class="segb ${(l.temp || 'morno') === k ? 'on' : ''}" data-temp="${k}">${ic} ${lab}</button>`).join('')}</div></div>
          <div class="lead-campo"><span class="lead-lbl">Estágio</span><div class="seg-btns l-estagio">${CRM_ESTAGIOS.map(([k, lab]) => `<button type="button" class="segb ${(l.estagio || 'novo') === k ? 'on' : ''}" data-est="${k}">${lab}</button>`).join('')}</div></div>
          ${admin && l.corretorNome && _roster.length ? (() => {
            const cur = (l.empresaUsuario || '') + '|' + (l.corretorNome || '');
            const conhecido = _roster.some((r) => (r.usuario + '|' + r.nome) === cur);
            const opts = (conhecido ? '' : `<option value="${esc(cur)}" selected>${esc(l.corretorNome)}${l.empresaNome ? ' · ' + esc(l.empresaNome) : ''} (atual)</option>`)
              + _roster.map((r) => { const k = r.usuario + '|' + r.nome; return `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(r.nome)}${r.empresa ? ' · ' + esc(r.empresa) : ' · Domo'}</option>`; }).join('');
            return `<div class="lead-campo"><span class="lead-lbl">Corretor responsável <small class="lead-lbl-sub">reatribui o cliente e as propostas dele</small></span><select class="l-corretor" data-atual="${esc(cur)}">${opts}</select></div>`;
          })() : ''}
          <div class="lead-form">
            <label>Origem do cliente<select class="l-origem">${['','Instagram','Google','Site','Indicação','Evento','Imobiliária','Outro'].map(o=>`<option value="${o}" ${l.origemComercial===o?'selected':''}>${o||'Não informada'}</option>`).join('')}</select></label>
            <label>1º contato<input type="date" class="l-prim" value="${esc(l.primeiroContato || '')}"></label>
            <label>Próximo contato (follow-up)<input type="date" class="l-prox" value="${esc(l.proximoContato || '')}"></label>
          </div>
          <label class="lead-obs">Observações / o que o cliente perguntou<textarea class="l-obs" rows="3" placeholder="dúvidas, preferências, o que falta para fechar…">${esc(l.obs || '')}</textarea></label>
          <div class="lead-acoes">
            ${l.id && !l.novoCadastro ? `<a class="btn-mini" href="${esc(rotaRegistro('cliente', l.id))}">👤 Histórico do cliente</a>` : ''}
            ${l.clienteTel ? `<a class="btn-mini lead-wa" href="https://wa.me/${telWa(l.clienteTel)}" target="_blank" rel="noopener">📱 WhatsApp</a>` : ''}
            <button type="button" class="btn-lime lead-salvar">salvar</button>
            <button type="button" class="btn-mini lead-del">${l.novoCadastro?'Cancelar cadastro':'excluir'}</button>
          </div>
        </div>
      </div>`;
  }
  function lerLeadCard(card) {
    return {
      id: card.dataset.id,
      cliente: ($('.l-cliente', card).value || '').trim(),
      clienteTel: ($('.l-tel', card).value || '').trim(),
      unidade: ($('.l-un', card).value || '').trim(),
      temp: card.dataset.temp || 'morno',
      estagio: card.dataset.est || 'novo',
      origemComercial: $('.l-origem', card)?.value || '',
      primeiroContato: $('.l-prim', card).value || '',
      proximoContato: $('.l-prox', card).value || '',
      obs: $('.l-obs', card).value || '',
    };
  }
  function wireLeadCard(card) {
    $('.lead-cab', card).onclick = () => { card.classList.toggle('recolhido'); $('.lead-cab', card).setAttribute('aria-expanded', String(!card.classList.contains('recolhido'))); }; // recolher/expandir
    $$('.l-temp .segb', card).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); _sujo = true; card.dataset.temp = b.dataset.temp; $$('.l-temp .segb', card).forEach((x) => x.classList.toggle('on', x === b)); $('.lead-temp', card).textContent = tempIc(b.dataset.temp); card.className = card.className.replace(/temp-\w+/, 'temp-' + b.dataset.temp); }; });
    $$('.l-estagio .segb', card).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); _sujo = true; card.dataset.est = b.dataset.est; $$('.l-estagio .segb', card).forEach((x) => x.classList.toggle('on', x === b)); const bd = $('.lead-badge', card); if (bd) { bd.textContent = estLab(b.dataset.est); bd.className = 'lead-badge est-' + b.dataset.est; } }; });
    const selCor = $('.l-corretor', card);
    if (selCor) selCor.onchange = async (e) => {
      e.stopPropagation();
      const atual = selCor.dataset.atual; const val = selCor.value;
      if (val === atual) return;
      const alvo = _roster.find((r) => (r.usuario + '|' + r.nome) === val);
      if (!alvo) { selCor.value = atual; return; }
      const lead = STORE.getLeads().find((x) => x.id === card.dataset.id);
      const nome = (lead && lead.cliente) || 'este cliente';
      if (!confirm('Reatribuir "' + nome + '" (e as propostas dele) para ' + alvo.nome + (alvo.empresa ? ' · ' + alvo.empresa : '') + '?\n\nO cliente sai da carteira do corretor atual.')) { selCor.value = atual; return; }
      selCor.disabled = true;
      try { const campos = lerLeadCard(card); if (campos.cliente) STORE.salvarLead(campos); } catch (_) { /* preserva edições de campo em andamento */ }
      try {
        const r = await STORE.reatribuirCorretor(card.dataset.id, alvo);
        const nP = (r && r.propostas && r.propostas.length) || 0;
        _sujo = false;
        toast('Reatribuído para ' + alvo.nome + (nP ? ' · ' + nP + ' proposta(s)' : '') + ' ✓');
        crmPinta();
      } catch (err) { toast(err.message || 'Erro ao reatribuir', true); selCor.value = atual; selCor.disabled = false; }
    };
    const salvar = $('.lead-salvar', card);
    salvar.onclick = (e) => {
      e.stopPropagation();
      const lead = lerLeadCard(card);
      if (!lead.cliente) { toast('Informe o nome do cliente.', true); return; }
      try {
        STORE.salvarLead(lead); // grava local + enfileira (funciona offline; sincroniza sozinho depois)
        if (card.dataset.novo === '1') card.remove(); // já está no espelho → tira o card "novo" p/ o crmPinta não duplicar
        _sujo = false;
        toast('Cliente salvo ✓'); crmPinta();
      } catch (err) { toast(err.message, true); }
    };
    const del = $('.lead-del', card);
    if (del) del.onclick = (e) => {
      e.stopPropagation();
      if(card.dataset.novo==='1'){card.remove();_sujo=false;crmPinta();return;}
      if (!confirm('Excluir este cliente do CRM?')) return;
      const id = card.dataset.id;
      try {
        if (card.dataset.novo === '1') card.remove(); else STORE.excluirLead(id);
        _sujo = false;
        toast('Cliente excluído ✓'); crmPinta();
      } catch (err) { toast(err.message, true); }
    };
  }
  // KPIs CLICÁVEIS: cada um filtra a lista (clica de novo p/ desligar) — mesmo comportamento dos chips do espelho
  const CRM_FOCOS = {
    interesse: { lab: '🙋 Interessados', fn: (l) => leadInteresse(l), cls: 'kpi-interesse' },
    aberto: { lab: 'Em aberto', fn: (l) => leadAtivo(l), cls: '' },
    vencido: { lab: 'Retornos vencidos', fn: (l) => leadVenc(l), cls: 'kpi-venc' },
    fechado: { lab: 'Clientes fechados', fn: (l) => l.estagio === 'fechado', cls: 'kpi-venda' },
  };
  function crmResumo(leads) {
    const foco = (_crm.filtro || {}).foco || '';
    const kpi = (k) => {
      const d = CRM_FOCOS[k]; const arr = leads.filter(d.fn); const n = arr.length;
      const sub = d.sub ? d.sub(arr) : '';
      return `<button type="button" class="kpi kpi-btn ${n && d.cls ? d.cls : ''} ${foco === k ? 'kpi-on' : ''}" data-foco="${k}" title="clique para filtrar">
        ${uiIcon('chart')}<div class="kpi-v">${n}</div><div class="kpi-l">${d.lab}</div>${sub ? '<div class="kpi-sub">' + sub + '</div>' : ''}</button>`;
    };
    return `<div class="dash-kpis crm-kpis">${Object.keys(CRM_FOCOS).map(kpi).join('')}</div>`;
  }
  let _crm = { resumo: '', lista: '', admin: false, filtro: null };
  const _crmFiltros = { pessoal: {}, geral: {} };
  const clienteFiltroAtual = () => new URLSearchParams(location.hash.split('?')[1] || '').get('cliente') || '';
  const crmContextoHTML = () => clienteFiltroAtual() ? '<div class="registro-contexto">Cliente selecionado <a href="' + location.hash.split('?')[0] + '">Ver todos os clientes</a></div>' : '';
  // sinais do cliente (abriu o PDF / tenho interesse / dúvida) por leadId — vêm dos envios
  let _sinais = {};
  // clientes que têm proposta de SCP (forma:'scp') → o card do CRM e a régua marcam "💠 SCP"
  let _scpClientes = new Set();
  let _aptosPorCliente = new Map(); // leadId → unidades de propostas vinculadas
  let _enviosCrm = [];
  function crmScpKeys() {
    const set = new Set(); const mapa = new Map();
    const propostas = STORE.getPropostas() || [];
    (STORE.getLeads() || []).forEach((l) => {
      const refs = clienteReferencias(l, propostas, _enviosCrm).propostas;
      if (refs.some((p) => p.forma === 'scp')) set.add(l.id);
      const aptos = [...new Set(refs.map((p) => String(p.unidade || '')).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt-BR', {numeric:true}));
      mapa.set(l.id, aptos);
    });
    _scpClientes = set; _aptosPorCliente = mapa;
  }
  const isScpLead = (l) => !!(l && _scpClientes.has(l.id));
  async function crmSinais() {
    try {
      const envios = await STORE.listEnvios();
      _enviosCrm = envios;
      const m = {};
      for (const e of envios) {
        if (!e.leadId) continue;
        const s = m[e.leadId] = m[e.leadId] || { aberturas: 0, interesse: null, duvida: null };
        s.aberturas += (e.views || 0);
        for (const ev of (e.eventos || [])) {
          if (ev.tipo === 'interesse' && (!s.interesse || ev.em > s.interesse)) s.interesse = ev.em;
          if (ev.tipo === 'duvida' && (!s.duvida || ev.em > s.duvida)) s.duvida = ev.em;
        }
      }
      _sinais = m;
    } catch (e) { /* sem sinais é melhor que quebrar o CRM */ }
  }
  // o espelho local (STORE.getLeads) é a fonte da verdade: instantâneo, sem lag do Blobs e funciona offline.
  async function crmCarrega() {
    crmPinta();               // pinta já com o que tem local (offline inclusive)
    await STORE.pullLeads();  // e atualiza do servidor em seguida (silencioso se offline)
    crmPinta();
    try { await STORE.pull(); } catch (e) { /* offline */ } // refresca as propostas p/ o selo SCP (sem re-render da rota — só emite 'dados')
    crmPinta();
    await crmSinais();        // aberturas/interesse do cliente
    crmPinta();
  }
  // quem vê a carteira de MAIS DE UMA pessoa precisa saber de quem é cada card e poder filtrar por corretor
  const crmVeVariosCorretores = () => _crm.admin || !!(STORE.getUser() || {}).ehMaster;
  // corretores p/ quem dá p/ REATRIBUIR um lead. Admin recebe o cadastro (getUsuarios); o master só a própria
  // equipe; o domo (super sem cadastro) deriva do que já vê (propostas + leads). Cacheado por crmPinta.
  let _roster = [];
  function rosterReatribuir() {
    const u = STORE.getUser() || {};
    const seen = new Set(); const out = [];
    const add = (usuario, nome, empresa, tel) => {
      usuario = (usuario || '').trim(); nome = (nome || '').trim();
      if (!usuario || !nome) return;
      const k = usuario + '|' + nome; if (seen.has(k)) return; seen.add(k);
      out.push({ usuario, nome, empresa: (empresa || '').trim(), tel: tel || '' });
    };
    if (podeSimularCompleto()) {
      (STORE.getUsuarios() || []).forEach((e) => { if (e.papel === 'admin') return; (e.corretores || []).forEach((c) => add(e.usuario, c.nome, e.nome, c.telefone)); });
    } else if (u.ehMaster) {
      (u.corretores || []).forEach((c) => add(u.usuario, c.nome, u.nome, c.telefone));
    }
    if (ehLoginDomo()) { // super sem cadastro: usa o que já enxerga
      STORE.getPropostas().forEach((p) => add(p.corretorUsuario, p.corretor, p.corretorEmpresa, p.corretorTel));
      STORE.getLeads().forEach((l) => add(l.empresaUsuario, l.corretorNome, l.empresaNome, l.corretorTel));
    }
    out.sort((a, b) => (a.empresa || '').localeCompare(b.empresa || '') || a.nome.localeCompare(b.nome));
    return out;
  }
  function crmPinta() {
    if (_crm.rota && location.hash !== _crm.rota) return;
    crmScpKeys(); // recomputa quais clientes têm proposta SCP (p/ o selo no card e na régua)
    _roster = crmVeVariosCorretores() ? rosterReatribuir() : []; // quem pode receber um lead reatribuído
    const todos = STORE.getLeads().slice();
    let leads = todos;
    const f = _crm.filtro || {};
    if (!f.clienteId) _crmFiltros[_crm.admin ? 'geral' : 'pessoal'] = { ...f };
    if (f.clienteId) leads = leads.filter((l) => l.id === f.clienteId);
    if (f.empresa) leads = leads.filter((l) => (l.empresaNome || '') === f.empresa);
    if (f.estagio) leads = leads.filter((l) => l.estagio === f.estagio);
    if (f.corretor) leads = leads.filter((l) => (l.corretorNome || '') === f.corretor);
    if (f.foco && CRM_FOCOS[f.foco]) leads = leads.filter(CRM_FOCOS[f.foco].fn);
    if (f.busca) { const b = f.busca.trim().toLowerCase(); leads = leads.filter((l) => ((l.cliente || '') + ' ' + (l.clienteTel || '') + ' ' + (l.unidade || '')).toLowerCase().includes(b)); }
    const rs = $(_crm.resumo); if (rs && !_crm.admin) rs.innerHTML = crmResumo(todos); // contagens sempre do total (senão o KPI zera ao filtrar)
    // seletor de corretor (master/admin) — sem ele, ver a carteira da equipe sem saber de quem é não serve
    const sel = _crm.selCorretor ? $(_crm.selCorretor) : null; // seletor '' quebraria o querySelector e mataria a lista
    if (sel) {
      const base = f.empresa ? todos.filter((l) => (l.empresaNome || '') === f.empresa) : todos; // só os corretores da empresa filtrada
      const cont = {}; base.forEach((l) => { cont[l.corretorNome] = (cont[l.corretorNome] || 0) + 1; });
      const nomes = Object.keys(cont).filter(Boolean).sort((a, b) => a.localeCompare(b));
      sel.innerHTML = `<option value="">Todos os corretores (${base.length})</option>` +
        nomes.map((n) => `<option value="${esc(n)}" ${f.corretor === n ? 'selected' : ''}>${esc(n)} (${cont[n]})</option>`).join('');
    }
    const box = $(_crm.lista); if (!box) return;
    const novo = box.querySelector('.novo-lead'); if (novo) novo.remove(); // preserva o card "novo cliente" em digitação (re-render de outro save não pode apagá-lo)
    const ord = ordenaLeads(leads);
    const temFiltro = !!(f.empresa || f.estagio || f.corretor || f.foco);
    box.innerHTML = ord.length ? ord.map((l) => leadCard(l, crmVeVariosCorretores())).join('')
      : (novo ? '' : '<div class="vazio">nenhum cliente ' + (temFiltro ? 'com esse filtro' : (_crm.admin ? 'cadastrado ainda' : 'ainda — toque em ＋ novo cliente')) + '.</div>');
    $$('.lead-card', box).forEach((c) => { wireLeadCard(c); if (f.clienteId === c.dataset.id) { c.classList.remove('recolhido'); $('.lead-cab', c).setAttribute('aria-expanded', 'true'); } });
    $$('.kpi-btn', $(_crm.resumo) || document).forEach((b) => { b.onclick = () => { _crm.filtro = { ...(_crm.filtro || {}), foco: (_crm.filtro || {}).foco === b.dataset.foco ? '' : b.dataset.foco }; crmPinta(); }; });
    if (novo) box.insertBefore(novo, box.firstChild); // recoloca o card novo (já vinculado) no topo
    marcarSujo(_crm.lista); // digitar num card sem salvar bloqueia o re-render do pull
  }
  function crmNovo() {
    const box = $(_crm.lista); if (!box) return;
    let card = box.querySelector('.novo-lead');
    if (card) { $('.l-cliente', card).focus(); return; }
    const id = 'lead-' + Date.now() + '-' + Math.random().toString(16).slice(2, 8);
    const wrap = document.createElement('div'); wrap.innerHTML = leadCard({ id, novoCadastro:true, temp: 'morno', estagio: 'novo', primeiroContato: hoje() }, _crm.admin);
    card = wrap.firstElementChild; card.classList.remove('recolhido'); card.classList.add('novo-lead'); card.dataset.novo = '1';
    const vaz = box.querySelector('.vazio'); if (vaz) vaz.remove();
    box.insertBefore(card, box.firstChild);
    wireLeadCard(card);
    $('.lead-cab',card).setAttribute('aria-expanded','true');
    $('.l-cliente', card).focus();
  }
  // integra ações do corretor ao CRM: cria/atualiza o cliente automaticamente (sem digitar de novo).
  // dedupe por nome (+ telefone quando houver); só AVANÇA o estágio (nunca rebaixa fechado/perdido).
  async function crmRegistrar({ cliente, clienteTel, unidade, estagio, temp, forceTemp, autor }) {
    const responsavel = window.ComercialStore?.podeAcessar() && autor;
    if (STORE.isAdmin() && !responsavel) return null;
    const nome = (cliente || '').trim(); if (!nome) return null;
    const ordem = ['novo', 'contato', 'proposta', 'negociando', 'fechado', 'perdido'];
    const nrm = (s) => (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '); // ignora acento/espaço
    const dig = (s) => (s || '').replace(/\D/g, '');
    const tel = dig(clienteTel);
    try {
      // espelho LOCAL: instantâneo, sem lag do Blobs, já escopado no corretor ativo e funciona offline
      const dono=responsavel||ator();
      const leads = STORE.getLeads().filter(l => !window.ComercialStore?.podeAcessar() || (l.empresaUsuario===dono.usuario && nrm(l.corretorNome)===nrm(dono.nome)));
      // candidatos = mesmo nome e ATIVOS; fechado/perdido nunca são mexidos (cliente que volta vira lead NOVO)
      const cand = leads.filter((l) => nrm(l.cliente) === nrm(nome) && !['fechado', 'perdido'].includes(l.estagio));
      // com telefone: só casa MESMO telefone (não colapsa homônimos distintos); sem telefone: casa por nome
      const m = tel ? cand.find((l) => dig(l.clienteTel) === tel) : cand[0];
      if (m) {
        const est = ordem.indexOf(estagio) > ordem.indexOf(m.estagio || 'novo') ? estagio : (m.estagio || 'novo'); // só avança
        STORE.salvarLead({ ...m, unidade: unidade || m.unidade || '', estagio: est, temp: forceTemp ? temp : (m.temp || 'morno'), clienteTel: dig(m.clienteTel) ? m.clienteTel : (clienteTel || m.clienteTel || '') });
        return { acao: 'atualizado', id: m.id };
      }
      const id = 'lead-' + Date.now() + '-' + Math.random().toString(16).slice(2, 8);
      STORE.salvarLead({ id, ...(responsavel?{empresaUsuario:dono.usuario,empresaNome:dono.empresa||'',corretorNome:dono.nome,corretorTel:dono.telefone||'',...(dono.corretorId?{corretorId:dono.corretorId}:{})}:{}), cliente: nome, clienteTel: clienteTel || '', unidade: unidade || '', estagio, temp: temp || 'morno', primeiroContato: hoje() });
      return { acao: 'novo', id };
    } catch (e) { return null; }
  }
  function crmDashAdmin(leads) {
    crmScpKeys(); // garante o mapa cliente → aptos (o dash é montado antes do 1º crmPinta)
    const total = leads.length;
    const ativos = leads.filter(leadAtivo).length;
    const fechados = leads.filter((l) => l.estagio === 'fechado').length;
    const taxa = total ? Math.round(fechados / total * 100) : 0;
    const porCor = {};
    leads.forEach((l) => { const k = (l.empresaNome || '') + '|' + (l.corretorNome || '—'); const o = porCor[k] = porCor[k] || { corretor: l.corretorNome || '—', empresa: l.empresaNome || '', total: 0, fechados: 0 }; o.total++; if (l.estagio === 'fechado') o.fechados++; });
    const rank = Object.values(porCor).sort((a, b) => b.fechados - a.fechados || (b.fechados / b.total) - (a.fechados / a.total)).slice(0, 8);
    const kpi = (v, l, cls, sub) => `<div class="kpi ${cls || ''}">${uiIcon('chart')}<div class="kpi-v">${v}</div><div class="kpi-l">${l}</div>${sub ? '<div class="kpi-sub">' + sub + '</div>' : ''}</div>`;
    // UNIDADES vendidas por corretor — vem do "quem vendeu" da unidade (1 cliente pode levar vários aptos)
    const cfgU = STORE.getCfg() || {};
    const vmap = {};
    STORE.getUnidades().filter((u) => u.status === 'Vendido').forEach((u) => {
      const nome = (u.vendedorNome || '').trim() || 'Corretor não informado';
      const emp = (u.vendedorEmpresa || '').trim();
      const o = vmap[emp + '|' + nome] = vmap[emp + '|' + nome] || { nome, empresa: emp, n: 0, valor: 0, uns: [] };
      const vu = valorNegociadoTabela(u, cfgU);
      o.n++; o.valor += vu; o.uns.push({ id:u.id, unidade: u.unidade, valor: vu });
    });
    const rankUn = Object.values(vmap).sort((a, b) => b.n - a.n || b.valor - a.valor);
    const maxUn = Math.max(1, ...rankUn.map((v) => v.n));
    const totUn = rankUn.reduce((s, v) => s + v.n, 0);
    const totValorUn = rankUn.reduce((s, v) => s + v.valor, 0);
    return `<div class="dash">
      <div class="dash-kpis">
        ${kpi(total, 'Leads totais')}
        ${kpi(ativos, 'Em aberto')}
        ${kpi(fechados, 'Clientes fechados', 'kpi-venda')}
        ${kpi(taxa + '%', 'Taxa de conversão', taxa ? 'kpi-lime' : '')}
      </div>
      <div class="dash-grid">
        <div class="dash-card">
          <div class="dash-tit">Conversão por corretor <span class="dash-sub">clientes fechados ÷ clientes cadastrados</span></div>
          <div class="bars">${rank.length ? rank.map((r) => { const tx = r.total ? Math.round(r.fechados / r.total * 100) : 0; return `<div class="bar-row"><div class="bar-lbl" title="${esc(r.corretor + (r.empresa ? ' · ' + r.empresa : ''))}">${esc(r.corretor)}<span class="bar-emp">${r.empresa ? esc(r.empresa) : 'Domo'}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, tx)}%"></div></div><div class="bar-val">${r.fechados}/${r.total} <span class="bar-sub">${tx}%</span></div></div>`; }).join('') : '<div class="nota">sem dados ainda</div>'}</div>
        </div>
        <div class="dash-card">
          <div class="dash-tit">Unidades vendidas por corretor <span class="dash-sub">${totUn === 1 ? '1 unidade' : totUn + ' unidades'}${totValorUn ? ' · tabela atual: ' + fmt(totValorUn) : ''}</span></div>
          <div class="bars">${rankUn.length ? rankUn.slice(0, 8).map((v, i) => `
            <div class="bar-row bar-clic" role="button" tabindex="0" aria-expanded="false" data-cvi="${i}" title="clique para ver os apartamentos de ${esc(v.nome)}">
              <div class="bar-lbl">${esc(v.nome)}<span class="bar-emp">${v.empresa ? esc(v.empresa) : 'Domo'}</span></div>
              <div class="bar-track bar-track-v"><div class="bar-fill bar-fill-v" style="width:${Math.max(4, Math.round(v.n / maxUn * 100))}%"></div></div>
              <div class="bar-val">${v.n}<span class="bar-chev">▾</span></div></div>
            <div class="vend-det oculto" data-cvi="${i}">
              <div class="vend-det-cab">${v.n === 1 ? '1 unidade' : v.n + ' unidades'} · ${fmt(v.valor)}</div>
              ${v.uns.slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1)
                .map((x) => `<a class="vend-un" href="${esc(rotaRegistro('conexoes',x.id))}"><b>${esc(String(x.unidade))}</b><i>${fmt(x.valor)}</i></a>`).join('')}
            </div>`).join('')
            : '<div class="nota">Nenhuma unidade com <b>quem vendeu</b> marcado ainda.</div>'}</div>
        </div>
      </div></div>`;
  }
  // HISTÓRICO DA EQUIPE (master da empresa): as propostas dos corretores dele. O servidor já escopa por empresa+master.
  const histEq = { corretor: '' };
  async function vHistoricoEquipe() {
    if (podeSimularCompleto()) { location.hash = '#/admin/historico'; render(); return; }
    if (!(STORE.getUser() || {}).ehMaster) { toast('Só o master vê o histórico da equipe.', true); location.hash = '#/home'; return; }
    const pintar = () => {
      const todas = STORE.getPropostas().slice();
      const cont = {}; todas.forEach((p) => { cont[p.corretor || '—'] = (cont[p.corretor || '—'] || 0) + 1; });
      const nomes = Object.keys(cont).sort((a, b) => a.localeCompare(b));
      if (histEq.corretor && !cont[histEq.corretor]) histEq.corretor = '';
      const lista = (histEq.corretor ? todas.filter((p) => (p.corretor || '—') === histEq.corretor) : todas)
        .sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || '')); // mais recentes primeiro
      const grupos = {}; lista.forEach((p) => { (grupos[String(p.unidade)] = grupos[String(p.unidade)] || []).push(p); });
      const chaves = Object.keys(grupos).sort((a, b) => String(a).padStart(5, '0') < String(b).padStart(5, '0') ? -1 : 1);
      $('#he-corpo').innerHTML = `
        <div class="dash-kpis crm-kpis">
          <div class="kpi">${uiIcon('chart')}<div class="kpi-v">${lista.length}</div><div class="kpi-l">Propostas</div></div>
          <div class="kpi">${uiIcon('chart')}<div class="kpi-v">${new Set(lista.map((p) => String(p.unidade))).size}</div><div class="kpi-l">Aptos</div></div>
          <div class="kpi">${uiIcon('chart')}<div class="kpi-v">${new Set(lista.map((p) => p.corretor)).size}</div><div class="kpi-l">Corretores</div></div>
        </div>
        ${chaves.length ? chaves.map((un) => `
          <div class="hist-grupo">
            <button type="button" class="hist-grupo-cab" aria-expanded="true">Apto ${esc(un)} <span class="hist-grupo-n">${grupos[un].length} proposta(s)</span><span class="grupo-chevron">▾</span></button>
            <div class="tabela-wrap"><table class="tabela">
              <thead><tr><th>Data</th><th>Cliente</th><th>Corretor</th><th>Valor</th><th>Forma</th></tr></thead>
              <tbody>${grupos[un].map((p) => `<tr>
                <td>${fmtData(p.criadoEm)}</td>
                <td><a href="${esc(rotaRegistro('proposta', p.id))}">${esc(p.cliente || 'Sem nome')}</a>${p.clienteTel ? '<br><span class="hist-tel">' + esc(p.clienteTel) + '</span>' : ''}</td>
                <td>${esc(p.corretor || '—')}</td>
                <td>${fmt(p.neg)}</td>
                <td><span class="hist-forma" data-forma="${esc(p.forma||'')}">${esc(p.formaLabel || p.forma)}</span></td>
              </tr>`).join('')}</tbody>
            </table></div>
          </div>`).join('') : '<div class="vazio">nenhuma proposta ' + (histEq.corretor ? 'desse corretor' : 'ainda') + '.</div>'}`;
      const sel = $('#he-cor');
      sel.innerHTML = `<option value="">Todos os corretores (${todas.length})</option>` +
        nomes.map((n) => `<option value="${esc(n)}" ${histEq.corretor === n ? 'selected' : ''}>${esc(n)} (${cont[n]})</option>`).join('');
      $$('.hist-grupo-cab').forEach((cab) => { cab.onclick = () => { const grupo = cab.closest('.hist-grupo'); grupo.classList.toggle('recolhido'); cab.setAttribute('aria-expanded', String(!grupo.classList.contains('recolhido'))); }; });
    };
    app().innerHTML = `
      <div class="crm">
        <a class="volta" href="#/clientes">← CRM</a>
        <div class="crm-top"><h2>Histórico da equipe</h2></div>
        <div class="crm-filtros"><select id="he-cor"></select></div>
        <div id="he-corpo"><div class="nota">carregando…</div></div>
      </div>`;
    pintar();
    $('#he-cor').onchange = (e) => { histEq.corretor = e.target.value; pintar(); };
    await STORE.pull(); // atualiza e repinta
    if (location.hash === '#/historico') pintar();
    montarFabDomo();
  }

  async function vClientes() {
    if (podeSimularCompleto()) { location.hash = '#/admin/clientes' + (clienteFiltroAtual() ? '?cliente=' + encodeURIComponent(clienteFiltroAtual()) : ''); render(); return; }
    const ehMaster = !!(STORE.getUser() || {}).ehMaster;
    app().innerHTML = `
      <div class="crm">
        <a class="volta" href="#/home">← espelho</a>
        <div class="crm-top"><h2>Clientes</h2><button class="btn-lime" id="crm-novo">＋ novo cliente</button></div>${crmContextoHTML()}
        <div class="crm-filtros">
          <input id="crm-busca" placeholder="buscar cliente, telefone ou apto…" autocomplete="off">
          ${ehMaster ? '<select id="crm-cor" title="ver a carteira de um corretor"></select><a class="btn-mini crm-hist" href="#/historico">📄 histórico da equipe</a>' : ''}
        </div>
        <div id="crm-resumo"></div>
        <div id="crm-lista"><div class="nota">carregando…</div></div>
      </div>`;
    _crm = { resumo: '#crm-resumo', lista: '#crm-lista', selCorretor: ehMaster ? '#crm-cor' : '', admin: false, rota: location.hash, filtro: clienteFiltroAtual() ? {clienteId: clienteFiltroAtual()} : {..._crmFiltros.pessoal} };
    $('#crm-busca').value = _crm.filtro.busca || '';
    $('#crm-novo').onclick = crmNovo;
    $('#crm-busca').oninput = (e) => { _crm.filtro.busca = e.target.value; crmPinta(); const b = $('#crm-busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); };
    if (ehMaster) $('#crm-cor').onchange = (e) => { _crm.filtro.corretor = e.target.value; crmPinta(); };
    await crmCarrega();
    montarFabDomo();
  }
  async function aClientes() {
    const clientQuery=new URLSearchParams(location.hash.split('?')[1]||'');
    if(!clientQuery.has('cliente') && clientQuery.get('visao')!=='atendimentos')return window.DiamondClientesPainel.render();
    $('#aba-corpo').innerHTML = `
      <div class="crm-topbar"><a class="btn-mini" href="#/admin/clientes">Cadastros de clientes</a><a class="btn-mini" href="#/admin/painel?visao=retornos">Ver retornos</a><button id="crm-novo" class="btn-lime">+ Cadastrar cliente</button></div><p class="nota">Carteira de todos os corretores. Contatos com retorno vencido aparecem primeiro.</p>
      ${crmContextoHTML()}<div class="filtros" id="crm-filtros"></div>
      <div id="crm-resumo"></div>
      <div id="crm-lista"><div class="nota">carregando…</div></div>`;
    _crm = { resumo: '#crm-resumo', lista: '#crm-lista', selCorretor: '#cf-cor', admin: true, rota: location.hash, filtro: clienteFiltroAtual() ? {clienteId: clienteFiltroAtual()} : {..._crmFiltros.geral} };
    await STORE.pullLeads();
    if (location.hash !== _crm.rota || !$('#crm-filtros')) return;
    $('#crm-novo').onclick=crmNovo;
    const todosLeads = STORE.getLeads();
    $('#crm-resumo').innerHTML = '<details class="historico-metricas"><summary>Indicadores da carteira e dos corretores</summary>'+crmDashAdmin(todosLeads)+'</details>'; // dashboard de conversão (global, não filtrado)
    // "unidades vendidas por corretor": clicar abre os apartamentos daquele vendedor
    $$('#crm-resumo .bar-clic').forEach((r) => {
      r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();r.click();}};
      r.onclick = () => {
        const d = $$('#crm-resumo .vend-det').find((x) => x.dataset.cvi === r.dataset.cvi);
        if (!d) return;
        const abrindo = d.classList.contains('oculto');
        $$('#crm-resumo .vend-det').forEach((x) => x.classList.add('oculto'));
        $$('#crm-resumo .bar-clic').forEach((x) => x.classList.remove('aberto'));
        r.parentElement.querySelectorAll('.bar-clic').forEach(x=>x.setAttribute('aria-expanded','false'));
        if (abrindo) { d.classList.remove('oculto'); r.classList.add('aberto');r.setAttribute('aria-expanded','true'); }
      };
    });
    const empresas = [...new Set(todosLeads.map((l) => l.empresaNome).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    $('#crm-filtros').innerHTML = `
      <input id="cf-busca" aria-label="Buscar clientes" class="cf-busca" placeholder="🔎 buscar cliente, telefone ou apto…" autocomplete="off">
      <select id="cf-emp" aria-label="Empresa dos clientes"><option value="">Todas as empresas</option>${empresas.map((e) => `<option>${esc(e)}</option>`).join('')}</select>
      <select id="cf-cor" aria-label="Corretor dos clientes"></select>
      <select id="cf-est" aria-label="Etapa do atendimento"><option value="">Todos os estágios</option>${CRM_ESTAGIOS.map(([k, lab]) => `<option value="${k}">${lab}</option>`).join('')}</select>`;
    $('#cf-busca').value = _crm.filtro.busca || '';
    $('#cf-emp').value = _crm.filtro.empresa || '';
    $('#cf-est').value = _crm.filtro.estagio || '';
    $('#cf-busca').oninput = (e) => { _crm.filtro.busca = e.target.value; crmPinta(); const b = $('#cf-busca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); };
    $('#cf-emp').onchange = (e) => { _crm.filtro.empresa = e.target.value; _crm.filtro.corretor = ''; crmPinta(); }; // trocar empresa zera o corretor (era de outra)
    $('#cf-cor').onchange = (e) => { _crm.filtro.corretor = e.target.value; crmPinta(); };
    $('#cf-est').onchange = (e) => { _crm.filtro.estagio = e.target.value; crmPinta(); };
    crmPinta();
    if(clientQuery.get('novo')==='1'){history.replaceState(null,'','#/admin/clientes?visao=atendimentos');_crm.rota=location.hash;crmNovo();_sujo=true;}
  }

  // ---------- ADMIN ----------
  const podeSimularCompleto = () => STORE.isAdmin() || !!STORE.ehCoordenador?.();

  function vAdmin(tab) {
    if (!STORE.podeVerPainel()) { location.hash = '#/home'; return; }
    const soDomo = !STORE.isAdmin(); // domo: painel restrito (vê tudo + muda vendedor; SEM config/preços/imobiliárias)
    const tabs = soDomo
      ? [['painel', 'Painel de gestão'], ['vendas', 'Unidades e vendas'], ['reservas', 'Reservas'], ['vagas', 'Vagas de garagem'], ['corretores', 'Corretores'], ['clientes', 'Cadastro de clientes'], ['historico', 'Propostas'], ['envios', 'CRM'], ['negociacoes', 'Negociações']]
      : [['painel', 'Painel de gestão'], ['unidades', 'Preços e unidades'], ['vendas', 'Unidades e vendas'], ['reservas', 'Reservas'], ['vagas', 'Vagas de garagem'], ['predio', 'Prédio'], ['config', 'Configurações'], ['corretores', 'Corretores'], ['clientes', 'Cadastro de clientes'], ['historico', 'Propostas'], ['envios', 'CRM'], ['negociacoes', 'Negociações'], ['saude', 'Saúde']];
    tab = tab && tabs.some(([id]) => id === tab) ? tab : tabs[0][0]; // aba não permitida p/ o papel → 1ª disponível
    app().innerHTML = `
      <div class="admin dv-workspace" data-area="${tab}">
        ${tab==='painel'?'':(window.DiamondVisual?.heading(tab,tabs.find(([id])=>id===tab)[1],({vendas:'Consulte compradores e a situação de cada unidade.',historico:'Condições originais, documentos e histórico de propostas.',clientes:'Cadastros, atendimento e próximos contatos.',negociacoes:'Decisões e próximos passos da equipe Domo.',envios:'Documentos compartilhados e acompanhamento dos retornos.',reservas:'Pedidos, prazos e decisões de reserva.',vagas:'Disponibilidade e vínculos das vagas de garagem.',corretores:'Imobiliárias, responsáveis e acessos da equipe.',unidades:'Tabela comercial, disponibilidade e informações das unidades.',predio:'Fotos, plantas e apresentação do empreendimento.',config:'Condições comerciais e preferências do sistema.',saude:'Sincronização e disponibilidade dos serviços.'})[tab]||'Gestão Diamond','<a class="btn-mini" href="#/admin/painel">Voltar ao painel</a>')||'')}
        <div id="aba-corpo"></div>
      </div>`;
    ({ painel: () => abrirRecursos('painel', () => window.DiamondGestao.render({compradorVenda})), unidades: aUnidades, predio: aPredio, config: aConfig, corretores: aCorretores, clientes: aClientes, historico: aHistorico, envios: aEnvios, negociacoes: () => window.DiamondNegociacoes.render(), saude: aSaude, vendas: aVendas, reservas: () => window.DiamondReservas.render(), vagas: aVagas }[tab] || (soDomo ? aVendas : aUnidades))();
    // sair da aba (outra aba ou "← espelho") com edição pendente → confirma antes de perder
    $$('.admin .aba, .admin .volta').forEach((a) => a.addEventListener('click', (e) => {
      if (_sujo && !confirm('Você tem alterações não salvas nesta aba. Sair sem salvar?')) e.preventDefault();
    }));
  }

  function aUnidades() {
    const cfg = STORE.getCfg() || {};
    const uns = STORE.getUnidades().slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1);
    // lista de possíveis vendedores (para marcar quem vendeu cada unidade → alimenta o ranking de vendas)
    // só corretores de empresa (quem de fato vende); admins ficam de fora p/ não duplicar (o time Domo já está na empresa Domo)
    const catalogo=window.DiamondCorretores.catalogo({usuarios:STORE.getUsuarios(),unidades:uns,empresaPadrao:'Domo'});
    const vendSelect=u=>{const atual=catalogo.chave(u.vendedorNome,u.vendedorEmpresa,u.vendedorUsuario);return `<select class="e-vendedor"><option value="|">— quem vendeu?</option>${catalogo.lista.map(v=>`<option value="${esc(v.chave)}" ${atual===v.chave?'selected':''}>${esc(v.nome)} · ${esc(v.empresa||'Domo')}</option>`).join('')}</select>`;};
    $('#aba-corpo').innerHTML = `
      <section id="precos-tabela"></section>
      <details class="bloco-fotos"><summary>Fotos por tipo de planta <span class="nota" style="font-weight:400">— configura uma vez; valem para todas as unidades do final</span></summary>
      <div class="tipos-strip">${['01', '02', '03', '04', '05', '06', '07', '08', 'LOJA'].flatMap(t=>(t==='LOJA'?[1]:[1,2]).map(q=>({t,q}))).map(({t,q}) => `
        <div class="tipo-slot">
          <span class="mini-foto grande" data-fotoid="${esc(fotoDe({ unidade: t }, cfg, q))}"></span>
          <span class="tipo-lab">${t}${t==='LOJA'?'':' · '+quartosLabel(q)}</span>
          <span class="tipo-btns">
            <button class="btn-mini t-fotobtn" data-tipo="${t}" data-quartos-foto="${q}">📷</button>
            <button class="btn-mini t-girar" data-tipo="${t}" data-quartos-foto="${q}" title="girar 90°">↻</button>
          </span>
          <input type="file" accept="image/*" class="t-file" data-tipo="${t}" data-quartos-foto="${q}" style="display:none">
        </div>`).join('')}
      </div></details>
      <div class="un-busca"><input id="un-q" placeholder="🔎 buscar unidade (nº ou andar)" autocomplete="off"><select id="un-status"><option value="">Todos os status</option><option value="Disponível">Disponíveis</option><option value="Reservado">Reservadas</option><option value="Vendido">Vendidas</option></select><span id="un-cont" class="nota"></span></div>
      <div class="tabela-wrap"><table class="tabela adm-un">
        <thead><tr><th>Un.</th><th>Andar</th><th>Área</th><th>Preço base</th><th>Valor tabela</th><th>Desc. %</th><th>Status</th><th>Vendedor</th><th></th></tr></thead>
        <tbody>${uns.map((u) => `
          <tr data-id="${u.id}" data-status="${esc(u.status || 'Disponível')}">
            <td data-lab="Unidade"><b>${esc(u.unidade)}</b></td><td data-lab="Andar">${u.andar === 0 ? 'T' : u.andar}</td>
            <td data-lab="Área">${u.area ? u.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '—'}</td>
            <td data-lab="Preço base"><input class="e-preco" type="number" value="${u.precoBase || 0}"></td>
            <td data-lab="Valor tabela">${fmt(valorTabela(u, cfg))}</td>
            <td data-lab="Desc. %"><input class="e-desc" type="number" step="0.5" value="${((u.desconto || 0) * 100).toFixed(1)}"></td>
            <td data-lab="Status"><select class="e-status">${['Disponível', 'Reservado', 'Vendido'].map((s) => `<option ${u.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
            <td data-lab="Vendedor" class="td-vendedor">${vendSelect(u)}</td>
            <td class="td-salvar"><button class="btn-mini e-salvar">salvar</button></td>
          </tr>`).join('')}</tbody>
      </table></div>`;
    window.DiamondRede?.preencherVendas(catalogo,$$('.e-vendedor'),uns);
    window.DiamondPrecos.mount($('#precos-tabela'), {
      temEdicao: () => $$('.adm-un tbody tr').some(linhaDifere),
      marcarEdicao: () => { _sujo = true; },
      salvo: () => { _sujo = false; toast('Nova tabela salva na nuvem ✓'); render(); },
    });
    $$('.adm-un tbody tr').forEach((tr) => {
      const id = tr.dataset.id;
      const statusSel = $('.e-status', tr);
      const vendCell = $('.td-vendedor', tr);
      const toggleVend = () => { vendCell.style.visibility = statusSel.value === 'Disponível' ? 'hidden' : 'visible'; }; // vendedor só p/ Reservado/Vendido
      const corSel = () => { statusSel.dataset.sel = statusSel.value; }; // cor do seletor acompanha a escolha
      toggleVend(); corSel();
      statusSel.onchange = () => { _sujo = true; toggleVend(); corSel(); }; // escolher status/vendedor sem salvar = edição pendente
      $('.e-vendedor', tr).onchange = () => { _sujo = true; };
      $('.e-salvar', tr).onclick = () => {
        const status = statusSel.value;
        if(tr.dataset.status==='Vendido'&&status==='Disponível'){window.DiamondReservas.abrir(id,'reabrir');return;}
        const vendedor=catalogo.lista.find(v=>v.chave===$('.e-vendedor',tr).value);
        const vendedorEmpresa=status==='Disponível'?'':vendedor?.empresa||'';
        const vendedorNome=status==='Disponível'?'':vendedor?.nome||'';
        const vendedorUsuario=status==='Disponível'||!vendedor?'':vendedor.cadastrado?vendedor.empresaUsuario:undefined;
        STORE.salvarUnidade({
          id,
          precoBase: parseFloat($('.e-preco', tr).value) || 0,
          desconto: (parseFloat($('.e-desc', tr).value) || 0) / 100,
          status,
          vendedorNome,
          vendedorEmpresa,
          ...(vendedorUsuario!==undefined?{vendedorUsuario}:{}),
          vendedorId:status==='Disponível'?'':vendedor?.corretorId||'',
        });
        tr.dataset.status = status; // mantém o filtro de status coerente sem re-render
        recalcSujo(); // salvou esta linha; só libera o re-render se NENHUMA outra linha estiver com edição pendente
        toast('Unidade salva ✓');
      };
    });
    marcarSujo('.adm-un'); // digitar preço/desconto também marca edição pendente
    // busca client-side: filtra as linhas por nº da unidade ou andar (sem re-render → não perde edições)
    const linhas = $$('.adm-un tbody tr');
    // uma linha "difere" quando seus inputs não batem com o que está salvo → há edição pendente
    const linhaDifere = (tr) => {
      const u = STORE.unidadePorId(tr.dataset.id); if (!u) return false;
      const status = $('.e-status', tr).value;
      const vendedor=catalogo.lista.find(v=>v.chave===$('.e-vendedor',tr).value);
      const vEmp=status==='Disponível'?'':vendedor?.empresa||'';
      const vNome=status==='Disponível'?'':vendedor?.nome||'';
      const desc10 = (frac) => Math.round((frac || 0) * 1000); // desconto → décimos de %, a MESMA granularidade do input (toFixed(1))
      return (parseFloat($('.e-preco', tr).value) || 0) !== (u.precoBase || 0)
        || desc10((parseFloat($('.e-desc', tr).value) || 0) / 100) !== desc10(u.desconto || 0) // compara arredondado (senão dado antigo com mais casas trava _sujo p/ sempre)
        || status !== (u.status || 'Disponível')
        || (vendedor?.corretorId || u.vendedorId ? (vendedor?.corretorId || '') !== (u.vendedorId || '') : catalogo.chave(vNome,vEmp,vNome?vendedor?.empresaUsuario:'') !== catalogo.chave(u.vendedorNome,u.vendedorEmpresa,u.vendedorUsuario));
    };
    const recalcSujo = () => { _sujo = linhas.some(linhaDifere); }; // mantém _sujo=true se OUTRA linha ainda tem edição
    const contarUn = () => { const vis = linhas.filter((t) => t.style.display !== 'none').length; const c = $('#un-cont'); if (c) c.textContent = vis + ' de ' + linhas.length + ' unidades'; };
    const filtrarUn = () => {
      const q = ($('#un-q').value || '').trim().toLowerCase();
      const st = ($('#un-status') || {}).value || '';
      linhas.forEach((tr) => {
        const un = (tr.children[0].textContent || '').toLowerCase();
        const andar = (tr.children[1].textContent || '').toLowerCase();
        const okBusca = (!q || un.includes(q) || andar === q || ('andar ' + andar).includes(q));
        const okStatus = (!st || (tr.dataset.status || '') === st);
        tr.style.display = (okBusca && okStatus) ? '' : 'none';
      });
      contarUn();
    };
    $('#un-q').oninput = filtrarUn;
    { const s = $('#un-status'); if (s) s.onchange = filtrarUn; }
    contarUn();
    $$('.t-fotobtn').forEach((b) => {
      b.onclick = () => $('.t-file[data-tipo="' + b.dataset.tipo + '"][data-quartos-foto="'+b.dataset.quartosFoto+'"]').click();
    });
    $$('.t-file').forEach((inp) => {
      inp.onchange = async (e) => {
        const tipo = inp.dataset.tipo; // revalida contexto pós-await (blueprint)
        const file = e.target.files[0]; if (!file) return;
        toast('Enviando foto do tipo ' + tipo + '…');
        await STORE.anexarFotoTipo(tipo, file,Number(inp.dataset.quartosFoto));
        toast('Foto do tipo ' + tipo + ' salva ✓');
        vAdmin('unidades');
      };
    });
    $$('.t-girar').forEach((b) => {
      b.onclick = async () => {
        const tipo = b.dataset.tipo;
        toast('Girando…');
        const ok = await STORE.girarFotoTipo(tipo,Number(b.dataset.quartosFoto));
        toast(ok ? 'Imagem do tipo ' + tipo + ' girada ✓' : 'Tipo ' + tipo + ' ainda sem imagem', !ok);
        vAdmin('unidades');
      };
    });
    ativarFotos();
  }

  // Apenas vínculo explícito ou um único cliente fechado: proposta não comprova compra.
  function aVagas(){
    $('#aba-corpo').innerHTML='<section class="diamond-vagas"><div id="vgHeader"></div><div id="vgPagina"></div></section>';
    window.DiamondVagas(document.getElementById('vgPagina'));
  }

  function compradorVenda(u, leads) {
    const vinculado=u.clienteId&&(leads||[]).find(l=>l.id===u.clienteId);
    if(vinculado?.cliente)return vinculado.cliente;
    if(u.clienteId&&u.clienteVinculadoNome)return u.clienteVinculadoNome;
    if(u.status==='Reservado'&&u.reserva?.cliente)return u.reserva.cliente;
    if (u.status === 'Disponível') return '—';
    const direto = String(u.compradorNome || u.comprador || u.clienteNome || u.cliente || '').trim();
    if (direto) return direto;
    if (u.status !== 'Vendido') return 'Não informado';
    const nomes = new Map();
    (leads || []).filter(l => l.estagio === 'fechado' &&
      (l.unidadeId ? String(l.unidadeId) === String(u.id) : String(l.unidade || '').trim() === String(u.unidade).trim()))
      .forEach(l => { const nome = String(l.cliente || '').trim(); if (nome) nomes.set(nome.toLocaleLowerCase('pt-BR'), nome); });
    return nomes.size === 1 ? [...nomes.values()][0] : nomes.size > 1 ? 'Conferir compradores no CRM' : 'Não informado';
  }

  function vagasDaUnidade(u,vagas) {
    const key=v=>{const s=String(v||'').trim().replace(/^(?:apto\.?|apartamento)\s*/i,'').trim().toUpperCase();return /^\d+$/.test(s)?String(Number(s)):s;};
    const unidade=key(u.unidade);return !unidade?[]:vagas.filter(v=>key(v.apartamento)===unidade||(v.alertas?.length&&(v.origem?.vinculos||[]).some(x=>key(x.apartamento)===unidade)));
  }
  let vagasVendasPromise=null;
  async function consultarVagasVendas(linhas) {
    try{
      const promise=vagasVendasPromise||(vagasVendasPromise=STORE.api('vagas',{operacao:'carregar'}).finally(()=>{vagasVendasPromise=null;}));
      const r=await promise;if(!r.ok||!r.estado)throw Error('Consulta indisponível');
      const vagas=globalThis.DomoVagas.efetivas(r.estado);
      for(const tr of linhas){if(!tr.isConnected)continue;const vs=vagasDaUnidade({unidade:tr.dataset.un},vagas),cell=$('.td-vaga',tr);if(!cell)continue;
        const apartamento=r.estado.unidades?.some(u=>String(u.apartamento).replace(/^(?:apto\.?|apartamento)\s*/i,'').trim()===tr.dataset.un);
        cell.innerHTML=vs.length?vs.map(v=>`<a class="v-vaga vg-${esc(v.situacao)}" href="#/admin/vagas?vaga=${encodeURIComponent(v.codigo)}" aria-label="Abrir vaga ${esc(v.codigo)} da unidade ${esc(tr.dataset.un)}"><b>${esc(v.codigo)}</b><small>${esc(globalThis.DomoVagas.PISOS[v.piso]?.nome||'Piso não informado')}</small>${v.alertas?.length||v.avisos?.length?'<small>Conferir vínculo</small>':''}</a>`).join(''):`<span class="nota">Sem vínculo</span>${apartamento?`<button type="button" class="btn-mini v-vaga-vincular" aria-label="Vincular vaga à unidade ${esc(tr.dataset.un)}">+ Vincular vaga</button>`:''}`;
        const btn=cell.querySelector('.v-vaga-vincular');
        if(btn)btn.onclick=()=>{
          if(_sujo){toast('Salve as alterações de status e vendedor antes de vincular a vaga.',true);return;}
          window.DiamondVagaVinculo.abrir({unidadeId:tr.dataset.id,onSaved:async()=>{
            toast('Vaga vinculada. A planilha será atualizada pela sincronização.');
            await STORE.pull();
            const atuais=$$('.adm-un tbody tr');if(atuais.length)consultarVagasVendas(atuais);
          }});
        };
      }
    }catch(e){for(const tr of linhas){const cell=$('.td-vaga',tr);if(tr.isConnected&&cell)cell.innerHTML='<span class="nota">Consulta indisponível</span><a class="btn-mini" href="#/admin/vagas">Conferir garagem</a>';}}
  }

  function clienteVendaHTML(u) {
    const nome=compradorVenda(u,STORE.getLeads()),temNome=!['—','Não informado','Conferir compradores no CRM'].includes(nome);
    return `<div class="v-cliente"><strong>${esc(nome)}</strong>${u.clienteId?`<small>${u.status==='Vendido'?'Comprador vinculado':'Cliente vinculado'}</small>`:''}<div class="v-cliente-actions"><button type="button" class="btn-mini v-cliente-editar" aria-label="${temNome?'Editar':'Incluir'} cliente da unidade ${esc(u.unidade)}">${temNome?'Editar dados':'+ Incluir cliente'}</button>${u.clienteId?`<a class="btn-mini" href="${esc(rotaRegistro('cliente',u.clienteId))}">Ver ficha</a>`:''}</div></div>`;
  }

  // Vendas: situação/vendedor preservam seus fluxos; valor e tabela usam o contrato separado da unidade.
  function aVendas() {
    // Puxa os pedidos de reserva ao abrir (uma vez), senão a fila mostrada seria a
    // do último carregamento e um pedido recém-feito não apareceria.
    if (Date.now() - (aVendas._lastPull || 0) > 8000 && !_sujo) {
      aVendas._lastPull = Date.now();
      STORE.pullReservas().finally(() => { if (location.hash.split('?')[0] === '#/admin/vendas' && !_sujo) aVendas(); });
    }
    const cfg = STORE.getCfg() || {};
    const uns = STORE.getUnidades().slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1);
    const catalogo=window.DiamondCorretores.catalogo({usuarios:STORE.getUsuarios(),propostas:STORE.getPropostas(),leads:STORE.getLeads(),unidades:uns,empresaPadrao:'Domo'});
    const vendedores=catalogo.lista;
    const vendSel=u=>{const atual=catalogo.chave(u.vendedorNome,u.vendedorEmpresa,u.vendedorUsuario);return `<select class="v-vend" aria-label="Vendedor da unidade ${esc(u.unidade)}"><option value="|">— quem vendeu?</option>${vendedores.map(v=>`<option value="${esc(v.chave)}" ${atual===v.chave?'selected':''}>${esc(v.nome)} · ${esc(v.empresa||'Domo')}</option>`).join('')}</select>`;};
    const nDisp = uns.filter((u) => u.status === 'Disponível').length;
    const nRes = uns.filter((u) => u.status === 'Reservado').length;
    const nVend = uns.filter((u) => u.status === 'Vendido').length;
    // PEDIDOS DE RESERVA pendentes — é a construtora que confirma ou recusa, e
    // até aqui eles só apareciam como um aviso dentro da unidade: quem estava no
    // painel não via que havia corretor esperando resposta.
    const pedidos = STORE.getReservas().slice().sort((a, b) => String(b.em || '').localeCompare(String(a.em || '')));
    const nomeUn = (r) => r.unidade || (STORE.getUnidades().find((u) => u.id === r.unidadeId) || {}).unidade || r.unidadeId;

    $('#aba-corpo').innerHTML = `
      <div class="hist-resumo">
        <button type="button" class="chip chip-f" data-st="Disponível">${uiIcon('key')}Disponíveis: <b>${nDisp}</b></button>
        <button type="button" class="chip chip-f" data-st="Reservado">${uiIcon('calendar')}Reservadas: <b>${nRes}</b></button>
        <button type="button" class="chip chip-f" data-st="Vendido">${uiIcon('building')}Vendidas: <b>${nVend}</b></button>
        <button type="button" class="chip chip-f" data-st="">${uiIcon('chart')}Total: <b>${uns.length}</b></button>
        <a class="btn-lista-pdf" href="#/admin/reservas">🔖 Reservas</a><button type="button" class="btn-lista-pdf" id="v-baixar">⬇ Baixar esta lista (PDF)</button>
      </div>
      ${pedidos.length ? `
      <div class="pedidos-box">
        <div class="pedidos-tit">⏳ Pedidos de reserva aguardando você <span class="pedidos-n">${pedidos.length}</span></div>
        <div class="tabela-wrap"><table class="tabela pedidos-tab">
          <thead><tr><th>Unid.</th><th>Cliente</th><th>Corretor</th><th>Pedido em</th><th></th></tr></thead>
          <tbody>${pedidos.map((r) => `<tr data-pedido="${esc(r.unidadeId)}">
            <td data-lab="Unidade"><b>${esc(nomeUn(r))}</b></td>
            <td data-lab="Cliente">${esc(r.cliente || '—')}</td>
            <td data-lab="Corretor">${esc(r.corretor || '—')}${r.empresa ? ' · ' + esc(r.empresa) : ''}</td>
            <td data-lab="Pedido em">${esc(fmtData(r.em))}</td>
            <td class="td-salvar">
              <button class="btn-mini ped-ok" data-un="${esc(nomeUn(r))}">✓ reservar</button>
              <button class="btn-mini btn-danger ped-no" data-un="${esc(nomeUn(r))}">recusar</button>
            </td>
          </tr>`).join('')}</tbody></table></div>
        <div class="nota">“Reservar” marca a unidade como <b>Reservada</b> e tira o pedido da fila. “Recusar” só tira o pedido — a unidade continua disponível.</div>
      </div>` : ''}
      <div class="nota">Edite o <b>valor vendido e a tabela</b>, acesse o <b>cliente</b> e acompanhe a situação de cada apartamento. O valor vendido é independente do preço de tabela.</div>
      <div class="filtros"><input id="v-busca" aria-label="Buscar unidade ou comprador" placeholder="🔎 buscar unidade ou comprador…" autocomplete="off"><select id="v-status" aria-label="Situação da unidade"><option value="">Todos os status</option><option value="Disponível">Disponíveis</option><option value="Reservado">Reservadas</option><option value="Vendido">Vendidas</option></select></div>
      <div class="tabela-wrap dv-sales-wrap"><table class="tabela adm-un dv-sales-table" aria-label="Unidades e vendas">
        <thead><tr><th>Unid.</th><th>Andar</th><th>Venda / tabela</th><th>Status</th><th>Cliente / comprador</th><th>Vaga vinculada</th><th>Vendedor</th><th>Ações</th></tr></thead>
        <tbody>${uns.map((u) => `<tr data-id="${esc(u.id)}" data-un="${esc(String(u.unidade))}" data-status="${esc(u.status || 'Disponível')}">
          <td data-lab="Unidade" class="dv-sale-unit"><a class="unidade-link" href="${esc(rotaRegistro('conexoes',u.id))}" aria-label="Abrir unidade ${esc(u.unidade)} e suas propostas">${uiIcon('building')}<span>${esc(u.unidade)}</span></a></td>
          <td data-lab="Andar" class="dv-sale-floor">${u.andar === 0 ? 'Térreo' : u.andar + 'º'}</td>
          <td data-lab="Venda / tabela" class="dv-sale-price"><div class="v-valor-venda">${u.status==='Vendido'?'Consultando venda…':'<small>'+(u.status==='Reservado'?'Preço da reserva':'Tabela atual')+'</small><strong>'+ (u.precoBase?fmt(valorNegociadoTabela(u,cfg)):'—')+'</strong>'}</div>${u.status==='Vendido'?'<button type="button" class="btn-mini v-editar-valor" aria-label="Editar valor e tabela da unidade '+esc(u.unidade)+'">Editar venda</button>':''}</td>
          <td data-lab="Status" class="dv-sale-status"><select class="v-status" aria-label="Status da unidade ${esc(u.unidade)}">${['Disponível', 'Reservado', 'Vendido'].map((s) => `<option ${u.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
          <td data-lab="Cliente / comprador" class="td-comprador">${clienteVendaHTML(u)}</td>
          <td data-lab="Vaga vinculada" class="td-vaga"><span class="nota">Consultando…</span></td>
          <td data-lab="Vendedor" class="td-vendedor">${vendSel(u)}</td>
          <td class="td-salvar"><button class="btn-mini v-salvar" aria-label="Salvar unidade ${esc(u.unidade)}">salvar</button></td>
        </tr>`).join('')}</tbody></table></div>`;
    const wireCliente=tr=>{const btn=$('.v-cliente-editar',tr);if(btn)btn.onclick=()=>{if(_sujo){toast('Salve as alterações de status e vendedor antes de editar o cliente.',true);return;}const retorno=new URLSearchParams();if($('#v-busca').value)retorno.set('busca',$('#v-busca').value);if($('#v-status').value)retorno.set('status',$('#v-status').value);const voltar='#/admin/vendas'+(retorno.size?'?'+retorno:'');window.DiamondClienteEditor.abrir({unidadeId:tr.dataset.id,abrirFicha:true,onSaved:saved=>{toast('Cliente salvo e vinculado ✓');location.hash='#/cliente/'+encodeURIComponent(saved.lead.id)+'?voltar='+encodeURIComponent(voltar);}});};};
    const linhas = $$('.adm-un tbody tr');
    linhas.forEach(wireCliente);
    const carregarValores=async()=>{
      try{const r=await STORE.api('vendasCondicoes',{operacao:'listar'});if(!r.ok)throw Error(r.erro||'Consulta indisponível');
        linhas.forEach(tr=>{if(!tr.isConnected)return;const u=STORE.getUnidades().find(u=>String(u.id)===tr.dataset.id);if(!u||u.status!=='Vendido')return;const c=(r.condicoes||[]).find(c=>c.unidadeId===u.id),res=window.DiamondVendaEditor.resumo(u,c),el=$('.v-valor-venda',tr);if(!el)return;
          el.innerHTML='<small>Valor vendido'+(c&&!res.validada?' · revisar':'')+'</small><strong>'+(res.valor==null?'Não informado':fmt(res.valor/100,2))+'</strong><small>'+esc(window.DiamondVendaEditor.tabelaNome(res.tabela))+'</small>'+(res.composicaoPendente?'<small class="v-pagamento-pendente">Pagamento a completar</small>':'')+'<small class="v-tabela-atual">Base cadastrada: '+(u.precoBase?fmt(Number(u.precoBase),2):'—')+'</small>';
        });
      }catch(err){linhas.forEach(tr=>{const el=$('.v-valor-venda',tr);if(tr.dataset.status==='Vendido'&&el)el.textContent='Valor não consultado';});toast('Não foi possível consultar os valores vendidos. Abra a edição para tentar novamente.',true);}
    };
    linhas.forEach(tr=>{const button=$('.v-editar-valor',tr);if(button)button.onclick=()=>{if(_sujo){toast('Salve as alterações das linhas antes de editar o valor.',true);return;}window.DiamondVendaEditor.abrir(tr.dataset.id,{onSaved:()=>{toast('Valor e tabela salvos ✓');carregarValores();}});};});
    carregarValores();
    consultarVagasVendas(linhas);
    const filtrarV = () => {
      const q = ($('#v-busca').value || '').trim().toLowerCase();
      const st = ($('#v-status') || {}).value || '';
      linhas.forEach((tr) => {
        const okBusca = (!q || ((tr.dataset.un || '') + ' ' + ($('.td-comprador', tr)?.textContent || '')).toLowerCase().includes(q));
        const okStatus = (!st || (tr.dataset.status || '') === st);
        tr.style.display = (okBusca && okStatus) ? '' : 'none';
      });
    };
    $('#v-busca').oninput = filtrarV;
    const pintaChips = () => { const at = ($('#v-status') || {}).value || ''; $$('.chip-f').forEach((c) => c.classList.toggle('on', c.dataset.st === at && at !== '')); };
    { const s = $('#v-status'); if (s) s.onchange = () => { filtrarV(); pintaChips(); }; }
    // chips do topo filtram a tabela (clicar no mesmo de novo limpa o filtro)
    $$('.chip-f').forEach((c) => {
      c.onclick = () => {
        const s = $('#v-status'); if (!s) return;
        s.value = (c.dataset.st && s.value === c.dataset.st) ? '' : c.dataset.st;
        filtrarV(); pintaChips();
      };
    });
    window.DiamondRede?.preencherVendas(catalogo,$$('.v-vend'),uns);
    const queryVendas=new URLSearchParams(location.hash.split('?')[1]||'');
    if(['Disponível','Reservado','Vendido'].includes(queryVendas.get('status')))$('#v-status').value=queryVendas.get('status');
    $('#v-busca').value=queryVendas.get('busca')||'';filtrarV();
    pintaChips();
    // uma linha "difere" quando os selects não batem com o que está salvo
    const vLinhaDifere = (tr, salvo) => {
      const u = salvo.get(String(tr.dataset.id)); if (!u) return false;
      const st = $('.v-status', tr).value;
      const vendedor=catalogo.lista.find(v=>v.chave===$('.v-vend',tr).value);
      const vEmp=st==='Disponível'?'':vendedor?.empresa||'';
      const vNome=st==='Disponível'?'':vendedor?.nome||'';
      return st !== (u.status || 'Disponível') || (vendedor?.corretorId || u.vendedorId ? (vendedor?.corretorId || '') !== (u.vendedorId || '') : catalogo.chave(vNome,vEmp,vNome?vendedor?.empresaUsuario:'') !== catalogo.chave(u.vendedorNome,u.vendedorEmpresa,u.vendedorUsuario));
    };
    // salvar UMA linha não pode zerar o aviso das OUTRAS que ainda têm edição aberta
    const vRecalcSujo = () => {
      const salvo = new Map(STORE.getUnidades().map((u) => [String(u.id), u]));
      _sujo = linhas.some((tr) => vLinhaDifere(tr, salvo));
    };
    linhas.forEach((tr) => {
      const stSel = $('.v-status', tr); const vCell = $('.td-vendedor', tr);
      const toggle = () => { vCell.style.visibility = stSel.value === 'Disponível' ? 'hidden' : 'visible'; };
      // A COR DA LINHA segue o status SALVO (data-status) — ela não pode mentir
      // sobre o que está no servidor. Já o seletor acompanha a escolha em curso.
      const corSel = () => { stSel.dataset.sel = stSel.value; };
      toggle(); corSel();
      stSel.onchange = () => { _sujo = true; toggle(); corSel(); };
      $('.v-vend', tr).onchange = () => { _sujo = true; };
      $('.v-salvar', tr).onclick = async (e) => {
        if(!vLinhaDifere(tr,new Map(STORE.getUnidades().map(u=>[String(u.id),u])))){toast('Nenhuma alteração nesta linha.');return;}
        const btn = e.currentTarget; if (btn.disabled) return; btn.disabled = true; const t = btn.textContent; btn.textContent = '…';
        const vendedor=catalogo.lista.find(v=>v.chave===$('.v-vend',tr).value),st=stSel.value;
        const vEmp=st==='Disponível'?'':vendedor?.empresa||'',vNome=st==='Disponível'?'':vendedor?.nome||'';
        const vendedorUsuario=st==='Disponível'||!vendedor?'':vendedor.cadastrado?vendedor.empresaUsuario:undefined;
        if(tr.dataset.status==='Vendido'&&st==='Disponível'){btn.disabled=false;btn.textContent=t;window.DiamondReservas.abrir(tr.dataset.id,'reabrir');return;}
        if(st==='Reservado'||tr.dataset.status==='Reservado') {
          btn.disabled=false;btn.textContent=t;
          window.DiamondReservas.abrir(tr.dataset.id,tr.dataset.status==='Reservado'?(st==='Vendido'?'vender':st==='Disponível'?'cancelar':'prorrogar'):'reservar',STORE.getReservas().find(r=>r.unidadeId===tr.dataset.id));return;
        }
        try { await STORE.setVendedor(tr.dataset.un, st, vNome, vEmp, vendedorUsuario, st==='Disponível'?'':vendedor?.corretorId||''); tr.dataset.status = st; $('.td-comprador', tr).innerHTML = clienteVendaHTML(STORE.getUnidades().find(u => String(u.id) === tr.dataset.id) || {id:tr.dataset.id,unidade:tr.dataset.un,status:st}); wireCliente(tr); vRecalcSujo(); toast('Salvo ✓'); btn.textContent = '✓ salvo'; if(!_sujo){const q=$('#v-busca').value,f=$('#v-status').value;aVendas();$('#v-busca').value=q;$('#v-status').value=f;$('#v-busca').dispatchEvent(new Event('input'));$('#v-status').dispatchEvent(new Event('change'));} }
        catch (err) { toast(err.message, true); btn.textContent = t; }
        finally { btn.disabled = false; setTimeout(() => { if (btn.textContent === '✓ salvo') btn.textContent = 'salvar'; }, 1500); }
      };
    });
    // Pedidos de reserva: reservar de fato ou recusar. Nos dois casos o pedido sai
    // da fila (excluirReserva); "reservar" ainda marca a unidade como Reservada,
    // pelo MESMO caminho que o botão salvar da linha usa (setVendedor).
    $$('.ped-ok').forEach((b) => {
      b.onclick = async (e) => {
        const btn = e.currentTarget; const un = btn.dataset.un;
        const linha = btn.closest('tr'); const unidadeId = linha.dataset.pedido;
        const pedido=STORE.getReservas().find(r=>r.unidadeId===unidadeId);
        window.DiamondReservas.abrir(unidadeId,'reservar',pedido);

      };
    });
    $$('.ped-no').forEach((b) => {
      b.onclick = async (e) => {
        const btn = e.currentTarget; const un = btn.dataset.un;
        const unidadeId = btn.closest('tr').dataset.pedido;
        window.DiamondReservas.abrir(unidadeId,'recusar',STORE.getReservas().find(r=>r.unidadeId===unidadeId));

      };
    });
    // Baixar a lista em PDF: o mesmo recorte da tela (busca e filtro de status),
    // mas TUDO relido do store no clique. Nada aqui pode usar `uns`/`pedidos`/`cfg`
    // capturados no render: depois de salvar uma linha o snapshot do render ainda
    // tem o status velho, e o papel sairia contradizendo o servidor que acabou de
    // confirmar a gravação.
    $('#v-baixar').onclick = async (e) => {
      const b = e.currentTarget; if (b.disabled) return;
      const cfgAgora = STORE.getCfg() || {};
      const todas = STORE.getUnidades().slice().sort((a, z) => String(a.unidade).padStart(5, '0') < String(z.unidade).padStart(5, '0') ? -1 : 1);
      const stf = ($('#v-status') || {}).value || '';
      const qf = (($('#v-busca') || {}).value || '').trim();
      const q = qf.toLowerCase();
      const sel = todas.filter((u) => (!stf || (u.status || 'Disponível') === stf)
        && (!q || (String(u.unidade) + ' ' + compradorVenda(u, STORE.getLeads())).toLowerCase().includes(q)));
      if (!sel.length) { toast('Nenhuma unidade nesta lista para baixar.', true); return; }
      // Pendência medida linha a linha contra o que está salvo. Não dá para confiar
      // no _sujo global: salvar UMA linha o zera, e as outras edições abertas
      // deixariam de avisar justamente na hora de imprimir.
      const salvo = new Map(todas.map((u) => [String(u.id), u]));
      const pend = linhas.filter((tr) => vLinhaDifere(tr, salvo)).length;
      if (pend && !confirm(`${pend} ${pend === 1 ? 'linha tem alteração não salva' : 'linhas têm alteração não salva'}.\n\nO PDF sai com o que está SALVO no servidor — essas mudanças não entram. Baixar assim mesmo?`)) return;
      const partes = [];
      if (stf) partes.push('status ' + stf);
      if (qf) partes.push('busca “' + qf + '”');
      const paraPdf = STORE.getReservas().slice().sort((a, z) => String(z.em || '').localeCompare(String(a.em || ''))).map((r) => ({
        unidade: String(nomeUn(r) ?? '—'),
        // pedido de outra imobiliária vem mascarado do servidor: dizer isso, e não '—',
        // senão o papel afirma que o pedido não tem cliente nem corretor
        cliente: r.deOutraEmpresa ? 'outra imobiliária' : (r.cliente || '—'),
        corretor: r.deOutraEmpresa ? '(não divulgado)' : ((r.corretor || '—') + (r.empresa ? ' · ' + r.empresa : '')),
        em: fmtData(r.em),
      }));
      b.disabled = true; const t = b.textContent; b.textContent = 'gerando…';
      try {
        const { doc, nome } = await gerarListaVendasPDF(cfgAgora, sel, paraPdf, { texto: partes.join(' e '), total: todas.length });
        doc.save(nome); toast('Lista gerada ✓');
      } catch (err) { toast('Erro ao gerar: ' + err.message, true); }
      finally { if (document.body.contains(b)) { b.disabled = false; b.textContent = t; } }
    };
  }

  function aPredio() {
    const cfg = STORE.getCfg() || {};
    const fotos = cfg.empFotos || [];
    const aparts = cfg.apartamentos || [];
    $('#aba-corpo').innerHTML = `
      <div class="form form-cfg">
        <label class="larga">Título<input id="e-titulo" value="${esc(cfg.empTitulo || '')}"></label>
        <label class="larga">Texto do empreendimento (um parágrafo por linha)
          <textarea id="e-texto" rows="7">${esc(cfg.empTexto || '')}</textarea></label>
        <label class="larga">Amenidades (uma por linha)
          <textarea id="e-amen" rows="7">${esc((cfg.empAmenidades || []).join('\n'))}</textarea></label>
        <button class="btn-lime" id="e-salvar">Salvar textos</button>
      </div>
      <h3>Fotos do prédio (a 1ª vira a capa — use ◀ ▶ para ordenar)</h3>
      <div class="emp-fotos-adm">
        ${fotos.map((f, i) => `<div class="emp-thumb">
          <span class="mini-foto grande" data-fotoid="${f}"></span>
          <span class="ef-idx">${i + 1}</span>
          <div class="ef-acoes">
            <button class="btn-mini ef-mv" data-id="${f}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>◀</button>
            <button class="btn-mini ef-del" data-id="${f}">✕</button>
            <button class="btn-mini ef-mv" data-id="${f}" data-dir="1" ${i === fotos.length - 1 ? 'disabled' : ''}>▶</button>
          </div></div>`).join('')}
        <button class="btn" id="ef-add">+ adicionar fotos</button>
        <input type="file" id="ef-file" accept="image/*" multiple style="display:none">
      </div>

      <h3>Apartamentos <span class="nota" style="font-weight:400">— tipos e planta humanizada; cada um vira um chip na página do prédio e a foto abre com navegação</span></h3>
      <div class="apart-adm">
        ${aparts.length ? '' : '<div class="nota">Nenhum apartamento ainda. Dê um nome (ex.: "Tipo 01 · 46 m²" ou "Planta humanizada"), escolha a foto abaixo, e ele vira um chip na página do prédio.</div>'}
        ${aparts.map((a, i) => `<div class="apart-row" data-idx="${i}">
          <span class="mini-foto grande" data-fotoid="${a.fotoId || ''}"></span>
          <input class="apart-nome" data-idx="${i}" value="${esc(a.nome || '')}" placeholder="ex.: Tipo 01 · 46 m²">
          <div class="apart-acoes">
            <button class="btn-mini ap-mv" data-idx="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>◀</button>
            <button class="btn-mini ap-troca" data-idx="${i}">📷 trocar</button>
            <button class="btn-mini ap-del" data-idx="${i}">✕</button>
            <button class="btn-mini ap-mv" data-idx="${i}" data-dir="1" ${i === aparts.length - 1 ? 'disabled' : ''}>▶</button>
          </div>
          <input type="file" class="ap-file-troca" data-idx="${i}" accept="image/*" style="display:none">
        </div>`).join('')}
        <div class="apart-novo">
          <input id="ap-nome" placeholder="nome do tipo / planta humanizada">
          <button class="btn" id="ap-add">+ adicionar (escolher foto)</button>
          <input type="file" id="ap-file" accept="image/*" style="display:none">
        </div>
      </div>

      <h3>Vincular amenidade a uma foto (clicável na página do prédio)</h3>
      <div class="amen-link">
        ${(cfg.empAmenidades || []).map((a, i) => `<div class="amen-link-row">
          <span class="amen-link-nome">${esc(a)}</span>
          <select class="amen-link-sel" data-nome="${esc(a)}">
            <option value="">— sem foto —</option>
            ${fotos.map((f, k) => `<option value="${f}" ${(cfg.amenFotos || {})[a] === f ? 'selected' : ''}>Foto ${k + 1}</option>`).join('')}
          </select>
          <span class="mini-foto amen-link-prev" data-fotoid="${(cfg.amenFotos || {})[a] || ''}"></span>
        </div>`).join('') || '<div class="nota">Salve as amenidades acima primeiro para vinculá-las a fotos.</div>'}
      </div>
      <div class="nota">A página "O Prédio" fica visível para todos os corretores no chip DIAMOND. Amenidade com foto vinculada abre a imagem ao ser tocada.</div>`;
    $('#e-salvar').onclick = () => {
      STORE.salvarCfg({
        ...STORE.getCfg(),
        empTitulo: $('#e-titulo').value,
        empTexto: $('#e-texto').value,
        empAmenidades: $('#e-amen').value.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      toast('Textos salvos ✓'); vAdmin('predio');
    };
    $('#ef-add').onclick = () => $('#ef-file').click();
    $('#ef-file').onchange = async (e) => {
      const files = [...e.target.files];
      for (const f of files) { toast('Enviando…'); await STORE.anexarFotoEmp(f); }
      toast(files.length + ' foto(s) adicionada(s) ✓');
      vAdmin('predio');
    };
    $$('.ef-del').forEach((b) => {
      b.onclick = () => { if (confirm('Remover esta foto?')) { STORE.removerFotoEmp(b.dataset.id); vAdmin('predio'); } };
    });
    $$('.ef-mv').forEach((b) => {
      b.onclick = () => { STORE.moverFotoEmp(b.dataset.id, +b.dataset.dir); vAdmin('predio'); };
    });
    $$('.amen-link-sel').forEach((s) => {
      s.onchange = () => { STORE.vincularAmenFoto(s.dataset.nome, s.value); toast('Vínculo salvo ✓'); vAdmin('predio'); };
    });
    // apartamentos (tipos + planta humanizada)
    $('#ap-add').onclick = () => {
      if (!($('#ap-nome').value || '').trim()) { toast('Dê um nome ao apartamento primeiro.', true); return; }
      $('#ap-file').click();
    };
    $('#ap-file').onchange = async (e) => {
      const nome = ($('#ap-nome').value || '').trim(); // revalida pós-await
      const file = e.target.files[0]; if (!file) return;
      toast('Enviando…'); await STORE.anexarFotoApart(nome, file);
      toast('Apartamento adicionado ✓'); vAdmin('predio');
    };
    $$('.apart-nome').forEach((inp) => {
      inp.onchange = () => { STORE.renomearApart(+inp.dataset.idx, inp.value); toast('Nome salvo ✓'); };
    });
    $$('.ap-troca').forEach((b) => { b.onclick = () => $('.ap-file-troca[data-idx="' + b.dataset.idx + '"]').click(); });
    $$('.ap-file-troca').forEach((inp) => {
      inp.onchange = async (e) => {
        const idx = +inp.dataset.idx; // revalida contexto pós-await
        const file = e.target.files[0]; if (!file) return;
        toast('Enviando…'); await STORE.trocarFotoApart(idx, file);
        toast('Foto trocada ✓'); vAdmin('predio');
      };
    });
    $$('.ap-del').forEach((b) => {
      b.onclick = () => { if (confirm('Remover este apartamento?')) { STORE.removerApart(+b.dataset.idx); vAdmin('predio'); } };
    });
    $$('.ap-mv').forEach((b) => {
      b.onclick = () => { STORE.moverApart(+b.dataset.idx, +b.dataset.dir); vAdmin('predio'); };
    });
    ativarFotos();
  }

  function aConfig() {
    const cfg = STORE.getCfg() || {};
    const contas = STORE.getUsuarios().filter(u => u.papel === 'corretor' && u.usuario !== 'domo')
      .sort((a,b) => String(a.nome || a.usuario).localeCompare(String(b.nome || b.usuario), 'pt-BR'));
    const f = (v, m = 100) => ((v || 0) * m);
    const parcelasStr = PLANO.opcoesParcelasProposta(cfg).join(', ');
    const entOptsStr = (Array.isArray(cfg.planoEntradaOpcoes) && cfg.planoEntradaOpcoes.length ? cfg.planoEntradaOpcoes : [10, 20, 30]).join(', ');
    const finOptsStr = (Array.isArray(cfg.planoFinalOpcoes) && cfg.planoFinalOpcoes.length ? cfg.planoFinalOpcoes : [30, 40, 50]).join(', ');
    $('#aba-corpo').innerHTML = `
      <fieldset class="cfg-grupo">
        <legend>Acesso à coordenação comercial</legend>
        <p class="nota">Atribua o perfil a uma conta individual. A senha do responsável libera a operação do Diamond e a Gestão Comercial. Configurações continuam exclusivas do administrador.</p>
        <div class="form">
          <label>Conta<select id="coord-conta"><option value="">Selecione a conta</option>${contas.map(u => `<option value="${esc(u.usuario)}">${esc(u.nome || u.usuario)} · ${esc(u.usuario)}</option>`).join('')}</select></label>
          <label class="uni-toggle"><input type="checkbox" id="coord-ativo" disabled> Coordenador comercial</label>
          <button class="btn" id="coord-salvar" disabled>Salvar acesso</button>
        </div>
      </fieldset>
      <h3>Plano de pagamento <span class="nota" style="font-weight:400">— o corretor MONTA escolhendo entre estas opções</span></h3>
      <div class="form form-cfg">
        <label>Entrada — opções (%)<input id="k-pentopts" value="${esc(entOptsStr)}" placeholder="10, 20, 30"><span class="nota">o corretor escolhe · separe por vírgula</span></label>
        <label>Entrada padrão (%)<input id="k-pent" type="number" step="0.5" value="${f(cfg.planoEntradaPct ?? 0.20).toFixed(1)}"><span class="nota">já vem selecionada</span></label>
        <label>Parcela final — opções (%)<input id="k-pfinopts" value="${esc(finOptsStr)}" placeholder="30, 40, 50"><span class="nota">o corretor escolhe</span></label>
        <label>Parcela final padrão (%)<input id="k-pfin" type="number" step="0.5" value="${f(cfg.planoFinalPct ?? 0.30).toFixed(1)}"><span class="nota">já vem selecionada</span></label>
        <label>Parcelas oferecidas<input id="k-pparc" value="${esc(parcelasStr)}" placeholder="12, 24, 36"><span class="nota">o corretor escolhe</span></label>
        <label>Parcela final no mês (chaves)<input id="k-ch" type="number" value="${cfg.chavesMes ?? 36}"></label>
        <label>Índice de correção<select id="k-indice">${['INCC', 'IPCA'].map((x) => `<option ${(cfg.indice || 'INCC') === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label>Correção mensal (%)<input id="k-corr" type="number" step="0.01" value="${f(cfg.correcaoMensal).toFixed(2)}"></label>
        <label>Corrigir desde o mês<input id="k-desde" type="number" value="${cfg.correcaoDesde || 1}"></label>
        <label>Dia de vencimento<input id="k-dia" type="number" min="1" max="28" value="${cfg.diaVenc ?? 10}"></label>
      </div>
      <fieldset class="cfg-grupo">
        <legend>Balões / reforços <span class="nota" style="font-weight:400">— parcelas maiores em intervalos (ex.: 5 balões de R$ 10.000 a cada 6 meses)</span></legend>
        <div class="form form-cfg">
          <label>Quantos<input id="k-bq" type="number" value="${cfg.balQtde ?? 5}"></label>
          <label>Valor de cada (R$)<input id="k-bv" type="number" value="${cfg.balValor ?? 10000}"></label>
          <label>1º balão no mês<input id="k-bp" type="number" value="${cfg.balPrimeiro ?? 6}"></label>
          <label>Intervalo (meses)<input id="k-bi" type="number" value="${cfg.balIntervalo ?? 6}"></label>
        </div>
      </fieldset>
      <h3>Simulador &amp; corretagem <span class="nota" style="font-weight:400">— só o SEU simulador (#/sim) e a margem; NÃO afeta o corretor</span></h3>
      <div class="form form-cfg">
        <label>Corretagem (%)<input id="k-corret" type="number" step="0.1" value="${f(cfg.corretagem).toFixed(1)}"></label>
        <label>Quem paga a corretagem<select id="k-quem">${['Construtora', 'Comprador'].map((s) => `<option ${cfg.quemPaga === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Entrada inicial do simulador (%)<input id="k-ent" type="number" step="0.5" value="${f(cfg.entradaPct).toFixed(1)}"></label>
        <label>Parcela final inicial do simulador (%)<input id="k-fin" type="number" step="0.5" value="${f(cfg.finalPct).toFixed(1)}"></label>
        <label>Nº de parcelas do simulador<input id="k-np" type="number" value="${cfg.nParcelas || 30}"></label>
      </div>
      <h3>Contato &amp; reservas <span class="nota" style="font-weight:400">— para onde vão as solicitações</span></h3>
      <div class="form form-cfg">
        <label>WhatsApp da Domo<input id="k-contato" value="${esc(cfg.contatoWhats || '11972746113')}" placeholder="11972746113"><span class="nota">recebe "Solicitar reserva" e "Falar com a Domo" · com DDD, só números</span></label>
      </div>
      <fieldset class="cfg-grupo">
        <legend>Modo apresentação <span class="nota" style="font-weight:400">— o que o login de apresentação enxerga (não acessa CRM, proposta, simulador nem reserva)</span></legend>
        <div class="cli-toggles">
          <label class="uni-toggle"><input type="checkbox" id="k-cli-precos" ${cliCfg().precos ? 'checked' : ''}> Mostrar os preços na tabela</label>
          <label class="uni-toggle"><input type="checkbox" id="k-cli-predio" ${cliCfg().predio ? 'checked' : ''}> Liberar a página “O Prédio” (apresentação)</label>
          <label class="uni-toggle"><input type="checkbox" id="k-cli-pdf" ${cliCfg().baixarPdf ? 'checked' : ''}> Permitir baixar a tabela em PDF</label>
        </div>
        <div class="nota">Crie o login de apresentação em <b>ADM → Corretores</b>, na seção “Modo apresentação”.</div>
      </fieldset>
      <div class="cfg-salvar" id="k-barra">
        <span class="cfg-aviso" id="k-aviso">⚠ há alterações não salvas</span>
        <button class="btn-lime" id="k-salvar">Salvar configurações</button>
      </div>
      <h3>Minha senha</h3>
      <div class="form">
        <label>Nova senha<input id="k-senha" type="password" placeholder="mínimo 6 caracteres"></label>
        <button class="btn" id="k-senhabtn">Trocar senha</button>
      </div>`;
    const contaCoord = $('#coord-conta'), ativoCoord = $('#coord-ativo'), salvarCoord = $('#coord-salvar');
    contaCoord.onchange = () => {
      const conta = contas.find(u => u.usuario === contaCoord.value);
      ativoCoord.disabled = !conta;
      ativoCoord.checked = !!conta?.coordenadorComercial;
      salvarCoord.disabled = !conta;
    };
    salvarCoord.onclick = async () => {
      const conta = contas.find(u => u.usuario === contaCoord.value);
      if (!conta) return;
      contaCoord.disabled = ativoCoord.disabled = salvarCoord.disabled = true;
      try {
        const r = await STORE.api('perfilCoordenador', { usuario: conta.usuario, ativo: ativoCoord.checked });
        conta.coordenadorComercial = r.coordenadorComercial;
        toast('Acesso atualizado.');
        await STORE.pull();
      } catch (e) { toast(e.message, true); }
      finally { contaCoord.disabled = false; contaCoord.onchange(); }
    };
    $('#k-salvar').onclick = () => {
      const pparc = ($('#k-pparc').value || '').split(/[,\s]+/).map((x) => parseInt(x, 10))
        .filter((n) => n >= 1 && n <= 120).filter((n, i, a) => a.indexOf(n) === i).sort((a, b) => a - b);
      const parsePct = (v) => (v || '').split(/[,\s]+/).map((x) => parseFloat(x)).filter((n) => n > 0 && n < 100).filter((n, i, a) => a.indexOf(n) === i).sort((a, b) => a - b);
      const entOpts = parsePct($('#k-pentopts').value); const finOpts = parsePct($('#k-pfinopts').value);
      STORE.salvarCfg({
        ...(STORE.getCfg() || {}), // relê a cfg fresca no clique (não o snapshot do render) p/ não reverter fotos/textos
        indice: $('#k-indice').value,
        correcaoMensal: (parseFloat($('#k-corr').value) || 0) / 100,
        correcaoDesde: parseInt($('#k-desde').value) || 1,
        corretagem: (parseFloat($('#k-corret').value) || 0) / 100,
        quemPaga: $('#k-quem').value,
        entradaPct: (parseFloat($('#k-ent').value) || 0) / 100,
        finalPct: (parseFloat($('#k-fin').value) || 0) / 100,
        nParcelas: parseInt($('#k-np').value) || 30,
        planoEntradaPct: (parseFloat($('#k-pent').value) || 0) / 100,
        planoFinalPct: (parseFloat($('#k-pfin').value) || 0) / 100,
        planoEntradaOpcoes: entOpts.length ? entOpts : [10, 20, 30],
        planoFinalOpcoes: finOpts.length ? finOpts : [30, 40, 50],
        planoParcelas: pparc.length ? pparc : [12, 24, 36],
        balQtde: parseInt($('#k-bq').value) || 0,
        balValor: parseFloat($('#k-bv').value) || 0,
        balPrimeiro: parseInt($('#k-bp').value) || 6,
        balIntervalo: parseInt($('#k-bi').value) || 6,
        chavesMes: parseInt($('#k-ch').value) || 36,
        diaVenc: parseInt($('#k-dia').value) || 10,
        contatoWhats: (($('#k-contato').value || '').replace(/\D/g, '')) || '11972746113',
        cliente: { precos: $('#k-cli-precos').checked, predio: $('#k-cli-predio').checked, baixarPdf: $('#k-cli-pdf').checked },
      });
      $('#k-barra').classList.remove('sujo'); _sujo = false;
      toast('Configurações salvas ✓');
    };
    // 22 campos e um botão só lá no fim: avisa que há alteração pendente e mantém a barra visível
    $('#aba-corpo').addEventListener('input', (e) => { if (e.target.closest('.form-cfg')) { $('#k-barra').classList.add('sujo'); _sujo = true; } });
    $('#k-senhabtn').onclick = async () => {
      if (($('#k-senha').value || '').trim().length < 6) { toast('Senha muito curta (mínimo 6).', true); return; }
      try {
        const r = await STORE.api('setSenha', { senhaNova: $('#k-senha').value });
        const sess = STORE.getUser(); sess.senhaHash = r.senhaHash;
        STORE.setUser(sess, !!localStorage.getItem('dv_user')); // mantém o modo (localStorage vs sessão)
        toast('Senha trocada ✓');
      } catch (e) { toast(e.message, true); }
    };
  }

  function aCorretores() {
    if (STORE.ehCoordenador?.() && !STORE.ehDomo() && !STORE.isAdmin()) {
      $('#aba-corpo').innerHTML='<div id="rede-comercial"></div>';
      window.DiamondRede.render($('#rede-comercial'));
      return;
    }
    // O domo (super) usa esta MESMA tela, mas enxuta: cria e gerencia
    // corretores/imobiliárias, sem a seção de administradores nem a de modo
    // apresentação — que continuam só para o admin. O servidor também barra.
    // Ao ABRIR, puxa dados frescos uma vez: sem isto, salvar a senha de uma
    // empresa a partir de um cache velho manda um login que o servidor não acha
    // ("empresa não encontrada"). Não repuxa se há edição pendente (_sujo) nem
    // em rajada (janela de 8s), pra não entrar em laço de re-render.
    if (Date.now() - (aCorretores._lastPull || 0) > 8000 && !_sujo) {
      aCorretores._lastPull = Date.now();
      STORE.pull().finally(() => { if (location.hash === '#/admin/corretores' && !_sujo && !$('#rede-comercial form')) aCorretores(); });
    }
    const soDomo = !STORE.isAdmin();
    const usuarios = STORE.getUsuarios();
    const admins = usuarios.filter((u) => u.papel === 'admin');
    const empresas = usuarios.filter((u) => u.papel !== 'admin' && u.papel !== 'cliente').sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const clientes = usuarios.filter((u) => u.papel === 'cliente').sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

    const linhaAdmin = (u) => `
      <tr data-user="${esc(u.usuario)}">
        <td><b>${esc(u.usuario)}</b></td>
        <td><input class="a-nome" value="${esc(u.nome || '')}"></td>
        <td><input class="a-tel" type="tel" inputmode="tel" value="${esc(u.telefone || '')}"></td>
        <td style="text-align:center"><input class="a-ativo" type="checkbox" ${u.ativo !== false ? 'checked' : ''}></td>
        <td><input class="a-senha" type="password" placeholder="(manter)"></td>
        <td><button class="btn-mini a-salvar">salvar</button> <button class="btn-mini btn-danger a-del" data-user="${esc(u.usuario)}">✕</button></td>
      </tr>`;

    const totalCorretores = empresas.reduce((n, e) => n + (e.corretores || []).filter(c => (c.nome || '').trim()).length, 0);
    const filtroCor = aCorretores.filtro || {busca: '', estado: 'todas'};
    aCorretores.filtro = filtroCor;
    $('#aba-corpo').innerHTML = `
      <div id="rede-comercial"></div><section class="gestao-corretores" aria-label="Gestão de imobiliárias e corretores">
      <div class="cor-gestao-top"><div><span class="cor-eyebrow">REDE DE VENDAS</span><h2>Equipes conectadas. Gestão em dia.</h2><p>Encontre sua imobiliária, organize os corretores e acompanhe os acessos.</p></div><button type="button" class="btn-lime" id="cor-nova">＋ Nova empresa</button></div>
      <div class="cor-resumo" aria-label="Resumo da rede">
        <button type="button" data-cor-filtro="todas">${uiIcon('building')}<span>Empresas</span><strong>${empresas.length}</strong><small>Ver toda a rede</small></button>
        <button type="button" data-cor-filtro="ativas">${uiIcon('key')}<span>Com acesso ativo</span><strong>${empresas.filter(e => e.ativo !== false).length}</strong><small>Empresas liberadas</small></button>
        <div>${uiIcon('users')}<span>Corretores cadastrados</span><strong>${totalCorretores}</strong><small>Inclui os responsáveis</small></div>
        <button type="button" data-cor-filtro="pendentes">${uiIcon('settings')}<span>Senha de equipe pendente</span><strong>${empresas.filter(e => e.ativo !== false && !e.temSenhaEquipe).length}</strong><small>Conferir acesso por empresa</small></button>
      </div>
      ${soDomo ? '<div class="nota">Aqui você cria e gerencia os <b>corretores</b> e as imobiliárias que enviam propostas. Os preços e a configuração do prédio ficam com o administrador.</div>' : `
      <details class="cor-config"><summary>Administradores da Domo</summary><h3>Administradores (equipe Domo)</h3>
      <div class="tabela-wrap"><table class="tabela">
        <thead><tr><th>Login</th><th>Nome</th><th>Telefone</th><th>Ativo</th><th>Nova senha</th><th></th></tr></thead>
        <tbody>${admins.map(linhaAdmin).join('')}
          <tr class="linha-nova">
            <td><input id="na-user" placeholder="login"></td>
            <td><input id="na-nome" placeholder="nome"></td>
            <td><input id="na-tel" type="tel" inputmode="tel" placeholder="telefone"></td>
            <td style="text-align:center">✓</td>
            <td><input id="na-senha" type="password" placeholder="senha"></td>
            <td><button class="btn-mini" id="na-criar">criar</button></td>
          </tr>
        </tbody></table></div></details>`}

      <div class="cor-toolbar"><label>Buscar na rede<input id="cor-busca" type="search" value="${esc(filtroCor.busca)}" placeholder="Empresa, login ou corretor" autocomplete="off"></label><label>Situação do acesso<select id="cor-filtro"><option value="todas">Todas as empresas</option><option value="ativas">Com acesso ativo</option><option value="bloqueadas">Com acesso bloqueado</option><option value="pendentes">Senha de equipe pendente</option></select></label><button type="button" class="btn-mini" id="cor-limpar">Limpar filtros</button></div>
      <div class="cor-lista-titulo"><h3>Imobiliárias e equipes</h3><p id="cor-resultado" role="status" aria-live="polite"></p></div>
      <p class="cor-empty" id="cor-vazio" hidden>Nenhuma empresa encontrada. Tente outro nome ou limpe os filtros.</p>
      ${empresas.map((e) => `
        <div class="empresa-card${e.ativo === false ? ' empresa-travada' : ''}" data-user="${esc(e.usuario)}">
          <div class="empresa-identidade"><div class="empresa-monograma" aria-hidden="true">${esc((e.nome || e.usuario).slice(0, 2).toUpperCase())}</div><div class="empresa-titulo"><h4>${esc(e.nome || e.usuario)}</h4><p>Login: ${esc(e.usuario)} · ${(e.corretores || []).length} ${(e.corretores || []).length === 1 ? 'corretor' : 'corretores'}</p></div><span class="cor-status ${e.ativo === false ? 'cor-status-bloqueado' : ''}">${e.ativo === false ? 'Acesso bloqueado' : 'Acesso ativo'}</span></div>
          <details class="empresa-config"><summary>Dados e acessos <span class="cor-summary-note">Editar empresa, senhas e logomarca</span></summary>
          <div class="empresa-cab">
            <label>Nome da empresa<input class="e-nome" value="${esc(e.nome || '')}" placeholder="Nome da empresa"></label>
            <label>Login<input class="e-login" value="${esc(e.usuario)}" placeholder="Login" autocomplete="off"></label>
            <label>Telefone<input class="e-tel" type="tel" inputmode="tel" value="${esc(e.telefone || '')}" placeholder="Telefone"></label>
          </div>
          <p class="cor-help">O responsável (master) acompanha toda a equipe. A senha de equipe permite a cada corretor ver seus próprios clientes.</p>
          <div class="senhas-lin">
            <div class="cor-senha-grupo"><label>Nova senha do responsável<input class="e-senha" type="password" placeholder="Manter a senha atual" autocomplete="new-password"></label><button type="button" class="btn-mini e-senha-save">Salvar senha do responsável</button></div>
            <div class="cor-senha-grupo"><label>Nova senha da equipe<input class="e-senha-eq" type="password" placeholder="Manter a senha atual" autocomplete="new-password"></label><button type="button" class="btn-mini e-senha-eq-save">Salvar senha da equipe</button></div>
          </div>
          <div class="e-logo-lin">
            <span class="senha-tag">🖼️ logo</span>
            <span class="e-logo-prev ${e.logoId ? '' : 'vazia'}" data-logoid="${esc(e.logoId || '')}">${e.logoId ? '' : 'sem logo'}</span>
            <input type="file" class="e-logo-file" accept="image/png,image/jpeg,image/*" style="display:none">
            <button type="button" class="btn-mini e-logo-btn">${e.logoId ? 'trocar logo' : 'adicionar logo'}</button>
            ${e.logoId ? '<button type="button" class="btn-mini e-logo-del">remover</button>' : ''}
            <span class="nota">sai centralizada na proposta, abaixo da barra do plano</span>
          </div>
          <div class="cor-acesso-acoes"><button type="button" class="btn-mini e-lock" data-ativo="${e.ativo !== false}">${e.ativo !== false ? 'Bloquear acesso da empresa' : 'Liberar acesso da empresa'}</button><button type="button" class="btn-mini btn-danger e-del" data-user="${esc(e.usuario)}" data-nome="${esc(e.nome || e.usuario)}">Excluir empresa</button></div>
          </details>
          <div class="corretores-box">
            <div class="cor-equipe-titulo"><h5>Equipe de corretores</h5>${e.temSenhaEquipe ? '<span class="tag-ok">Senha de equipe definida</span>' : '<span class="tag-falta">Senha de equipe não definida</span>'}</div>
            <p class="cor-help">Clique em um nome para editar. A chave identifica o responsável.</p>
            <div class="cor-chips">
              ${(e.corretores || []).map((c, i) => `<button type="button" class="cor-chip${i === 0 ? ' chip-master' : ''}" data-i="${i}" aria-expanded="false" aria-label="Editar ${esc(c.nome)}${i === 0 ? ', responsável' : ''}">${i === 0 ? '🔑 ' : ''}${esc(c.nome)}</button>`).join('')}
              <button type="button" class="cor-chip chip-add" data-i="novo" aria-expanded="false">＋ Adicionar corretor</button>
            </div>
            <div class="cor-rows">
              ${(e.corretores || []).map((c, i) => `<div class="cor-row oculto" data-i="${i}" data-nome0="${esc(c.nome)}">
                ${i === 0 ? '<span class="master-tag">master</span>' : '<span class="cor-num">' + (i + 1) + '</span>'}
                <input aria-label="Nome do corretor" class="ce-nome" value="${esc(c.nome)}" placeholder="nome">
                <input aria-label="Telefone do corretor" class="ce-tel" type="tel" inputmode="tel" value="${esc(c.telefone || '')}" placeholder="telefone">
                ${i === 0 ? '' : '<button class="btn-mini cor-master" title="Tornar este corretor o responsável">Definir responsável</button>'}
                <button class="btn-mini cor-del" title="remover corretor">✕ remover</button>
              </div>`).join('')}
              <div class="cor-row cor-novo oculto" data-i="novo">
                <span class="cor-num">+</span>
                <input aria-label="Nome do novo corretor" class="ce-nome" placeholder="Nome do novo corretor">
                <input aria-label="Telefone do corretor" class="ce-tel" type="tel" inputmode="tel" placeholder="telefone">
              </div>
            </div>
          </div>
          <div class="cor-card-rodape"><span class="cor-save-hint" role="status">Edite os dados e salve ao terminar.</span><button type="button" class="btn-lime e-salvar">Salvar alterações</button></div>
        </div>`).join('')}

      <details class="cor-config" id="cor-nova-form"><summary>Cadastrar nova empresa</summary>
      <div class="cfg-rapida">
        <label>Login<input id="ne-user" placeholder="ex.: orbi"></label>
        <label>Nome da empresa<input id="ne-nome" placeholder="ex.: Orbi Imóveis"></label>
        <label>Telefone<input id="ne-tel" type="tel" inputmode="tel" placeholder="telefone"></label>
        <label>🔑 Senha do master<input id="ne-senha" type="password" placeholder="do responsável" autocomplete="new-password"></label>
        <label>🔓 Senha da equipe<input id="ne-senha-eq" type="password" placeholder="dos corretores (opcional)" autocomplete="new-password"></label>
        <button class="btn-lime" id="ne-criar">+ criar empresa</button>
      </div>

      </details>
      <details class="cor-config"><summary>Login único dos corretores <span class="cor-summary-note">${STORE.temSenhaCorretorGeral() ? 'Configurado' : 'Não configurado'}</span></summary><p class="cor-help">Configure o acesso compartilhado somente quando precisar alterar a entrada da rede.</p>
      <div class="nota">Um acesso só para <b>todos</b> os corretores: usuário <b>corretor</b> + esta senha. Ao entrar, cada um clica no próprio nome. ${STORE.temSenhaCorretorGeral() ? '<b class="tag-ok">✓ senha definida</b>' : '<b class="tag-falta">⚠ ainda sem senha — o login único não funciona até você definir uma aqui</b>'}</div>
      <div class="cfg-rapida">
        <label>Usuário<input value="corretor" readonly></label>
        <label>Senha única<input id="geral-senha" type="password" placeholder="${STORE.temSenhaCorretorGeral() ? '(trocar a senha)' : 'defina a senha (mín. 4)'}" autocomplete="new-password"></label>
        <button class="btn-lime" id="geral-save">Salvar senha única</button>
        ${STORE.temSenhaCorretorGeral() ? '<button class="btn-mini" id="geral-remover">Desativar login único</button>' : ''}
      </div>

</details>
      ${soDomo ? '' : `<h3>Modo apresentação <span class="nota" style="font-weight:400">— login que mostra só a tabela e a apresentação do prédio ao cliente; não acessa CRM, propostas, simulador nem reservas</span></h3>
      <div class="tabela-wrap"><table class="tabela">
        <thead><tr><th>Login</th><th>Nome</th><th>Ativo</th><th>Nova senha</th><th></th></tr></thead>
        <tbody>${clientes.map((c) => `<tr data-cliuser="${esc(c.usuario)}">
          <td><b>${esc(c.usuario)}</b></td>
          <td><input class="cl-nome" value="${esc(c.nome || '')}"></td>
          <td style="text-align:center"><input class="cl-ativo" type="checkbox" ${c.ativo !== false ? 'checked' : ''}></td>
          <td><input class="cl-senha" type="password" placeholder="(manter)" autocomplete="new-password"></td>
          <td><button class="btn-mini cl-salvar">salvar</button> <button class="btn-mini btn-danger cl-del" data-user="${esc(c.usuario)}">✕</button></td>
        </tr>`).join('')}
          <tr class="linha-nova">
            <td><input id="ncl-user" placeholder="login (ex.: apresentacao)"></td>
            <td><input id="ncl-nome" placeholder="nome"></td>
            <td style="text-align:center">✓</td>
            <td><input id="ncl-senha" type="password" placeholder="senha (mín. 6)" autocomplete="new-password"></td>
            <td><button class="btn-mini" id="ncl-criar">criar</button></td>
          </tr>
        </tbody></table></div>
      <div class="nota">Desmarcar <b>Ativo</b> revoga o acesso na hora. O que esse login enxerga se ajusta em <b>ADM → Config → Modo apresentação</b>.</div>`}</section>`;

    window.DiamondRede?.render($('#rede-comercial'));
    const normalizarBusca = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const filtrarRede = () => {
      const busca = normalizarBusca(filtroCor.busca);
      let visiveis = 0;
      $$('.gestao-corretores .empresa-card').forEach(card => {
        const e = empresas.find(e => e.usuario === card.dataset.user);
        const texto = [$('.e-nome', card).value, $('.e-login', card).value, ...$$('.ce-nome', card).map(n => n.value)].join(' ');
        const estado = filtroCor.estado;
        const combina = estado === 'todas' || (estado === 'ativas' && e.ativo !== false) || (estado === 'bloqueadas' && e.ativo === false) || (estado === 'pendentes' && e.ativo !== false && !e.temSenhaEquipe);
        card.hidden = !(combina && normalizarBusca(texto).includes(busca));
        if (!card.hidden) visiveis++;
      });
      $('#cor-resultado').textContent = `${visiveis} de ${empresas.length} empresas`;
      $('#cor-vazio').hidden = visiveis > 0;
      $$('[data-cor-filtro]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.corFiltro === filtroCor.estado)));
    };
    $('#cor-busca').oninput = e => { filtroCor.busca = e.target.value; filtrarRede(); };
    $('#cor-filtro').value = filtroCor.estado;
    $('#cor-filtro').onchange = e => { filtroCor.estado = e.target.value; filtrarRede(); };
    $('#cor-limpar').onclick = () => { filtroCor.busca = ''; filtroCor.estado = 'todas'; $('#cor-busca').value = ''; $('#cor-filtro').value = 'todas'; filtrarRede(); };
    $$('[data-cor-filtro]').forEach(b => { b.onclick = () => { filtroCor.estado = b.dataset.corFiltro; $('#cor-filtro').value = filtroCor.estado; filtrarRede(); }; });
    $('#cor-nova').onclick = () => { const form = $('#cor-nova-form'); form.open = true; form.scrollIntoView({behavior:'smooth',block:'center'}); $('#ne-nome').focus({preventScroll:true}); };
    filtrarRede();

    const salvarUser = async (dados, renomeados) => {
      try { await STORE.api('upsertUsuario', { usuarioDados: dados, renomeados: renomeados || [] }); toast('Salvo ✓'); await STORE.pull(); vAdmin('corretores'); }
      catch (e) { toast(e.message, true); }
    };
    const delUser = async (usuario) => {
      if (!confirm('Excluir "' + usuario + '"?')) return;
      try { await STORE.api('delUsuario', { usuario }); toast('Excluído ✓'); await STORE.pull(); vAdmin('corretores'); }
      catch (e) { toast(e.message, true); }
    };

    $$('#aba-corpo tr[data-user]').forEach((tr) => {
      const s = $('.a-salvar', tr);
      if (s) s.onclick = () => salvarUser({ usuario: tr.dataset.user, nome: $('.a-nome', tr).value, telefone: $('.a-tel', tr).value, papel: 'admin', ativo: $('.a-ativo', tr).checked, senha: $('.a-senha', tr).value || undefined });
    });
    $$('.a-del').forEach((b) => { b.onclick = () => delUser(b.dataset.user); });
    // #na-criar (novo admin) só existe para o admin; o domo não vê essa seção.
    { const na = $('#na-criar'); if (na) na.onclick = () => salvarUser({ usuario: $('#na-user').value, nome: $('#na-nome').value, telefone: $('#na-tel').value, papel: 'admin', ativo: true, senha: $('#na-senha').value }); }

    // coleta os corretores das linhas editáveis do card (existentes + a linha em branco), na ordem exibida
    const corretoresDoCard = (card) => [...$$('.cor-row', card)].map((row) => ({
      nome: ($('.ce-nome', row).value || '').trim(), telefone: ($('.ce-tel', row).value || '').trim(),
    })).filter((c) => c.nome);
    // corretores cujo nome mudou → alias no servidor (leads antigos continuam visíveis p/ eles)
    const renomeadosDoCard = (card) => [...$$('.cor-row', card)].map((row) => ({ de: row.dataset.nome0 || '', para: ($('.ce-nome', row).value || '').trim() }))
      .filter((x) => x.de && x.para && x.de !== x.para);
    $$('.empresa-card').forEach((card) => {
      const usuario = card.dataset.user;
      // logo da empresa — o admin sobe direto daqui (sai na proposta, abaixo da barra)
      (async () => {
        const pv = $('.e-logo-prev', card); const fid = pv && pv.dataset.logoid;
        if (fid) { const f = await STORE.obterFoto(fid); if (f && pv) { pv.textContent = ''; pv.style.backgroundImage = `url(data:${f.mime};base64,${f.base64})`; } }
      })();
      const lFile = $('.e-logo-file', card);
      const lBtn = $('.e-logo-btn', card);
      if (lBtn) lBtn.onclick = () => lFile.click();
      if (lFile) lFile.onchange = async () => {
        const file = lFile.files && lFile.files[0]; if (!file) return;
        lBtn.disabled = true; const t = lBtn.textContent; lBtn.textContent = 'enviando…';
        try {
          const fid = await STORE.anexarLogoDe(usuario, file);
          toast('Logo salva ✓');
          const pv2 = $('.e-logo-prev', card);
          if (pv2) { pv2.dataset.logoid = fid; pv2.classList.remove('vazia'); pv2.textContent = ''; const f2 = await STORE.obterFoto(fid); if (f2) pv2.style.backgroundImage = `url(data:${f2.mime};base64,${f2.base64})`; }
          lBtn.disabled = false; lBtn.textContent = 'trocar logo';
        }
        catch (e2) { toast('Erro ao enviar a logo: ' + e2.message, true); lBtn.disabled = false; lBtn.textContent = t; }
      };
      const lDel = $('.e-logo-del', card);
      if (lDel) lDel.onclick = async () => {
        if (!confirm('Remover a logo desta empresa?')) return;
        try {
          await STORE.removerLogoDe(usuario); toast('Logo removida');
          const pv2 = $('.e-logo-prev', card);
          if (pv2) { pv2.dataset.logoid = ''; pv2.classList.add('vazia'); pv2.textContent = 'sem logo'; pv2.style.backgroundImage = ''; }
          const lb2 = $('.e-logo-btn', card); if (lb2) lb2.textContent = 'adicionar logo';
          lDel.remove();
        }
        catch (e2) { toast('Erro: ' + e2.message, true); }
      };
      $('.e-salvar', card).onclick = async (ev) => {
        const novoLogin = ($('.e-login', card).value || '').toLowerCase().trim();
        const dados = { nome: $('.e-nome', card).value, telefone: $('.e-tel', card).value, papel: 'corretor', senha: ($('.e-senha', card).value || '').trim() || undefined, senhaEquipe: ($('.e-senha-eq', card).value || '').trim() || undefined, corretores: corretoresDoCard(card) };
        const rens = renomeadosDoCard(card);
        // removeu corretor sem trocar a senha da equipe? ele ainda sabe a senha e continua entrando
        if (!dados.senhaEquipe) {
          const orig = (STORE.getUsuarios().find((x) => x.usuario === usuario) || {}).corretores || [];
          const mapa = {}; rens.forEach((x) => { mapa[x.de] = x.para; });
          const depois = new Set(dados.corretores.map((c) => c.nome));
          const removidos = orig.slice(1).map((c) => (c.nome || '').trim()).filter(Boolean).filter((n) => !depois.has(mapa[n] || n));
          if (removidos.length && !confirm('Você removeu ' + (removidos.length > 1 ? removidos.length + ' corretores' : '"' + removidos[0] + '"') + '.\n\nEssa pessoa ainda sabe a senha da equipe e continua conseguindo entrar. Para revogar o acesso, preencha "🔓 equipe" com uma senha nova neste card antes de salvar.\n\nSalvar assim mesmo (sem revogar)?')) return;
        }
        if (novoLogin && novoLogin !== usuario) {
          const btn = ev.currentTarget; if (btn.disabled) return; btn.disabled = true; // evita duplo-clique durante o rename
          if (!confirm('Mudar o login de "' + usuario + '" para "' + novoLogin + '"? Quem usa o login antigo terá que entrar com o novo.')) { btn.disabled = false; return; }
          // rename + dados numa ÚNICA chamada (atômico); server registra alias do login antigo
          try { await STORE.api('renomearUsuario', { de: usuario, para: novoLogin, usuarioDados: dados, renomeados: rens }); toast('Salvo ✓'); await STORE.pull(); vAdmin('corretores'); }
          catch (e) { toast(e.message, true); btn.disabled = false; }
        } else {
          salvarUser({ usuario, ...dados }, rens);
        }
      };
      // salvar SÓ a senha do master (não mexe no resto do card)
      const smSave = $('.e-senha-save', card);
      if (smSave) smSave.onclick = async () => {
        const v = ($('.e-senha', card).value || '').trim();
        if (v.length < 6) { toast('A senha do master precisa de ao menos 6 caracteres.', true); return; }
        smSave.disabled = true;
        try { await STORE.api('upsertUsuario', { usuarioDados: { usuario, senha: v } }); toast('Senha do master salva ✓'); $('.e-senha', card).value = ''; }
        catch (e2) { toast(e2.message, true); }
        smSave.disabled = false;
      };
      // salvar SÓ a senha da equipe
      const seSave = $('.e-senha-eq-save', card);
      if (seSave) seSave.onclick = async () => {
        const v = ($('.e-senha-eq', card).value || '').trim();
        if (v.length < 6) { toast('A senha da equipe precisa de ao menos 6 caracteres.', true); return; }
        seSave.disabled = true;
        try { await STORE.setSenhaEquipe(v, usuario); toast('Senha da equipe salva ✓'); await STORE.pull(); vAdmin('corretores'); }
        catch (e2) { toast(e2.message, true); seSave.disabled = false; }
      };
      // CHIPS: cada corretor é um chip; clicar abre só o editor dele (e clicar de novo fecha)
      const chips = $$('.cor-chip', card);
      const linhas = $$('.cor-row', card);
      const fecharTudo = () => { linhas.forEach((r) => r.classList.add('oculto')); chips.forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-expanded', 'false'); }); };
      chips.forEach((ch) => {
        ch.onclick = () => {
          if (ch.classList.contains('on')) { fecharTudo(); return; }
          fecharTudo();
          ch.classList.add('on'); ch.setAttribute('aria-expanded', 'true');
          const r = linhas.find((x) => x.dataset.i === ch.dataset.i);
          if (r) { r.classList.remove('oculto'); const n = $('.ce-nome', r); if (n) n.focus(); }
        };
      });
      // ✕ remove o corretor da tela (chip + linha); persiste ao clicar em salvar
      $$('.cor-del', card).forEach((b) => {
        b.onclick = () => {
          const row = b.closest('.cor-row');
          const chip = chips.find((c) => c.dataset.i === row.dataset.i);
          if (chip) chip.remove();
          row.remove();
          _sujo = true; $('.cor-save-hint', card).textContent = 'Alterações pendentes. Salve esta empresa.';
        };
      });
      // 🔑 tornar master: promove este corretor à 1ª posição (o master é sempre o
      // 1º da lista). A SENHA de master NÃO muda — muda quem é o responsável que
      // vê os clientes de toda a equipe. Grava na hora (reordena + salva o card).
      $$('.cor-master', card).forEach((b) => {
        b.onclick = () => {
          const row = b.closest('.cor-row');
          const nome = ($('.ce-nome', row).value || '').trim();
          if (!nome) { toast('Dê um nome ao corretor antes de torná-lo master.', true); return; }
          const cors = corretoresDoCard(card);            // ordem atual do DOM, já com edições
          const idx = cors.findIndex((c) => c.nome === nome);
          if (idx < 0) return;
          const nomeEmp = ($('.e-nome', card).value || usuario).trim();
          if (!confirm('Tornar "' + nome + '" o master da ' + nomeEmp + '?\n\nA senha de master continua a mesma — muda só quem é o responsável (o que vê os clientes de toda a equipe). O master atual vira um corretor comum.')) return;
          const [m] = cors.splice(idx, 1);
          cors.unshift(m);                                 // vira o 1º = master
          salvarUser({ usuario, nome: nomeEmp, telefone: $('.e-tel', card).value, papel: 'corretor', corretores: cors }, renomeadosDoCard(card));
        };
      });
      // 🔒 travar / 🔓 destravar (imediato, sem apagar) — só alterna 'ativo', preserva o resto
      $('.e-lock', card).onclick = () => {
        const ativo = $('.e-lock', card).dataset.ativo === 'true';
        if (ativo && !confirm('Travar "' + usuario + '"? A empresa não conseguirá entrar até você destravar (nada é apagado).')) return;
        salvarUser({ usuario, ativo: !ativo });
      };
    });
    $$('.e-del').forEach((b) => { b.onclick = async () => {
      const nome = b.dataset.nome || b.dataset.user;
      if (!confirm('EXCLUIR a empresa "' + nome + '"?\n\nO login e o acesso de TODOS os corretores dela deixam de funcionar. Os clientes já cadastrados no CRM não são apagados, mas ninguém dessa empresa conseguirá mais entrar.\n\nEssa ação não pode ser desfeita.')) return;
      try { await STORE.api('delUsuario', { usuario: b.dataset.user }); toast('Empresa excluída ✓'); await STORE.pull(); vAdmin('corretores'); }
      catch (e) { toast(e.message, true); }
    }; });
    // acesso do cliente (papel 'cliente' — só leitura da tabela/apresentação)
    $$('#aba-corpo tr[data-cliuser]').forEach((tr) => {
      const s = $('.cl-salvar', tr);
      if (s) s.onclick = () => salvarUser({ usuario: tr.dataset.cliuser, nome: $('.cl-nome', tr).value, papel: 'cliente', ativo: $('.cl-ativo', tr).checked, senha: $('.cl-senha', tr).value || undefined });
    });
    $$('.cl-del').forEach((b) => { b.onclick = () => delUser(b.dataset.user); });
    // #ncl-criar (novo login de apresentação) só existe para o admin.
    { const ncl = $('#ncl-criar'); if (ncl) ncl.onclick = () => {
      const login = ($('#ncl-user').value || '').trim(), senha = $('#ncl-senha').value || '';
      if (!login || !senha) { toast('Login e senha são obrigatórios.', true); return; }
      if (senha.length < 6) { toast('A senha precisa ter no mínimo 6 caracteres.', true); return; }
      salvarUser({ usuario: login, nome: $('#ncl-nome').value || 'Apresentação', papel: 'cliente', ativo: true, senha });
    }; }
    $('#ne-criar').onclick = () => {
      if (!$('#ne-user').value.trim() || !$('#ne-senha').value) { toast('Login e senha do master são obrigatórios.', true); return; }
      salvarUser({ usuario: $('#ne-user').value, nome: $('#ne-nome').value || $('#ne-user').value, telefone: $('#ne-tel').value, papel: 'corretor', ativo: true, senha: $('#ne-senha').value, senhaEquipe: ($('#ne-senha-eq').value || '').trim() || undefined, corretores: [] });
    };
    // login único de corretores: define/remove a senha compartilhada
    { const gs = $('#geral-save'); if (gs) gs.onclick = async () => {
      const v = ($('#geral-senha').value || '').trim();
      if (v.length < 4) { toast('A senha precisa de ao menos 4 caracteres.', true); return; }
      gs.disabled = true;
      try { await STORE.setSenhaCorretorGeral(v); localStorage.setItem('dv_temGeral', 'true'); toast('Senha única salva ✓'); await STORE.pull(); vAdmin('corretores'); }
      catch (e) { toast(e.message, true); gs.disabled = false; }
    }; }
    { const gr = $('#geral-remover'); if (gr) gr.onclick = async () => {
      if (!confirm('Remover a senha única? O login "corretor" para de funcionar até você definir de novo.')) return;
      try { await STORE.setSenhaCorretorGeral(''); localStorage.setItem('dv_temGeral', 'false'); toast('Senha única removida'); await STORE.pull(); vAdmin('corretores'); }
      catch (e) { toast(e.message, true); }
    }; }
    $('.gestao-corretores').addEventListener('input', e => { if (!e.target.matches('#cor-busca, #cor-filtro')) _sujo = true; });
    $$('.empresa-card').forEach(card => card.addEventListener('input', () => { $('.cor-save-hint', card).textContent = 'Alterações pendentes. Salve esta empresa.'; })); // editar empresa/corretor sem salvar bloqueia o re-render do pull
  }

  function papelDe(p) {
    if (p.corretorPapel) return p.corretorPapel;
    const u = STORE.getUsuarios().find((x) => x.usuario === p.corretorUsuario);
    return (u && u.papel) || '—';
  }
  const badgePapel = (papel) => `<span class="perfil ${papel === 'admin' ? 'perfil-adm' : 'perfil-cor'}">${esc(papel)}</span>`;
  const empresaDe = (p) => {
    if (p.corretorEmpresa) return p.corretorEmpresa;
    const u = STORE.getUsuarios().find((x) => x.usuario === p.corretorUsuario);
    return (u && (u.papel !== 'admin' ? (u.nome || '') : (u.empresa || ''))) || '';
  };
  const corKey = (p) => (p.corretorUsuario || 'x') + '|' + (p.corretor || '—'); // por PESSOA (empresa tem login compartilhado)
  const histFiltro = { un: '', corretor: '', empresa: '' }; // filtros da aba Histórico (apto/corretor/empresa)
  let _histView = 'propostas';
  let _histRoute = '';
  histFiltro.busca = ''; // sub-aba do Histórico: 'propostas' | 'clientes'
  // cadastro de clientes (derivado das propostas): corretor + cliente + número
  function aHistoricoClientes(todas, toggleHTML) {
    const mapa = {};
    todas.forEach((p) => {
      const nome = (p.cliente || '').trim(); if (!nome) return;
      const tel = (p.clienteTel || '').trim();
      const k = (nome + '|' + tel).toLowerCase();
      const m = mapa[k] || (mapa[k] = { nome, tel, corretores: new Set(), n: 0, ultimo: '' });
      if (p.corretor) m.corretores.add(p.corretor + (empresaDe(p) ? ' · ' + empresaDe(p) : ''));
      m.n++; if ((p.criadoEm || '') > m.ultimo) m.ultimo = p.criadoEm || '';
    });
    const clientes = Object.values(mapa).sort((a, b) => (b.ultimo || '').localeCompare(a.ultimo || ''));
    const dtc = (x) => x ? new Date(x).toLocaleDateString('pt-BR') : '—';
    $('#aba-corpo').innerHTML = `
      ${toggleHTML}
      <p class="nota">Contatos agrupados por nome e telefone das propostas. Para gerir atendimentos, use <a href="#/admin/clientes">Clientes</a>.</p>
      <div class="hist-resumo"><span class="chip">Contatos: <b>${clientes.length}</b></span></div>
      ${clientes.length ? `<div class="filtros"><input id="hc-busca" placeholder="🔎 buscar cliente, telefone ou corretor…" autocomplete="off"></div>
      <div class="tabela-wrap"><table class="tabela">
        <thead><tr><th>Cliente</th><th>Telefone</th><th>Corretor</th><th>Propostas</th><th>Última</th><th></th></tr></thead>
        <tbody>${clientes.map((c) => {
          const cor = [...c.corretores].join(', ') || '—'; const wa = telWa(c.tel);
          return `<tr data-busca="${esc((c.nome + ' ' + c.tel + ' ' + cor).toLowerCase())}">
            <td><b>${esc(c.nome)}</b></td>
            <td>${c.tel ? esc(c.tel) : '<span class="hist-tel">—</span>'}</td>
            <td>${esc(cor)}</td>
            <td>${c.n}</td>
            <td>${dtc(c.ultimo)}</td>
            <td><a class="btn-mini" href="#/admin/historico?busca=${encodeURIComponent(c.nome)}">Ver propostas</a> ${wa ? '<a class="btn-mini lead-wa" href="https://wa.me/' + wa + '" target="_blank" rel="noopener" aria-label="Abrir WhatsApp">📱</a>' : ''}</td>
          </tr>`;
        }).join('')}</tbody></table></div>`
        : '<div class="vazio">Nenhum cliente ainda. Os clientes aparecem aqui conforme as propostas são geradas.</div>'}`;
    const hb = $('#hc-busca'); if (hb) hb.oninput = () => { const q = hb.value.trim().toLowerCase(); $$('#aba-corpo tbody tr').forEach((tr) => { tr.style.display = (!q || (tr.dataset.busca || '').includes(q)) ? '' : 'none'; }); };
  }

  function aHistorico() {
    const cfg = STORE.getCfg() || {};
    const todas = STORE.getPropostas().slice();
    if(_histRoute!==location.hash){const qp=new URLSearchParams(location.hash.split('?')[1]||'');if(qp.size){histFiltro.un=qp.get('unidade')||'';histFiltro.busca=qp.get('busca')||'';histFiltro.empresa=qp.get('empresa')||'';histFiltro.corretor=qp.get('corretor')||'';_histView='propostas';}_histRoute=location.hash;}
    const saveHistRoute=()=>{const qp=new URLSearchParams();for(const [key,value] of [['unidade',histFiltro.un],['busca',histFiltro.busca],['empresa',histFiltro.empresa],['corretor',histFiltro.corretor]])if(value)qp.set(key,value);const next='#/admin/historico'+(qp.size?'?'+qp.toString():'');history.replaceState(null,'',next);_histRoute=next;};
    const toggleHTML = `<div class="hist-toggle"><button class="ht-btn ${_histView === 'propostas' ? 'on' : ''}" data-hv="propostas">📄 Propostas</button><button class="ht-btn ${_histView === 'clientes' ? 'on' : ''}" data-hv="clientes">👥 Contatos das propostas</button></div>`;
    const ligarHistToggle = () => $$('.ht-btn').forEach((b) => { b.onclick = () => { _histView = b.dataset.hv; aHistorico(); }; });
    if (_histView === 'clientes') { aHistoricoClientes(todas, toggleHTML); ligarHistToggle(); return; }
    const unidades = [...new Set(todas.map((p) => String(p.unidade)))].sort((a, b) => a.padStart(5, '0') < b.padStart(5, '0') ? -1 : 1);
    // corretores por usuário (evita colidir homônimos)
    const corMap = {};
    todas.forEach((p) => { const k = corKey(p); (corMap[k] = corMap[k] || { key: k, nome: p.corretor || '—', empresa: empresaDe(p), papel: papelDe(p), n: 0 }).n++; });
    const corretores = Object.values(corMap).sort((a, b) => a.nome.localeCompare(b.nome));
    const empresas = [...new Set(todas.map((p) => empresaDe(p)).filter(Boolean))].sort((a, b) => a.localeCompare(b));

    // sanitiza filtros presos em valores que já não existem (após excluir/sync)
    if (histFiltro.un && !unidades.includes(histFiltro.un)) unidades.push(histFiltro.un);
    if (histFiltro.corretor && !corMap[histFiltro.corretor]) histFiltro.corretor = '';
    if (histFiltro.empresa && !empresas.includes(histFiltro.empresa)) histFiltro.empresa = '';

    const lista = todas
      .filter((p) => (!histFiltro.un || String(p.unidade) === histFiltro.un)
        && (!histFiltro.corretor || corKey(p) === histFiltro.corretor)
        && (!histFiltro.empresa || empresaDe(p) === histFiltro.empresa))
      .sort((a, b) => {
        const ua = String(a.unidade).padStart(5, '0'); const ub = String(b.unidade).padStart(5, '0');
        if (ua !== ub) return ua < ub ? -1 : 1;
        return (b.criadoEm || '').localeCompare(a.criadoEm || ''); // mais recente primeiro dentro do apto
      });

    const ranking = corretores.slice().sort((a, b) => b.n - a.n);

    // agrupa por unidade
    const grupos = {};
    lista.forEach((p) => { (grupos[String(p.unidade)] = grupos[String(p.unidade)] || []).push(p); });

    // ---------- DASHBOARD (visão geral de TODAS as propostas) ----------
    const nTotal = todas.length;
    const totalUnidades = STORE.getUnidades().length;
    const aptosComProp = new Set(todas.map((p) => String(p.unidade))).size;
    const valorTotal = todas.reduce((s, p) => s + (+p.neg || 0), 0);
    const ticket = nTotal ? valorTotal / nTotal : 0;
    const comPlano = todas.filter((p) => !['avista', 'scp'].includes(p.forma || '')).length;
    const scpTotal = todas.filter((p) => p.forma === 'scp').length;
    const aVista = todas.filter((p) => p.forma === 'avista').length;
    const fmtC = (v) => !v ? 'R$ 0'
      : v >= 1e6 ? 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'
        : v >= 1e3 ? 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil'
          : fmt(v);
    const diaKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const hojeD = new Date(); hojeD.setHours(0, 0, 0, 0);
    const dias = []; for (let i = 13; i >= 0; i--) { const dd = new Date(hojeD); dd.setDate(hojeD.getDate() - i); dias.push(dd); }
    const contDia = {}; todas.forEach((p) => { if (!p.criadoEm) return; const k = diaKey(new Date(p.criadoEm)); contDia[k] = (contDia[k] || 0) + 1; });
    const maxDia = Math.max(1, ...dias.map((d) => contDia[diaKey(d)] || 0));
    const d7 = new Date(hojeD); d7.setDate(hojeD.getDate() - 6);
    const ult7 = todas.filter((p) => p.criadoEm && new Date(p.criadoEm) >= d7).length;
    const porApto = {}; todas.forEach((p) => { const k = String(p.unidade); porApto[k] = (porApto[k] || 0) + 1; });
    const topAptos = Object.entries(porApto).map(([un, n]) => ({ un, n })).sort((a, b) => b.n - a.n).slice(0, 6);
    const maxCor = Math.max(1, ...ranking.map((c) => c.n));
    const maxApto = Math.max(1, ...topAptos.map((a) => a.n));
    // ---- ranking de VENDAS (unidades fechadas) — usa o "vendedor" marcado na aba Unidades ----
    const vendidas = STORE.getUnidades().filter((u) => u.status === 'Vendido');
    const vendMap = {};
    vendidas.forEach((u) => {
      const nome = (u.vendedorNome || '').trim() || 'Corretor não informado';
      const emp = (u.vendedorEmpresa || '').trim();
      const k = emp + '|' + nome;
      (vendMap[k] = vendMap[k] || { nome, empresa: emp, n: 0, valor: 0, uns: [] }).n++;
      const vu = valorNegociadoTabela(u, cfg);
      vendMap[k].valor += vu;
      vendMap[k].uns.push({ id:u.id, unidade: u.unidade, valor: vu, andar: u.andar });
    });
    const rankingVendas = Object.values(vendMap).sort((a, b) => b.n - a.n || b.valor - a.valor);
    const vendasComDono = rankingVendas.reduce((s, v) => s + v.n, 0);
    const valorVendas = rankingVendas.reduce((s, v) => s + v.valor, 0);
    const maxVenda = Math.max(1, ...rankingVendas.map((v) => v.n));
    const barH = (label, n, max, badge) => `
      <div class="bar-row"><div class="bar-lbl" title="${esc(label)}">${esc(label)}${badge ? ' ' + badge : ''}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, Math.round(n / max * 100))}%"></div></div>
        <div class="bar-val">${n}</div></div>`;
    const dash = nTotal ? `
      <div class="dash">
        <div class="dash-kpis">
          <div class="kpi">${uiIcon('document')}<div class="kpi-v">${nTotal}</div><div class="kpi-l">Propostas</div></div>
          <div class="kpi">${uiIcon('building')}<div class="kpi-v">${aptosComProp}${totalUnidades ? '<span class="kpi-de">/' + totalUnidades + '</span>' : ''}</div><div class="kpi-l">Aptos com proposta</div></div>
          <div class="kpi">${uiIcon('coins')}<div class="kpi-v">${fmtC(valorTotal)}</div><div class="kpi-l">Volume proposto</div></div>
          <div class="kpi">${uiIcon('coins')}<div class="kpi-v">${fmtC(ticket)}</div><div class="kpi-l">Ticket médio</div></div>
          <div class="kpi kpi-lime">${uiIcon('calendar')}<div class="kpi-v">${ult7}</div><div class="kpi-l">Últimos 7 dias</div></div>
          <div class="kpi kpi-venda">${uiIcon('key')}<div class="kpi-v">${vendidas.length}</div><div class="kpi-l">Vendidas${valorVendas ? '<span class="kpi-de"> · tabela: ' + fmtC(valorVendas) + '</span>' : ''}</div></div>
        </div>
        <div class="dash-grid">
          <div class="dash-card">
            <div class="dash-tit">Ranking de vendas <span class="dash-sub">${vendasComDono} unidade(s) fechada(s)${valorVendas ? ' · tabela atual: ' + fmtC(valorVendas) : ''}</span></div>
            <div class="bars">${rankingVendas.length ? rankingVendas.slice(0, 8).map((v, vi) => `
              <div class="bar-row bar-clic" role="button" tabindex="0" aria-expanded="false" data-vi="${vi}" title="clique para ver as unidades de ${esc(v.nome)}">
                <div class="bar-lbl">${esc(v.nome)}<span class="bar-emp">${v.empresa ? esc(v.empresa) : 'Domo'}</span></div>
                <div class="bar-track bar-track-v"><div class="bar-fill bar-fill-v" style="width:${Math.max(4, Math.round(v.n / maxVenda * 100))}%"></div></div>
                <div class="bar-val">${v.n}<span class="bar-chev">▾</span></div></div>
              <div class="vend-det oculto" data-vi="${vi}">
                <div class="vend-det-cab">${v.n} unidade(s) · ${fmtC(v.valor)}</div>
                ${v.uns.slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1)
                  .map((x) => `<a class="vend-un" href="${esc(rotaRegistro('conexoes',x.id))}"><b>${esc(String(x.unidade))}</b><i>${fmtC(x.valor)}</i></a>`).join('')}
              </div>`).join('')
              : '<div class="nota">Nenhuma venda registrada. Na aba <b>Unidades</b>, marque o status <b>Vendido</b> e escolha quem vendeu — o ranking aparece aqui.</div>'}</div>
          </div>
          <div class="dash-card">
            <div class="dash-tit">Ranking de corretores <span class="dash-sub">por propostas</span></div>
            <div class="bars">${ranking.slice(0, 8).map((c) => barH(c.nome + (c.empresa ? ' · ' + c.empresa : ''), c.n, maxCor)).join('')}</div>
          </div>
          <div class="dash-card">
            <div class="dash-tit">Propostas por dia <span class="dash-sub">últimos 14 dias</span></div>
            <div class="spark">${dias.map((d) => { const n = contDia[diaKey(d)] || 0; return `<div class="spark-col" title="${d.toLocaleDateString('pt-BR')}: ${n} proposta(s)"><div class="spark-bar${n ? '' : ' vazio'}" style="height:${n ? Math.max(10, Math.round(n / maxDia * 100)) : 3}%"></div><div class="spark-x">${d.getDate()}</div></div>`; }).join('')}</div>
          </div>
          <div class="dash-card">
            <div class="dash-tit">Forma de pagamento</div>
            <div class="seg">${comPlano ? `<div class="seg-fill seg-plano" style="width:${comPlano / nTotal * 100}%">${comPlano / nTotal >= 0.12 ? comPlano : ''}</div>` : ''}${scpTotal ? `<div class="seg-fill seg-scp" style="width:${scpTotal / nTotal * 100}%">${scpTotal / nTotal >= 0.12 ? scpTotal : ''}</div>` : ''}${aVista ? `<div class="seg-fill seg-avista" style="width:${aVista / nTotal * 100}%">${aVista / nTotal >= 0.12 ? aVista : ''}</div>` : ''}</div>
            <div class="seg-leg"><span><i class="dot dot-plano"></i>Parcelado <b>${comPlano}</b></span><span><i class="dot dot-scp"></i>SCP <b>${scpTotal}</b></span><span><i class="dot dot-avista"></i>À vista <b>${aVista}</b></span></div>
          </div>
          <div class="dash-card">
            <div class="dash-tit">Apartamentos mais procurados</div>
            <div class="bars">${topAptos.map((a) => barH('Apto ' + a.un, a.n, maxApto)).join('')}</div>
          </div>
        </div>
      </div>` : '';

    $('#aba-corpo').innerHTML = `
      ${toggleHTML}
      ${dash ? `<details class="historico-metricas"><summary>Indicadores de propostas e corretores</summary>${dash}</details>` : ''}
      <div class="filtros">
        <input id="h-busca" aria-label="Buscar propostas" placeholder="Cliente, telefone ou corretor" autocomplete="off" value="${esc(histFiltro.busca||'')}">
        <select id="h-un" aria-label="Unidade das propostas"><option value="">Todos os apartamentos</option>
          ${unidades.map((u) => `<option value="${esc(u)}" ${histFiltro.un === u ? 'selected' : ''}>Apto ${esc(u)}</option>`).join('')}</select>
        <select id="h-emp" aria-label="Empresa das propostas"><option value="">Todas as empresas</option>
          ${empresas.map((e) => `<option value="${esc(e)}" ${histFiltro.empresa === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select>
        <select id="h-cor" aria-label="Corretor das propostas"><option value="">Todos os corretores</option>
          ${corretores.filter((c) => !histFiltro.empresa || c.empresa === histFiltro.empresa).map((c) => `<option value="${esc(c.key)}" ${histFiltro.corretor === c.key ? 'selected' : ''}>${esc(c.nome)}${c.empresa ? ' — ' + esc(c.empresa) : ''}</option>`).join('')}</select>
        <button class="btn-mini" id="h-limpar">Limpar filtros</button>
      </div>
      <p id="h-results" class="hist-filtro-status" role="status"></p>
      ${Object.keys(grupos).length ? Object.keys(grupos).sort((a, b) => String(a).padStart(5, '0') < String(b).padStart(5, '0') ? -1 : 1).map((un) => `
        <div class="hist-grupo">
          <button type="button" class="hist-grupo-cab" aria-expanded="true">Apto ${esc(un)} <span class="hist-grupo-n">${grupos[un].length} proposta(s)</span><span class="grupo-chevron">▾</span></button>
          <div class="tabela-wrap"><table class="tabela">
            <thead><tr><th>Data</th><th>Cliente</th><th>Corretor</th><th>Perfil</th><th>Valor</th><th>Forma</th><th></th></tr></thead>
            <tbody>${grupos[un].map((p) => `
              <tr data-busca="${esc(((p.cliente || '') + ' ' + (p.clienteTel || '') + ' ' + (p.corretor || '') + ' ' + (empresaDe(p) || '')).toLowerCase())}">
                <td>${fmtData(p.criadoEm)}</td>
                <td><a href="${esc(rotaRegistro('proposta', p.id))}">${esc(p.cliente || 'Sem nome')}</a>${p.clienteTel ? '<br><span class="hist-tel">' + esc(p.clienteTel) + '</span>' : ''}</td>
                <td>${esc(p.corretor)}${empresaDe(p) ? '<br><span class="hist-tel">' + esc(empresaDe(p)) + '</span>' : ''}</td>
                <td>${badgePapel(papelDe(p))}</td>
                <td>${fmt(p.neg)}</td>
                <td>${esc(p.formaLabel || p.forma)}</td>
                <td class="hist-acoes">
                  <button class="btn-mini p-abrir" data-uid="${esc(p.unidadeId)}" data-pid="${esc(p.id)}">Ver proposta</button>
                  <button class="btn-mini p-del" data-id="${esc(p.id)}">excluir</button>
                </td>
              </tr>`).join('')}</tbody>
          </table></div>
        </div>`).join('')
      : '<div class="vazio">nenhuma proposta ' + (histFiltro.un || histFiltro.corretor || histFiltro.empresa ? 'com esse filtro' : 'gerada ainda') + '</div>'}`;

    $('#h-un').onchange = (e) => { histFiltro.un = e.target.value; saveHistRoute(); vAdmin('historico'); };
    $('#h-emp').onchange = (e) => { histFiltro.empresa = e.target.value; histFiltro.corretor = ''; saveHistRoute(); vAdmin('historico'); }; // troca empresa zera o corretor (podia ser de outra)
    $('#h-cor').onchange = (e) => { histFiltro.corretor = e.target.value; saveHistRoute(); vAdmin('historico'); };
    if ($('#h-limpar')) $('#h-limpar').onclick = () => { histFiltro.un = ''; histFiltro.corretor = ''; histFiltro.empresa = ''; histFiltro.busca=''; saveHistRoute(); vAdmin('historico'); };
    $$('.p-abrir').forEach((b) => { b.onclick = () => { location.hash = rotaRegistro('proposta', b.dataset.pid); }; }); // sem onclick inline (evita XSS via campos da proposta)
    $$('.p-del').forEach((b) => { b.onclick = () => { if (confirm('Excluir esta proposta do histórico?')) { STORE.excluirProposta(b.dataset.id); vAdmin('historico'); } }; });
    $$('.hist-grupo-cab').forEach((cab) => { cab.onclick = () => { const grupo = cab.closest('.hist-grupo'); grupo.classList.toggle('recolhido'); cab.setAttribute('aria-expanded', String(!grupo.classList.contains('recolhido'))); }; }); // clica p/ recolher o apto
    // ranking de vendas: clicar no corretor abre a lista das unidades que ele fechou
    $$('.bar-clic').forEach((r) => {
      r.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();r.click();}};
      r.onclick = () => {
        const d = $$('.vend-det').find((x) => x.dataset.vi === r.dataset.vi);
        if (!d) return;
        const abrindo = d.classList.contains('oculto');
        $$('.vend-det').forEach((x) => x.classList.add('oculto'));           // só um aberto por vez
        $$('.bar-clic').forEach((x) => x.classList.remove('aberto'));
        r.parentElement.querySelectorAll('.bar-clic').forEach(x=>x.setAttribute('aria-expanded','false'));
        if (abrindo) { d.classList.remove('oculto'); r.classList.add('aberto');r.setAttribute('aria-expanded','true'); }
      };
    });
    // busca textual client-side (sem re-render → não perde o foco): esconde linhas e aptos sem resultado
    $('#h-busca').oninput = (e) => {
      histFiltro.busca=e.target.value;saveHistRoute();
      const q = (e.target.value || '').trim().toLowerCase();
      let matches=0;
      $$('.hist-grupo').forEach((g) => {
        let visiveis = 0;
        $$('tbody tr', g).forEach((tr) => { const ok = !q || (tr.dataset.busca || '').includes(q); tr.style.display = ok ? '' : 'none'; if (ok) visiveis++; });
        g.style.display = visiveis ? '' : 'none';matches+=visiveis;
      });
      $('#h-results').textContent=matches?matches+' proposta(s) nesta seleção':'Nenhuma proposta corresponde aos filtros. Use Limpar filtros para ver a lista.';
    };
    ligarHistToggle();
    $('#h-busca').dispatchEvent(new Event('input'));
  }

  // painel de ENVIOS: links de proposta enviados por WhatsApp — aberturas + respostas do cliente
  async function aEnvios() { return window.DiamondEnvios.render(); }

  async function aSaude() {
    $('#aba-corpo').innerHTML = '<div class="painel" id="saude-card">consultando a nuvem…</div>';
    let html = '';
    try {
      const s = await STORE.api('saude');
      html += `<div class="ok-linha">✅ Nuvem OK — ${s.totalUnidades} unidades · ${s.totalPropostas} propostas · tabela ${esc(s.tabela)}</div>`;
    } catch (e) { html += `<div class="aviso">❌ Nuvem com erro: ${esc(e.message)}</div>`; }
    const fila = STORE.filaGet();
    html += `<div>Fila local pendente: <b>${fila.length}</b> ${fila.length ? '(' + fila.map((x) => x.action).join(', ') + ')' : ''}</div>`;
    html += '<button class="btn" id="sd-sync">Sincronizar agora</button> <button class="btn" id="sd-diag">Diagnóstico Blobs</button> <span id="sd-out"></span>';
    $('#saude-card').innerHTML = html;
    $('#sd-sync').onclick = async () => { await STORE.retentarTudo(); await STORE.pull(render); toast('Sync disparado ✓'); vAdmin('saude'); };
    $('#sd-diag').onclick = async () => { try { const d = await STORE.api('diag'); $('#sd-out').textContent = 'blobs: ' + d.auto; } catch (e) { $('#sd-out').textContent = e.message; } };
  }

  // ---------- roteador ----------
  // ===== SCP (Sociedade em Conta de Participação) — aba exclusiva do cadastro da Domo =====
  const ehLoginDomo = () => (STORE.getUser() || {}).usuario === 'domo' || STORE.ehCoordenador?.();
  let _scp = { unidadeId: '', descPct: '', p12: false, nParc: '12', p2412: false, nFix: '12', nCor: '12', corr: '', cliente: '', tel: '' };
  const scpNum = (v) => parseFloat(String(v ?? '').trim().replace(',', '.'));
  // quantidade de parcelas: inteiro de 1 a 240, senão null — e null TRAVA o envio.
  // Cair num "12 padrão" imprimiria uma condição que o corretor não digitou.
  const scpVezes = (v) => { const n = scpNum(v); return Number.isInteger(n) && n >= 1 && n <= 240 ? n : null; };
  const scpPct = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const scpFaixa = (a, b, sep) => (a === b ? a + 'ª' : a + 'ª' + sep + b + 'ª');
  function scpCalcular(base, o, cfg) {
    base = +base || 0;
    const corrPct = Math.max(0, Math.min(100, scpNum(o.corr) || 0));
    const descPct = Math.max(0, Math.min(100, scpNum(o.descPct) || 0));
    const desc = base * descPct / 100;            // DESCONTO digitado, sobre o valor de tabela
    const adicionalQuartos = o.quartos === 2 ? 15000 : 0;
    const valor = Math.round((base - desc + adicionalQuartos + Number.EPSILON)*100)/100;                    // valor negociado (o cliente paga isto; o parcelamento incide sobre ele)
    const corrValor = valor * corrPct / 100;      // corretagem sobre o valor negociado
    const liquido = valor - corrValor;            // corretagem DEDUZ do que a Domo recebe
    const incc = (cfg && cfg.correcaoMensal) || 0;
    const nParc = o.p12 ? scpVezes(o.nParc) : null;
    const nFix = o.p2412 ? scpVezes(o.nFix) : null;
    const nCor = o.p2412 ? scpVezes(o.nCor) : null;
    const nTot = nFix && nCor ? nFix + nCor : 0;
    const pNom = nTot ? valor / nTot : 0;
    const erro = (o.p12 && !nParc) ? 'Digite a quantidade de parcelas sem juros (de 1 a 240).'
      : (o.p2412 && !nTot) ? 'Digite as duas quantidades do parcelamento com correção (de 1 a 240 cada).'
      : ((o.p12 || o.p2412) && valor <= 0) ? 'Com esse desconto não sobra valor para parcelar.' : '';
    return { base, adicionalQuartos, descPct, descTxt: scpPct(descPct), desc, valor, corrPct, corrValor, liquido,
      nParc, pParc: nParc ? valor / nParc : 0, nFix, nCor, nTot, pNom,
      pCor1: pNom * (1 + incc), pCorN: pNom * Math.pow(1 + incc, nCor || 0),
      marcado: adicionalQuartos > 0 || descPct > 0 || o.p12 || o.p2412 || corrPct > 0, erro };
  }
  function scpProposta(u, base, opcoes, cfg, usr) {
    const nome = String(opcoes.cliente || '').trim();
    const normalizado = nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    opcoes={...opcoes,quartos:window.DiamondProposta.quartos(u,opcoes.quartos)};
    const s = scpCalcular(base, opcoes, cfg);
    const validade=new Date();validade.setDate(validade.getDate()+7);
    const dq=dadosQuartos(u,cfg,opcoes.quartos,Math.round((base-s.desc+Number.EPSILON)*100)/100);
    const itens=itensQuartos({...dq,unidade:u.unidade});
    if(s.nParc)itens.push({rotulo:'Opção sem juros',valor:s.nParc+' × '+fmt(s.pParc,2)});
    if(s.nTot)itens.push({rotulo:'Opção com correção',valor:s.nFix+' parcelas fixas de '+fmt(s.pNom,2)+' + '+s.nCor+' parcelas corrigidas por '+(cfg.indice||'INCC')});
    if(!s.nParc&&!s.nTot)itens.push({rotulo:'À vista',valor:fmt(s.valor,2)});
    return {
      resumoEnvio:{modalidade:'SCP',validade:STORE.ymdLocal(validade),itens},
      id: 'p-scp-' + u.unidade + '-' + normalizado + (opcoes.quartos===2?'-2q':'') + (usr.corretorId ? '-'+usr.corretorId : ''),
      ...dq,
      unidadeId: u.id, unidade: u.unidade, area: u.area, vaga: opcoes.vaga || null,
      cliente: nome, clienteTel: String(opcoes.tel || '').trim(),
      ...autoriaProposta(usr),
      neg: s.valor, forma: 'scp', formaLabel: 'SCP',
      inp: { forma: 'scp', quartos:opcoes.quartos, descPct: s.descPct, p12: !!opcoes.p12, nParc: s.nParc, p2412: !!opcoes.p2412, nFix: s.nFix, nCor: s.nCor, corr: opcoes.corr },
      criadoEm: new Date().toISOString(),
    };
  }
  const scpNotaCor = (s, idx) => (s.nCor === 1 ? 'A última parcela é corrigida' : 'As ' + s.nCor + ' últimas parcelas são corrigidas') + ' por ' + idx;
  function scpResumoHTML(base, o, cfg) {
    if (!base) return '<div class="nota">Escolha a unidade para calcular.</div>';
    const s = scpCalcular(base, o, cfg); const idx = esc((cfg && cfg.indice) || 'INCC');
    if (!s.marcado) return '<div class="nota">Preencha as opções acima para montar o cálculo.</div>';
    const L = [`<div><span>Valor de tabela</span><b>${fmt(s.base)}</b></div>`];
    if (s.descPct > 0) { L.push(`<div><span>Desconto ${s.descTxt}%</span><b class="txt-desc">− ${fmt(s.desc)}</b></div>`); L.push(`<div><span>Valor negociado</span><b>${fmt(s.valor)}</b></div>`); }
    if(s.adicionalQuartos)L.push(`<div><span>2 quartos · acréscimo</span><b>+ ${fmt(s.adicionalQuartos)}</b></div>`);
    if (s.nParc) L.push(`<div><span>${s.nParc}x sem juros</span><b>${fmt(s.pParc, 2)}/mês</b></div>`);
    if (s.nTot) { L.push(`<div><span>${s.nFix}+${s.nCor} · ${scpFaixa(1, s.nFix, '–')} (fixas)</span><b>${fmt(s.pNom, 2)}/mês</b></div>`); L.push(`<div><span>${s.nFix}+${s.nCor} · ${scpFaixa(s.nFix + 1, s.nTot, '–')} (${idx})</span><b>${fmt(s.pCor1, 2)}${s.nCor > 1 ? ' → ' + fmt(s.pCorN, 2) : ''}/mês</b></div>`); }
    if (s.corrPct > 0) { L.push(`<div><span>Corretagem ${scpPct(s.corrPct)}%</span><b class="txt-desc">− ${fmt(s.corrValor)}</b></div>`); L.push(`<div><span>Líquido (Domo recebe)</span><b>${fmt(s.liquido)}</b></div>`); }
    const notas = [];
    if (s.nTot) notas.push(scpNotaCor(s, idx) + ' (estimativa pela taxa mensal atual).');
    if (s.corrPct > 0) notas.push('A corretagem deduz do valor que a Domo recebe.');
    // valor em DESTAQUE: com desconto mostra o valor negociado grande (+ tabela riscado); senão o valor de tabela
    const destaque = `<div class="scp-destaque"><span>${s.adicionalQuartos?'VALOR · 2 QUARTOS':s.descPct > 0 ? 'VALOR · com ' + s.descTxt + '% de desconto' : 'VALOR DE TABELA'}</span><b>${fmt(s.valor)}</b>${s.descPct > 0 && !s.adicionalQuartos ? '<s>de ' + fmt(s.base) + '</s>' : ''}</div>`;
    return (s.erro ? `<div class="nota scp-erro">⚠ ${esc(s.erro)}</div>` : '') + destaque + `<div class="linhas uni-plano">${L.join('')}</div>${notas.length ? '<div class="nota">' + notas.join(' ') + '</div>' : ''}`;
  }
  function scpMsgTexto(unidade, base, o, cfg) {
    const s = scpCalcular(base, o, cfg); const idx = (cfg && cfg.indice) || 'INCC';
    let t = `*SCP · Edifício Diamond — Unidade ${unidade}*\n\nValor de tabela: ${fmt(s.base)}\n`;
    if (s.descPct > 0) t += `Desconto ${s.descTxt}%: − ${fmt(s.desc)} → valor negociado ${fmt(s.valor)}\n`;
    if(o.quartos)t += `Apartamento: ${quartosLabel(o.quartos)}${s.adicionalQuartos?' · acréscimo de '+fmt(s.adicionalQuartos):''}\nValor da proposta: ${fmt(s.valor,2)}\n`;
    if (s.nParc) t += `• ${s.nParc}x sem juros: ${fmt(s.pParc, 2)}/mês\n`;
    if (s.nTot) t += `• ${s.nFix} + ${s.nCor}: ${fmt(s.pNom, 2)}/mês — ${scpNotaCor(s, idx).replace(/^./, (c) => c.toLowerCase())}\n`;
    if (s.corrPct > 0) t += `Corretagem ${scpPct(s.corrPct)}%: − ${fmt(s.corrValor)} (líquido ${fmt(s.liquido)})\n`;
    if(o.vaga)t += 'Vaga: '+vagaTexto(o.vaga)+'\n';
    return t;
  }
  function vScp() {
    const cfg = STORE.getCfg() || {};
    const uns = STORE.getUnidades().slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1).filter((x) => x.precoBase);
    const u = _scp.unidadeId ? STORE.unidadePorId(_scp.unidadeId) : null;
    const base = u ? valorNegociadoTabela(u, cfg) : 0;
    if(u)_scp.quartos=window.DiamondProposta.quartos(u,_scp.quartos);
    app().innerHTML = `
      <div class="sim">
        <a class="volta" href="#/home">← espelho</a>
        <div class="painel">
          <h2 class="dv-unit-title">${uiIcon('coins')}SCP <span class="nota" style="font-weight:400">— Sociedade em Conta de Participação</span></h2>
          <div class="form">
            <label>Unidade
              <select id="scp-unidade">
                <option value="">— escolha a unidade —</option>
                ${uns.map((x) => `<option value="${esc(x.id)}" ${x.id === _scp.unidadeId ? 'selected' : ''}>${esc(x.unidade)} · ${x.andar === 0 ? 'Térreo' : x.andar + 'º'} · ${fmt(valorNegociadoTabela(x, cfg))}${x.status !== 'Disponível' ? ' · ' + x.status : ''}</option>`).join('')}
              </select>
            </label>
          </div>
          ${u && window.ComercialStore?.podeAcessar() ? '<label>Corretor da proposta<select id="scp-corretor"></select></label>' : ''}
          ${u ? quartosHTML(u,_scp.quartos)+plantaHTML(u,cfg,_scp.quartos)+vagaHTML('scp-vaga', _scp) : ''}
          <div class="scp-box">
            <label class="scp-corr scp-desc">Desconto <small>sobre o valor de tabela</small> <span><input type="number" id="scp-desc" min="0" max="100" step="0.01" inputmode="decimal" value="${esc(_scp.descPct)}" placeholder="0"> %</span></label>
            <label class="scp-opt"><input type="checkbox" id="scp-12" ${_scp.p12 ? 'checked' : ''}> <input type="number" class="scp-n" id="scp-n" min="1" max="240" step="1" inputmode="numeric" value="${esc(_scp.nParc)}" aria-label="quantidade de parcelas sem juros"> x sem juros</label>
            <label class="scp-opt"><input type="checkbox" id="scp-2412" ${_scp.p2412 ? 'checked' : ''}> <input type="number" class="scp-n" id="scp-nfix" min="1" max="240" step="1" inputmode="numeric" value="${esc(_scp.nFix)}" aria-label="parcelas fixas"> + <input type="number" class="scp-n" id="scp-ncor" min="1" max="240" step="1" inputmode="numeric" value="${esc(_scp.nCor)}" aria-label="parcelas corrigidas"> <small>${esc(cfg.indice || 'INCC')} nas últimas</small></label>
            <label class="scp-corr">Corretagem <small>deduz do valor</small> <span><input type="number" id="scp-corr" min="0" max="100" step="0.5" inputmode="decimal" value="${esc(_scp.corr)}" placeholder="0"> %</span></label>
          </div>
          <div class="scp-res" id="scp-res">${scpResumoHTML(base, _scp, cfg)}</div>
          <div class="form">
            <label>Cliente <span class="nota" style="font-weight:400">(opcional)</span><input id="scp-cliente" value="${esc(_scp.cliente)}" placeholder="nome do cliente"></label>
            <label>Telefone <span class="nota" style="font-weight:400">(opcional)</span><input id="scp-tel" type="tel" inputmode="tel" value="${esc(_scp.tel)}" placeholder="(34) 9 9999-9999"></label>
          </div>
          <div class="acoes">
            <button class="btn btn-whats" id="scp-whats">Enviar no WhatsApp</button>
            <button class="btn btn-sec" id="scp-pdf">📄 Baixar PDF</button>
          </div>
        </div>
      </div>`;
    if(u){wireVaga('scp-vaga', _scp);ativarFotos();ligarQuartos(q=>{_scp.quartos=q;vScp();});}
    seletorRede('scp-corretor',_scp);
    $('#scp-unidade').onchange = (e) => { _scp.unidadeId = e.target.value; _scp.vaga=null; vScp(); };
    const reScp = () => { const r = $('#scp-res'); if (r) r.innerHTML = scpResumoHTML(base, _scp, cfg); };
    $('#scp-desc').oninput = (e) => { _scp.descPct = e.target.value; reScp(); };
    $('#scp-12').onchange = (e) => { _scp.p12 = e.target.checked; reScp(); };
    $('#scp-2412').onchange = (e) => { _scp.p2412 = e.target.checked; reScp(); };
    // digitar a quantidade já liga a opção: quem escreveu "18" quer o 18x, não um clique a mais
    const vezes = (id, campo, liga, caixa) => { $(id).oninput = (e) => { _scp[campo] = e.target.value; if (e.target.value.trim()) { _scp[liga] = true; $(caixa).checked = true; } reScp(); }; };
    vezes('#scp-n', 'nParc', 'p12', '#scp-12');
    vezes('#scp-nfix', 'nFix', 'p2412', '#scp-2412');
    vezes('#scp-ncor', 'nCor', 'p2412', '#scp-2412');
    $('#scp-corr').oninput = (e) => { _scp.corr = e.target.value; reScp(); };
    $('#scp-cliente').oninput = (e) => { _scp.cliente = e.target.value; };
    $('#scp-tel').oninput = (e) => { _scp.tel = e.target.value; };
    const validaScp = () => { if (!u) { toast('Escolha a unidade primeiro.', true); return false; } const sc = scpCalcular(base, _scp, cfg); if (!sc.marcado) { toast('Preencha ao menos uma opção.', true); return false; } if (sc.erro) { toast(sc.erro, true); return false; } return true; };
    // registra a proposta SCP no Histórico (salvarProposta) E no CRM (crmRegistrar) — só se houver nome do cliente
    const registrarScp = async (proposta) => {
      const p = proposta || scpProposta(u, base, _scp, cfg, window.ComercialStore?.podeAcessar() && _scp.autor || ator());
      if (!p.cliente) return null;
      const cr = await crmRegistrar({ autor: _scp.autor, cliente: p.cliente, clienteTel: p.clienteTel, unidade: u.unidade, estagio: 'proposta' });
      STORE.salvarProposta({ ...p, ...(cr && cr.id ? {leadId: cr.id} : {}) });
      return cr;
    };
    $('#scp-pdf').onclick = async () => {
      if (!validaScp()) return;
      const opcoes={..._scp};
      if(!await conferirVaga(opcoes))return;
      if(!opcoes.cliente.trim()){toast('Preencha o nome do cliente para salvar o PDF no CRM.',true);return;}
      const btn = $('#scp-pdf'); btn.disabled = true; const t = btn.textContent; btn.textContent = 'gerando…';
      try { const usr = window.ComercialStore?.podeAcessar() && opcoes.autor || ator(); const { doc, nome } = await gerarPdfScp(u, base, opcoes, cfg, usr, opcoes.cliente.trim(), opcoes.tel.trim()); const p=scpProposta(u,base,opcoes,cfg,usr);const cr=await registrarScp(p);if(cr?.id)p.leadId=cr.id;await baixarPropostaArquivada(doc,nome,p);toast('PDF salvo no CRM e baixado ✓'); }
      catch (e) { toast('Erro ao gerar o PDF: ' + e.message, true); }
      finally { btn.disabled = false; btn.textContent = t; }
    };
    // WhatsApp: gera o PDF → hospeda → manda saudação + resumo + LINK (o cliente abre a landing com o PDF)
    $('#scp-whats').onclick = async () => {
      if (!validaScp()) return;
      const opcoes={..._scp};
      if(!await conferirVaga(opcoes))return;
      if (!opcoes.cliente.trim()) { toast('Preencha o nome do cliente para vincular a proposta.', true); return; }
      if (!opcoes.tel.trim()) { toast('Preencha o telefone do cliente para enviar no WhatsApp.', true); return; }
      const win = window.open('about:blank', '_blank'); // pré-abre no clique (evita bloqueio de popup)
      const btn = $('#scp-whats'); btn.disabled = true; const t = btn.textContent; btn.textContent = 'gerando…';
      try {
        const usr = window.ComercialStore?.podeAcessar() && _scp.autor || ator();
        const { doc } = await gerarPdfScp(u, base, opcoes, cfg, usr, opcoes.cliente.trim(), opcoes.tel.trim());
        const proposta = scpProposta(u, base, opcoes, cfg, usr);
        const cr = await registrarScp(proposta); // Histórico + CRM compartilham o mesmo identificador
        const base64 = doc.output('datauristring').split(',')[1];
        const link = await STORE.enviarPropostaPdf(base64, { unidade: u.unidade, valor: proposta.neg, area: u.area || 0, andar: u.andar, cliente: proposta.cliente, corretor: usr.nome, corretorTel: usr.telefone, empresa: usr.empresa, propostaId: proposta.id, leadId: (cr && cr.id) || '' });
        const saud = opcoes.cliente.trim() ? `Olá ${opcoes.cliente.trim()}! 😊 ` : '';
        const msg = saud + scpMsgTexto(u.unidade, base, opcoes, cfg) + '\nVálida até '+fmtData(proposta.resumoEnvio.validade)+ `\n\n📄 Abra a proposta completa aqui: ${link}` + (usr.nome ? `\n\nQualquer dúvida, estou à disposição!\n${usr.nome}${usr.telefone ? ' — ' + usr.telefone : ''}` : '');
        const url = 'https://wa.me/' + telWa(opcoes.tel) + '?text=' + encodeURIComponent(msg);
        if (win) win.location.href = url; else window.open(url, '_blank');
        toast('WhatsApp aberto' + (cr && cr.acao === 'novo' ? ' · cliente salvo no CRM 👥' : '') + ' ✓');
      } catch (e) { if (win) win.close(); toast('Erro: ' + e.message, true); }
      finally { btn.disabled = false; btn.textContent = t; }
    };
  }

  // ===== RETORNO — rentabilidade da unidade = ALUGUEL + VALORIZAÇÃO (SÓ adm/Domo, interna; fora do fluxo do corretor) =====
  let _ret = { unidadeId: '', alug: 3000, custos: 20, valorizAA: 10, mesesEntrega: 30, cdi: 10.5 };
  try { const s = JSON.parse(localStorage.getItem('dv_ret2') || 'null'); if (s && typeof s === 'object') _ret = { ..._ret, ...s }; } catch (e) { /* defaults */ }
  function retSave() { try { localStorage.setItem('dv_ret2', JSON.stringify({ alug: _ret.alug, custos: _ret.custos, valorizAA: _ret.valorizAA, mesesEntrega: _ret.mesesEntrega, cdi: _ret.cdi })); } catch (e) { /* ignora */ } }
  function retCalc(valor) {
    const alugMes = parseFloat(_ret.alug) || 0;                         // aluguel base R$/mês (fixo, editável)
    const alugAno = alugMes * 12;
    const yBruto = valor ? alugAno / valor : 0;
    const rendaLiqAno = alugAno * (1 - (parseFloat(_ret.custos) || 0) / 100);
    const yLiq = valor ? rendaLiqAno / valor : 0;                       // rentabilidade da LOCAÇÃO (líquida) a.a.
    const valorizAA = (parseFloat(_ret.valorizAA) || 0) / 100;          // valorização do imóvel a.a.
    const valorizAno = valor * valorizAA;
    const rentTotal = yLiq + valorizAA;                                 // RENTABILIDADE TOTAL = aluguel + valorização
    const ganho1ano = rendaLiqAno + valorizAno;
    // projeção até a entrega (juros compostos sobre a taxa a.a.)
    const meses = Math.max(0, parseFloat(_ret.mesesEntrega) || 0);
    const anos = meses / 12;
    const valorEntrega = valor * Math.pow(1 + valorizAA, anos);
    const valorizPeriodo = valorEntrega - valor;
    const valorizPeriodoPct = valor ? valorizPeriodo / valor : 0;
    // payback: só o aluguel (caixa) vs aluguel + valorização (papel, só realiza na venda)
    const paybackAlug = rendaLiqAno ? valor / rendaLiqAno : 0;
    const paybackTotal = (rendaLiqAno + valorizAno) ? valor / (rendaLiqAno + valorizAno) : 0;
    return { alugMes, alugAno, yBruto, rendaLiqAno, yLiq, valorizAA, valorizAno, rentTotal, ganho1ano,
      meses, anos, valorEntrega, valorizPeriodo, valorizPeriodoPct, paybackAlug, paybackTotal };
  }
  const pctBR = (frac, casas = 1) => (frac * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%';
  function retResumoHTML(valor) {
    if (!valor) return '<div class="nota">Escolha a unidade para calcular o retorno.</div>';
    const r = retCalc(valor);
    const cdi = parseFloat(_ret.cdi) || 0;
    const pp = r.rentTotal * 100 - cdi; // rentabilidade total (aluguel + valorização) vs CDI
    const destaque = `<div class="scp-destaque"><span>RENTABILIDADE TOTAL ESTIMADA · a.a.</span><b>${pctBR(r.rentTotal)}</b></div>`;
    const L = [
      `<div><span>= aluguel + valorização</span><b>${pctBR(r.yLiq)} + ${pctBR(r.valorizAA)}</b></div>`,
      `<div><span>Valor da unidade</span><b>${fmt(valor)}</b></div>`,
      `<div><span>Aluguel</span><b>${fmt(r.alugMes)}/mês</b></div>`,
      `<div><span>Renda de aluguel (líquida/ano)</span><b>${fmt(r.rendaLiqAno)}</b></div>`,
      `<div><span>Valorização do imóvel/ano</span><b>+ ${fmt(r.valorizAno)}</b></div>`,
      `<div><span>Ganho no 1º ano (aluguel + valorização)</span><b>${fmt(r.ganho1ano)}</b></div>`,
      `<div><span>Rentabilidade total vs CDI</span><b class="${pp < 0 ? 'txt-desc' : ''}">${pp >= 0 ? '+' : ''}${pp.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} p.p.</b></div>`,
    ];
    return destaque + `<div class="linhas uni-plano">${L.join('')}</div><div class="nota">Rentabilidade = renda de aluguel + valorização do imóvel. Estimativa interna, premissas editáveis acima; custos (${(parseFloat(_ret.custos) || 0).toLocaleString('pt-BR')}% do aluguel) já descontados.</div>`;
  }
  // quanto o imóvel vale PRONTO (projeção até a entrega) — o valor é editável e a taxa a.a. se ajusta sozinha
  function retValorizHTML(valor) {
    if (!valor) return '<div class="nota">Escolha a unidade acima.</div>';
    const r = retCalc(valor);
    const destaque = `<div class="scp-destaque"><span>VALOR ESTIMADO QUANDO PRONTO</span><b>${fmt(r.valorEntrega)}</b></div>`;
    const L = [
      `<div><span>Valor hoje (tabela)</span><b>${fmt(valor)}</b></div>`,
      `<div><span>Valorização no período (${r.meses.toLocaleString('pt-BR')} meses)</span><b>+ ${fmt(r.valorizPeriodo)} · ${pctBR(r.valorizPeriodoPct)}</b></div>`,
      `<div><span>Equivale a</span><b>${pctBR(r.valorizAA)} a.a.</b></div>`,
    ];
    return destaque + `<div class="linhas uni-plano">${L.join('')}</div><div class="nota">Edite o <b>valor quando pronto</b> acima para fixar quanto ele vai valer — a taxa anual se recalcula sozinha. Ou mexa na taxa (% a.a.) que o valor se ajusta.</div>`;
  }
  function retPaybackHTML(valor) {
    if (!valor) return '<div class="nota">Escolha a unidade acima.</div>';
    const r = retCalc(valor);
    const anosTxt = (x) => (x && isFinite(x) ? x.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' anos' : '—');
    const L = [
      `<div><span>Só com o aluguel (renda líquida)</span><b>${anosTxt(r.paybackAlug)}</b></div>`,
      `<div><span>Com aluguel + valorização</span><b>${anosTxt(r.paybackTotal)}</b></div>`,
      `<div><span>Renda de aluguel por ano</span><b>${fmt(r.rendaLiqAno)}</b></div>`,
      `<div><span>Valorização por ano</span><b>+ ${fmt(r.valorizAno)}</b></div>`,
    ];
    return `<div class="linhas uni-plano">${L.join('')}</div><div class="nota">O aluguel é caixa que entra todo mês; a valorização só vira dinheiro na venda — por isso os dois prazos separados.</div>`;
  }
  function vRetorno() {
    const cfg = STORE.getCfg() || {};
    const uns = STORE.getUnidades().slice().sort((a, b) => String(a.unidade).padStart(5, '0') < String(b.unidade).padStart(5, '0') ? -1 : 1).filter((x) => x.precoBase);
    const u = _ret.unidadeId ? STORE.unidadePorId(_ret.unidadeId) : null;
    const valor = u ? valorNegociadoTabela(u, cfg) : 0;
    app().innerHTML = `
      <div class="sim">
        <a class="volta" href="#/home">← espelho</a>
        <div class="painel">
          <h2 class="dv-unit-title">${uiIcon('chart')}Retorno do investimento <span class="nota" style="font-weight:400">— análise interna (adm / Domo)</span></h2>
          <div class="form">
            <label>Unidade
              <select id="ret-unidade">
                <option value="">— escolha a unidade —</option>
                ${uns.map((x) => `<option value="${esc(x.id)}" ${x.id === _ret.unidadeId ? 'selected' : ''}>${esc(x.unidade)} · ${x.andar === 0 ? 'Térreo' : x.andar + 'º'} · ${x.area ? x.area.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) + ' m²' : ''} · ${fmt(valorNegociadoTabela(x, cfg))}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="form form-cfg ret-params">
            <label>Aluguel (R$/mês)<input id="ret-alug" type="number" step="50" inputmode="decimal" value="${esc(String(_ret.alug))}"></label>
            <label>Custos (% do aluguel)<input id="ret-custos" type="number" step="1" value="${esc(String(_ret.custos))}"><span class="nota">IPTU, adm, vacância</span></label>
            <label>Valorização (% a.a.)<input id="ret-valoriz" type="number" step="0.5" value="${esc(String(Math.round((parseFloat(_ret.valorizAA) || 0) * 10) / 10))}"></label>
            <label>Prazo até a entrega (meses)<input id="ret-meses" type="number" step="1" value="${esc(String(_ret.mesesEntrega))}"></label>
            <label>CDI (% a.a.)<input id="ret-cdi" type="number" step="0.1" value="${esc(String(_ret.cdi))}"></label>
          </div>
          <div class="scp-res" id="ret-res">${retResumoHTML(valor)}</div>

          <h3>Valorização — quanto vai valer pronto</h3>
          <div class="form form-cfg">
            <label>Valor quando pronto (R$)<input id="ret-ventrega" type="number" step="1000" inputmode="decimal" value="${valor ? Math.round(retCalc(valor).valorEntrega) : ''}"><span class="nota">edite para fixar o valor final</span></label>
          </div>
          <div class="scp-res" id="ret-val">${retValorizHTML(valor)}</div>

          <h3>Payback</h3>
          <div class="scp-res" id="ret-pay">${retPaybackHTML(valor)}</div>
        </div>
      </div>`;
    const valAtual = () => { const uu = _ret.unidadeId ? STORE.unidadePorId(_ret.unidadeId) : null; return uu ? valorNegociadoTabela(uu, cfg) : 0; };
    // repinta os 3 blocos; syncV=true também atualiza o campo "valor quando pronto" (não fazer isso enquanto ele é digitado)
    const reRender = (syncV) => {
      const v = valAtual();
      const a = $('#ret-res'); if (a) a.innerHTML = retResumoHTML(v);
      const b = $('#ret-val'); if (b) b.innerHTML = retValorizHTML(v);
      const c = $('#ret-pay'); if (c) c.innerHTML = retPaybackHTML(v);
      if (syncV) { const i = $('#ret-ventrega'); if (i) i.value = v ? Math.round(retCalc(v).valorEntrega) : ''; }
    };
    $('#ret-unidade').onchange = (e) => { _ret.unidadeId = e.target.value; vRetorno(); };
    const bind = (sel, campo) => { const el = $(sel); if (el) el.oninput = (e) => { _ret[campo] = e.target.value; retSave(); reRender(true); }; };
    bind('#ret-alug', 'alug'); bind('#ret-custos', 'custos'); bind('#ret-valoriz', 'valorizAA');
    bind('#ret-meses', 'mesesEntrega'); bind('#ret-cdi', 'cdi');
    // digitar o VALOR quando pronto → recalcula a taxa a.a. equivalente (caminho inverso)
    $('#ret-ventrega').oninput = (e) => {
      const v = valAtual(); const alvo = parseFloat(e.target.value) || 0;
      const meses = Math.max(1, parseFloat(_ret.mesesEntrega) || 1);
      if (v > 0 && alvo > 0) {
        // guarda a taxa com precisão TOTAL (p/ o valor projetado bater exatamente com o digitado)
        // e mostra arredondada no campo de %, que é só exibição
        _ret.valorizAA = (Math.pow(alvo / v, 12 / meses) - 1) * 100;
        const iv = $('#ret-valoriz'); if (iv) iv.value = Math.round(_ret.valorizAA * 10) / 10;
        retSave();
      }
      reRender(false); // não mexe no campo que está sendo digitado
    };
  }

  async function abrirRecursos(grupo, abrir) {
    const rota = location.hash;
    if (!window.DiamondAssets) return abrir();
    const alvo = grupo === 'painel' ? document.querySelector('#aba-corpo') || app() : app();
    const aviso = document.createElement('p');
    aviso.setAttribute('role','status');
    aviso.textContent = 'Carregando…';
    alvo.appendChild(aviso);
    try {
      await window.DiamondAssets.grupo(grupo);
      if (location.hash === rota && aviso.isConnected) { aviso.remove(); await abrir(); }
    } catch (err) {
      if (location.hash !== rota || !alvo.isConnected) return;
      aviso.remove();
      const retry = document.createElement('button');
      retry.textContent = 'Tentar novamente';
      retry.onclick = render;
      alvo.replaceChildren(document.createTextNode(err.message + ' '), retry);
    }
  }

  function render() {
    _painelEquipe = false; // qualquer render de rota sai do painel de equipe (fora de rota)
    _sujo = false; // navegação explícita = a pessoa saiu da edição
    document.body.classList.remove('tema-predio','gestao-print-mode');
    const _fab = $('#fab-domo'); if (_fab) _fab.remove(); // só reaparece nas telas do "site" (espelho/unidade)
    renderTopo();
    const h = location.hash || '#/home';
    document.body.classList.toggle('diamond-ui',h !== '#/login');
    if (!STORE.getUser() && h !== '#/login') { location.hash = '#/login'; return; }
    if (h === '#/login') { $('#topo').innerHTML = ''; vLogin(); return; }
    const _u = STORE.getUser();
    // CLIENTE: só enxerga a tabela e (se liberado) a apresentação — qualquer outra rota cai na tabela
    if (_u && _u.papel === 'cliente') {
      if (h === '#/predio' && cliCfg().predio) { vPredio(); return; }
      if (h !== '#/home') { location.hash = '#/home'; return; } // normaliza a URL (o hashchange repinta)
      vHome(); return;
    }
    if (_u && _u.papel !== 'admin') {
      // login único de corretor: entrou mas ainda não clicou no nome → seletor geral
      if (_u._universal && !(_u.corretorAtivo && _u.corretorAtivo.nome)) { vEscolherCorretorUniversal(); return; }
      // master de 1º acesso: explica as 2 senhas e cria a da equipe antes de qualquer coisa
      if (_u.ehMaster && !_u.temSenhaEquipe && !STORE.ehCoordenador?.()) { vPrimeiroAcessoMaster(); return; }
      const _cors = (_u.corretores || []).filter((c) => (c.nome || '').trim());
      if (_u.ehMaster) {
        // entrou com a senha do master → ele É o 1º corretor (responsável); não passa pelo seletor
        if (!(_u.corretorAtivo && _u.corretorAtivo.nome)) {
          // ...MAS se ele clicou em "trocar", quem manda é a escolha dele.
          if (_trocaPedida) { vEscolherCorretor(); return; }
          if (_cors[0]) { STORE.setCorretorAtivo(_cors[0].nome, _cors[0].telefone); renderTopo(); } // repinta: o topo já tinha sido desenhado sem o corretor
        }
      } else if (_cors.length > 1 && !(_u.corretorAtivo && _u.corretorAtivo.nome)) {
        vEscolherCorretor(); return; // equipe: escolhe quem está acessando (entre os NÃO-master)
      }
    }
    if (h.split('?')[0] === '#/comercial') {
      if (!window.ComercialStore?.podeAcessar()) { app().replaceChildren(); location.hash = '#/home'; return; }
      app().replaceChildren();
      abrirRecursos('comercial', () => window.DiamondComercial.render(app(), toast));
      return;
    }
    if (h === '#/predio') { vPredio(); return; }
    if (h.split('?')[0] === '#/clientes') { vClientes(); return; }
    const registro = h.match(/^#\/(proposta|cliente|conexoes)\/([^?]+)(?:\?.*)?$/);
    if (registro) {
      let id; try { id = decodeURIComponent(registro[2]); } catch (_) { app().innerHTML = '<p class="vazio">Endereço inválido.</p>'; return; }
      if (registro[1] === 'proposta') vProposta(id);
      else if (registro[1] === 'cliente') vCliente(id);
      else vConexoesUnidade(id);
      return;
    }
    if (h === '#/scp') { if (ehLoginDomo()) vScp(); else location.hash = '#/home'; return; } // SCP: só o cadastro da Domo
    if (h === '#/retorno') { if (STORE.isAdmin() || ehLoginDomo()) vRetorno(); else location.hash = '#/home'; return; } // Retorno: análise interna adm/Domo
    if (h === '#/historico') { vHistoricoEquipe(); return; }
    const mSim = h.match(/^#\/sim\/([^?]+)(?:\?(.*))?$/);
    if (mSim) {
      const uid = decodeURIComponent(mSim[1]);
      const params = new URLSearchParams(mSim[2] || '');
      if (params.get('p')) { vProposta(params.get('p')); return; }
      if (podeSimularCompleto()) vSim(uid, params.get('editar'));
      else vUnidade(uid); // corretor: tela estática (sem cálculo de venda)
      return;
    }
    const mAdm = h.match(/^#\/admin\/(\w+)/);
    if (mAdm) { vAdmin(mAdm[1]); return; }
    vHome();
  }

  // A mudança de disponibilidade tem prioridade sobre foco, edição e diálogos.
  function bloquearSimuladorIndisponivel() {
    if (STORE.isAdmin() || STORE.ehCoordenador?.()) return false;
    const rota = location.hash.match(/^#\/sim\/([^?]+)/);
    if (!rota) return false;
    let id; try { id = decodeURIComponent(rota[1]); } catch (_) { return false; }
    if (STORE.disponibilidadeConfirmada?.() === false) {
      sim=null;_sujo=false;
      document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
      app().innerHTML='<div class="vazio" role="status">Conferindo disponibilidade… <span>Aguarde a confirmação da conexão.</span></div>';
      return true;
    }
    const unidade = STORE.unidadePorId(id);
    if (!unidade || unidade.status === 'Disponível') return false;
    sim = null;
    delete _uniDraft[id];
    _sujo = false;
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    app().innerHTML = '<div class="vazio" role="alert">Unidade indisponível. <a href="#/home">voltar ao espelho</a></div>';
    return true;
  }

  window.addEventListener('hashchange', () => { sim=null; render(); window.scrollTo(0, 0); });
  window.addEventListener('diamond:acesso-comercial', () => {
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    sim = null;
    _uniDraft = {};
    _simCorretorKey = '';
    _crm = { resumo: '', lista: '', admin: false, filtro: null };
    app().replaceChildren();
    render();
  });
  document.addEventListener('click', (e) => {
    if (!_sujo || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (!a || a.target === '_blank' || a.matches('.admin .aba, .admin .volta') || a.getAttribute('href') === location.hash) return;
    if (!confirm('Há alterações não salvas. Sair sem salvar?')) e.preventDefault();
  });
  window.addEventListener('beforeunload', (e) => { if (_sujo) { e.preventDefault(); e.returnValue = ''; } }); // fechar/recarregar com edição pendente
  STORE.on('sync', atualizaSync);
  STORE.on('sync',()=>{if(bloquearSimuladorIndisponivel())return;if(location.hash.startsWith('#/sim/'))sim?.atualizarSalvamento?.();});
  // leads mudaram (pull/sync trouxe novidade) → repinta só a lista do CRM, sem re-render da rota
  STORE.on('dados', (d) => { if (d && d.tipo === 'leads' && !_sujo && _crm.lista && $(_crm.lista)) crmPinta(); });
  STORE.iniciar(() => {
    if (bloquearSimuladorIndisponivel()) return;
    const h = location.hash;
    if (_sujo || $('#rede-comercial form')) return; // há edição não salva na tela (ex.: vendedor/preço escolhidos, card do CRM em digitação) — não re-renderiza
    if ((h.startsWith('#/comercial') && window.ComercialStore?.podeAcessar()) || h.startsWith('#/admin/painel') || document.querySelector('dialog[open]')) return;
    if (_painelEquipe || (h.startsWith('#/sim/') && $('#s-cliente')) || document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return; // não destruir digitação; permite carregar uma proposta aberta antes dos dados
    render();
  });
  render();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
