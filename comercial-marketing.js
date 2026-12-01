// Catálogo da Central do Léo, agrupado pelos seis provedores do painel DOMO.
(function (w) {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const id = () => crypto.randomUUID();
  const opcao = (v, nome, atual) => '<option value="'+esc(v)+'"'+(v===atual?' selected':'')+'>'+esc(nome)+'</option>';
  const campo = (nome, controle) => '<label>'+esc(nome)+controle+'</label>';
  const texto = (k,v='',obrig=false) => '<input name="'+k+'" value="'+esc(v)+'" maxlength="250"'+(obrig?' required':'')+'>';
  const data = (k,v='') => '<input type="date" name="'+k+'" value="'+esc(v)+'" required>';
  const dia = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const instante = s => typeof s==='string' && Number.isFinite(Date.parse(s)) ? new Date(s).toISOString() : null;
  const dataPt = s => dia(s)?s.split('-').reverse().join('/'):'—';
  const fontes = {ga4:'Site · Google Analytics 4', search:'Busca · Google Search Console', perfil:'Perfil da Empresa no Google', instagram:'Instagram Insights', google_ads:'Google Ads', meta_ads:'Meta Ads'};
  const estados={ok:'Disponível',parcial:'Parcial',pendente:'Pendente',reconectar:'Reconexão necessária',sem_permissao:'Acesso pendente',erro:'Falha na coleta',aguardando_provedor:'Aguardando provedor',vinculo_divergente:'Conferir vínculo da empresa'};
  const catalogo = {
    ga4:'usuarios novos_usuarios sessoes sessoes_engajadas taxa_engajamento tempo_engajamento visualizacoes eventos eventos_chave cliques_whatsapp formularios',
    search:'cliques impressoes ctr posicao', perfil:'impressoes_busca impressoes_maps cliques_site ligacoes rotas conversas reservas',
    instagram:'alcance visualizacoes visitas_perfil interacoes curtidas comentarios compartilhamentos salvos toques_links seguidores novos_seguidores deixaram_seguir',
    google_ads:'gasto impressoes cliques ctr cpc conversoes custo_conversao', meta_ads:'gasto alcance impressoes frequencia cliques ctr cpc cpm leads custo_lead conversas'
  };
  const nomes = {usuarios:'Usuários ativos',novos_usuarios:'Novos usuários',sessoes:'Sessões',sessoes_engajadas:'Sessões engajadas',taxa_engajamento:'Taxa de engajamento',tempo_engajamento:'Engajamento em segundos',visualizacoes:'Visualizações',eventos_chave:'Eventos-chave',cliques_whatsapp:'Cliques no WhatsApp',formularios:'Formulários',impressoes:'Impressões',posicao:'Posição média',impressoes_busca:'Impressões na busca',impressoes_maps:'Impressões no Maps',ligacoes:'Ligações',visitas_perfil:'Visitas ao perfil',interacoes:'Interações',comentarios:'Comentários',toques_links:'Toques no link',conversoes:'Conversões',custo_conversao:'Custo por conversão',frequencia:'Frequência',custo_lead:'Custo por lead',ctr:'CTR',cpc:'CPC',cpm:'CPM'};
  const nome = k => nomes[k] || (k[0].toUpperCase()+k.slice(1)).replaceAll('_',' ');
  const chaves = f => catalogo[f].split(' ');
  const taxas = ['ctr','taxa_engajamento'];
  const dinheiro = ['gasto','cpc','cpm','custo_lead','custo_conversao'];
  const normalizar = s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const aliases = {usuarios:['Usuários','Visitantes ativos'],novos_usuarios:['Novos visitantes'],sessoes:['Sessões do site'],tempo_engajamento:['Tempo de engajamento por sessão'],visualizacoes:['Páginas vistas'],eventos_chave:['Eventos principais'],formularios:['Formulários enviados'],impressoes_busca:['Exibições na Busca'],impressoes_maps:['Exibições no Maps'],cliques_site:['Cliques no site'],ligacoes:['Cliques para ligar'],rotas:['Pedidos de rota'],conversas:['Conversas informadas','Conversas iniciadas'],reservas:['Reservas informadas'],alcance:['Contas alcançadas'],salvos:['Salvamentos'],toques_links:['Toques nos links'],seguidores:['Seguidores ao fim do período'],deixaram_seguir:['Deixaram de seguir'],cliques:['Cliques orgânicos','Cliques no link'],gasto:['Investimento','Valor usado','Custo'],ctr:['Taxa de cliques','CTR do link'],cpc:['Custo por clique','CPC médio'],cpm:['Custo por mil impressões'],custo_lead:['CPL'],visitas_perfil:['Visitas do perfil']};
  const nomesResumo={ga4:'Site',search:'Busca Google',perfil:'Perfil da Empresa',instagram:'Instagram',google_ads:'Google Ads',meta_ads:'Meta Ads'};
  function colar(f,texto) {
    const mapa=new Map(chaves(f).flatMap(k=>[k,nome(k),...(aliases[k]||[])].map(s=>[normalizar(s),k])));
    let trecho=String(texto||'').trim(),periodo=null;
    const marca=trecho.match(/^Marketing\s*·\s*([^\n\r]+)/i);
    if(marca){
      if(normalizar(marca[1])!=='domo')throw Error('Selecione a empresa Domo no resumo do Gestão Léo.');
      const blocos=trecho.split(/\r?\n\s*\r?\n/);
      trecho=blocos.find(b=>normalizar(b.split(/\s+—\s+/)[0])===normalizar(nomesResumo[f]));
      if(!trecho)throw Error('A fonte escolhida não consta no resumo Domo.');
      const datas=trecho.match(/Período:\s*(\d{2}\/\d{2}\/\d{4}) a (\d{2}\/\d{2}\/\d{4})/i);
      if(!datas)throw Error('A fonte no resumo está sem período confirmado.');
      const [inicio,fim]=datas.slice(1).map(s=>s.split('/').reverse().join('-'));
      if(!dia(inicio)||!dia(fim)||inicio>fim)throw Error('Confira as datas da fonte no resumo.');
      periodo={inicio,fim};
      trecho=trecho.slice(datas.index+datas[0].length).trim();
    }
    const valores={}, moedas=new Set(), linhas=trecho.split(/\r?\n|;\s*(?=[\p{L}])/u).map(l=>l.trim()).filter(Boolean);
    let ignoradas=0;
    for(let i=0;i<linhas.length;i++){
      const partes=linhas[i].split(/\t+|\s*:\s*|\s*;\s*/);
      let k=mapa.get(normalizar(partes[0])),bruto=partes[1];
      if(k && bruto===undefined && linhas[i+1] && !mapa.has(normalizar(linhas[i+1])))bruto=linhas[++i];
      if(!k || bruto===undefined){ignoradas++;continue;}
      if(Object.hasOwn(valores,k))throw Error('Indicador repetido: '+nome(k)+'.');
      if(/^(—|–|-|n\/?d|pendente|sem dados)$/i.test(bruto)){valores[k]='';continue;}
      const moeda=bruto.match(/^\s*(R\$|US\$|BRL|USD|EUR|€)\s*/i);
      if(moeda && !dinheiro.includes(k))throw Error('Confira a moeda em '+nome(k)+'.');
      if(moeda)moedas.add(({'R$':'BRL','US$':'USD','€':'EUR'})[moeda[1].toUpperCase()]||moeda[1].toUpperCase());
      bruto=bruto.replace(/^\s*(R\$|US\$|BRL|USD|EUR|€)\s*/i,'').trim();
      if(dinheiro.includes(k))bruto=bruto.replace(/\s+\(moeda não informada\)$/i,'');
      if(k==='tempo_engajamento')bruto=bruto.replace(/\s+s$/i,'');
      if(bruto.endsWith('%')){
        if(!taxas.includes(k))throw Error('Percentual inesperado em '+nome(k)+'.');
        bruto=bruto.slice(0,-1).trim();
      }
      if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(bruto))throw Error('Confira o valor de '+nome(k)+' no formato brasileiro.');
      const n=Number(bruto.replaceAll('.','').replace(',','.'));
      if(!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER)throw Error('Valor fora do intervalo em '+nome(k)+'.');
      valores[k]=String(n);
    }
    if(!Object.keys(valores).length)throw Error('Confira a fonte e cole o nome do indicador com o valor ao lado ou na próxima linha.');
    if(moedas.size>1)throw Error('Use uma única moeda em cada lançamento.');
    return {valores,moeda:[...moedas][0]||'',ignoradas,periodo};
  }
  function limpar(f,entrada) {
    if(!Object.hasOwn(fontes,f)) throw Error('Fonte inválida.');
    const m={};
    for(const k of chaves(f)) {
      const n=entrada?.[k];
      if(n==null || n==='') m[k]=null;
      else if(typeof n==='number' && Number.isFinite(n) && n>=0) m[k]=n;
      else throw Error('Valor inválido em '+nome(k)+'.');
    }
    const razao=(a,b)=>m[a]!=null && m[b]>0 ? m[a]/m[b] : null;
    if(f==='ga4') m.taxa_engajamento ??= razao('sessoes_engajadas','sessoes');
    if(f==='meta_ads') {
      m.frequencia ??= razao('impressoes','alcance');
      const custoMil=razao('gasto','impressoes');
      if(custoMil!=null)m.cpm ??= custoMil*1000;
    }
    if(['google_ads','meta_ads','search'].includes(f)) m.ctr ??= razao('cliques','impressoes');
    if(f.endsWith('_ads')) {
      m.cpc ??= razao('gasto','cliques');
      if(f==='google_ads') m.custo_conversao ??= razao('gasto','conversoes');
      else m.custo_lead ??= razao('gasto','leads');
    }
    return m;
  }
  function projetar(raw) {
    if((raw?.empresa?.id??raw?.empresa)!=='domo' || !Array.isArray(raw.detalhe?.fontes)) throw Error('Use uma projeção do painel da empresa Domo com suas fontes e períodos.');
    const saida=[];
    for(const f of raw.detalhe.fontes){
      if(!Object.hasOwn(fontes,f?.id))continue;
      if(!Array.isArray(f.periodos))continue;
      const dataFonte=instante(f.coletadoEm);
      const estado=Object.hasOwn(estados,f.estado)?f.estado:null;
      if(estado)saida.push({tipo:'metrica',id:'fonte_domo_'+f.id,fonte:f.id,escopo:'Domo',metodo:'Gestão Léo',semPeriodo:true,estado,coletadoEm:dataFonte,exportadoEm:instante(raw.lidoEm)||dataFonte});
      if(estado && !['ok','parcial'].includes(estado))continue;
      for(const p of f.periodos) {
        if(!dia(p.inicio)||!dia(p.fim)||p.inicio>p.fim) throw Error('Período inválido no arquivo.');
        const metricas=limpar(f.id,p.metricas);
        saida.push({tipo:'metrica',id:['mat','domo',f.id,p.inicio,p.fim].join('_'),fonte:f.id,escopo:'Domo',inicio:p.inicio,fim:p.fim,metricas,moeda:/^[A-Z]{3}$/.test(f.moeda)?f.moeda:null,coletadoEm:dataFonte,metodo:'Gestão Léo',completo:p.completo===true,estado});
      }
    }
    if(!saida.length || saida.filter(p=>!p.semPeriodo).length>100 || new Set(saida.map(p=>p.id)).size!==saida.length)throw Error('Confira as fontes e os períodos do arquivo. Use até 100 períodos únicos.');
    return saida;
  }
  function mostrarValor(k,v,moeda){
    if(typeof v==='string'&&/^\d+(?:[.,]\d+)?$/.test(v))v=Number(v.replace(',','.'));
    if(typeof v!=='number'||!Number.isFinite(v)||v<0)return 'Pendente';
    if(dinheiro.includes(k))return /^[A-Z]{3}$/.test(moeda)?v.toLocaleString('pt-BR',{style:'currency',currency:moeda}):v.toLocaleString('pt-BR')+' · moeda pendente';
    if(taxas.includes(k))return v.toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:2});
    return v.toLocaleString('pt-BR',{maximumFractionDigits:2});
  }
  function pularImportacao(atual,novo) {
    if(!atual)return false;
    const chave=novo.semPeriodo?'exportadoEm':'coletadoEm';
    const salvo=instante(atual[chave])||instante(atual.coletadoEm), recebido=instante(novo[chave]);
    if(salvo && (!recebido || recebido<salvo))return true;
    if(salvo===recebido && atual.completo===true && novo.completo===false)return true;
    return Object.entries(novo).every(([k,v])=>k==='metricas'?
      Object.entries(v).every(([metrica,n])=>atual.metricas?.[metrica]===n):atual[k]===v);
  }
  function render(ctx) {
    const el=ctx.el, rs=ctx.registros||[], campanhas=rs.filter(r=>r.tipo==='campanha'), eventos=rs.filter(r=>r.tipo==='evento'), metricas=rs.filter(r=>r.tipo==='metrica'&&Object.hasOwn(fontes,r.fonte)&&(r.semPeriodo||(dia(r.inicio)&&dia(r.fim)&&r.inicio<=r.fim)));
    const store=w.ComercialStore;
    const icone=ctx.icone||(()=> '');
    const salvarRegistro=r=>store.salvar({...rs.find(x=>x.id===r.id),...r});
    function formularioCampanha(c={}) {
      return '<form class="dmd-prog-form" data-camp="'+esc(c.id||'')+'">'+
      campo('Nome da campanha',texto('titulo',c.titulo,true))+campo('Canal',texto('canal',c.canal,true))+campo('Objetivo',texto('objetivo',c.objetivo,true))+campo('Público',texto('publico',c.publico))+
      campo('Responsável',texto('responsavel',c.responsavel,true))+campo('Início',data('inicio',c.inicio))+campo('Fim',data('fim',c.fim))+
      campo('Investimento (R$)', '<input type="number" min="0" step=".01" name="investimento" value="'+esc(c.investimento)+'">')+
      campo('Evento relacionado','<select name="eventoId">'+opcao('','Sem evento',c.eventoId)+eventos.map(e=>opcao(e.id,e.titulo,c.eventoId)).join('')+'</select>')+
      campo('Resultado',texto('resultado',c.resultado))+'<button type="submit">'+icone('check',16)+'Salvar campanha</button></form>';
    }
    const lista = campanhas.map(c=>'<details class="dmd-prog-item"><summary>'+icone('megaphone',17)+esc(c.titulo)+' · '+esc(c.canal||'')+'</summary>'+formularioCampanha(c)+
      '<button type="button" data-resultados="'+esc(c.id)+'">'+icone('chart',16)+'Consultar resultados comerciais</button><div data-vinculos role="status"></div></details>').join('');
    el.innerHTML='<section class="dmd-prog"><h2>Campanhas</h2><details class="dmd-prog-campanha"><summary>'+icone('megaphone',18)+'Nova campanha</summary>'+formularioCampanha()+'</details>'+lista+
      '<h3>Resultados por canal</h3><div class="dmd-prog-filtros">'+campo('Fonte','<select data-fonte>'+Object.entries(fontes).map(([k,v])=>opcao(k,v)).join('')+'</select>')+campo('Período','<select data-periodo></select>')+'</div><div data-leitura></div>'+
      '<details class="dmd-prog-indicadores"><summary>'+icone('chart',18)+'Lançar indicadores</summary><form data-manual class="dmd-prog-form">'+campo('Escopo','<select name="escopo"><option>Diamond</option><option>Domo</option></select>')+campo('Início',data('inicio'))+campo('Fim',data('fim'))+campo('Moeda da fonte','<input name="moeda" placeholder="Ex.: BRL" maxlength="3" pattern="[A-Za-z]{3}">')+
      '<fieldset><legend>Colar indicadores da tela ou planilha</legend><p>No Gestão Léo, abra Marketing → Domo → Visão geral → Preparar análise para Aurora e copie o resumo. A fonte selecionada acima define os indicadores do lançamento.</p>'+campo('Indicador e valor','<textarea data-cola rows="3" maxlength="16000" placeholder="Cliques&#9;1.234"></textarea>')+'<button type="button" data-preencher>'+icone('pencil',16)+'Preencher para revisão</button><p data-cola-msg role="status"></p></fieldset>'+
      '<div class="dmd-prog-form" data-campos></div><button type="submit">'+icone('check',16)+'Salvar indicadores</button></form></details>'+
      '<details class="dmd-prog-importar"><summary>'+icone('upload',18)+'Importar resultado do Gestão Léo</summary><p>Selecione o JSON do painel Domo com fontes e períodos. Os números gerais da marca ficam identificados como Domo.</p><input type="file" accept=".json,application/json" aria-label="Arquivo JSON do Gestão Léo" data-import><div data-previa></div></details><p data-erro role="status"></p></section>';
    const qs=s=>el.querySelector(s), msg=s=>{qs('[data-erro]').textContent=s;};
    let comercial;
    async function resultados(botao) {
      botao.disabled=true;
      const destino=botao.parentElement.querySelector('[data-vinculos]');
      destino.textContent='Consultando clientes, envios e vendas…';
      try {
        comercial ||= Promise.all([ctx.carregarPropostas(),w.STORE.listEnvios(),w.STORE.api('reservasPainel',{operacao:'listar'})]);
        const [propostas,envios,painel]=await comercial;
        if(!Array.isArray(propostas)||!Array.isArray(envios)||!Array.isArray(painel.unidades))throw Error('O servidor retornou resultados incompletos.');
        if(!destino.isConnected || (ctx.ativo && !ctx.ativo()))return;
        const campanhaId=botao.dataset.resultados;
        const clientes=new Map(rs.filter(r=>r.tipo==='origem'&&r.leadId&&r.campanhaId===campanhaId).map(r=>[r.leadId,r]));
        const confirmados=w.DiamondRedeDomain.enviosConfirmados(rs,envios);
        const links=new Map(envios.filter(e=>e.propostaId&&e.id).map(e=>[e.propostaId,e.id]));
        const enviados=new Map(propostas.filter(p=>confirmados.has(p.id)&&(clientes.has(p.leadId)||p.campanhaId===campanhaId)).map(p=>[p.id,p]));
        const vendas=new Map(painel.unidades.filter(u=>u.status==='Vendido'&&clientes.has(u.clienteId)).map(u=>[u.id||u.unidade,u]));
        const link=(href,t)=>'<a href="'+esc(href)+'">'+esc(t)+'</a>';
        const grupo=(titulo,arr)=>'<h4>'+esc(titulo)+' · '+arr.length+'</h4>'+(arr.length?'<ul>'+arr.map(item=>'<li>'+item+'</li>').join('')+'</ul>':'');
        destino.innerHTML=grupo('Clientes vinculados',[...clientes].map(([id,r])=>link('#/cliente/'+encodeURIComponent(id),r.titulo||'Abrir cliente')))+
          grupo('Propostas enviadas',[...enviados.values()].map(p=>{const rotulo=[p.cliente,p.unidade&&'Unidade '+p.unidade].filter(Boolean).join(' · ')||'Proposta';return links.has(p.id)?link('#/admin/envios?envio='+encodeURIComponent(links.get(p.id)),rotulo):esc(rotulo);}))+
          grupo('Unidades vendidas',[...vendas.values()].map(u=>esc('Unidade '+u.unidade)))+
          '<a href="#/comercial?aba=origens">Vincular origem de cliente</a>';
      }catch(e){comercial=null;destino.textContent=e.message;}finally{botao.disabled=false;}
    }
    el.querySelectorAll('[data-resultados]').forEach(b=>b.onclick=()=>resultados(b));
    function ler(){
      const f=qs('[data-fonte]').value, p=metricas.find(x=>x.id===qs('[data-periodo]').value);
      const fonte=metricas.find(x=>x.fonte===f&&x.semPeriodo);
      const estado=fonte?'<p>Última situação importada da fonte Domo · '+esc(estados[fonte.estado]||'Pendente')+'</p>':'';
      qs('[data-leitura]').innerHTML=estado+(p?'<p>'+esc(p.metodo||'Método pendente')+' · '+esc(p.escopo||'Escopo pendente')+' · '+esc(estados[p.estado]||'Informado')+' · Última atualização '+esc(instante(p.coletadoEm)?new Date(p.coletadoEm).toLocaleString('pt-BR'):'pendente')+'</p><dl class="dmd-prog-kpis">'+chaves(f).map(k=>'<div><dt>'+esc(nome(k))+'</dt><dd>'+esc(mostrarValor(k,p.metricas?.[k],p.moeda))+'</dd></div>').join('')+'</dl>':'<p>Sem dados para esta fonte. Você pode lançar ou importar um período.</p>');
    }
    function trocar() {
      const f=qs('[data-fonte]').value;
      const periodos=metricas.filter(p=>p.fonte===f&&!p.semPeriodo).sort((a,b)=>b.fim.localeCompare(a.fim));
      qs('[data-periodo]').innerHTML=periodos.length?periodos.map(p=>opcao(p.id,p.escopo+' · '+dataPt(p.inicio)+' a '+dataPt(p.fim))).join(''):opcao('','Sem período');
      qs('[data-campos]').innerHTML=chaves(f).map(k=>campo(nome(k)+(taxas.includes(k)?' (%)':''),'<input type="number" min="0" step="any" name="'+k+'">')).join('');
      qs('[data-cola-msg]').textContent='';qs('[data-cola]').value='';
      qs('[data-manual]').elements.escopo.disabled=false;qs('[data-manual]').removeAttribute('data-resumo');
      ler();
    }
    qs('[data-fonte]').onchange=trocar;qs('[data-periodo]').onchange=ler;trocar();
    qs('[data-preencher]').onclick=()=>{
      const status=qs('[data-cola-msg]');
      try{
        const {valores,moeda,ignoradas,periodo}=colar(qs('[data-fonte]').value,qs('[data-cola]').value);
        const form=qs('[data-manual]');
        if(periodo){
          form.dataset.resumo='domo';form.elements.escopo.value='Domo';form.elements.escopo.disabled=true;
          form.elements.inicio.value=periodo.inicio;form.elements.fim.value=periodo.fim;form.elements.moeda.value=moeda;
          for(const k of chaves(qs('[data-fonte]').value))form.elements[k].value='';
        }
        for(const [k,v] of Object.entries(valores))form.elements[k].value=v;
        if(moeda)form.elements.moeda.value=moeda;
        status.textContent='Confira os '+Object.keys(valores).length+' indicadores preenchidos abaixo antes de salvar.'+(ignoradas?' Linhas sem indicador reconhecido: '+ignoradas+'.':'');
      }catch(err){status.textContent=err.message;}
    };
    el.querySelectorAll('form').forEach(form=>form.onsubmit=async e=>{
      e.preventDefault();const btn=form.querySelector('button[type=submit]');btn.disabled=true;
      try{
        const d=Object.fromEntries(new FormData(form)), f=qs('[data-fonte]').value;
        if(d.inicio>d.fim)throw Error('O fim deve ser igual ou posterior ao início.');
        if(form.hasAttribute('data-camp')) {
          await salvarRegistro({...d,tipo:'campanha',id:form.dataset.camp||id(),investimento:d.investimento===''?null:Number(d.investimento)});
        }else{
          const metricas=limpar(f,Object.fromEntries(chaves(f).map(k=>[k,d[k]===''?null:Number(d[k])/(taxas.includes(k)?100:1)])));
          if(!Object.values(metricas).some(n=>n!=null))throw Error('Preencha pelo menos um indicador.');
          const resumo=form.dataset.resumo==='domo',escopo=resumo?'Domo':d.escopo;
          await salvarRegistro({id:[resumo?'resumo':'manual',escopo,f,d.inicio,d.fim].join('_'),tipo:'metrica',fonte:f,inicio:d.inicio,fim:d.fim,escopo,metodo:resumo?'Resumo do Gestão Léo':'Lançamento manual',moeda:d.moeda.toUpperCase()||null,coletadoEm:new Date().toISOString(),metricas});
        }
        await ctx.recarregar();
      }catch(e){msg(e.message);}finally{btn.disabled=false;}
    });
    qs('[data-import]').onchange=async e=>{
      qs('[data-previa]').replaceChildren();
      try{
        const file=e.target.files?.[0];if(!file)return;
        if(file.size>4000000)throw Error('Selecione um JSON de até 4 MB.');
        const previsao=projetar(JSON.parse(await file.text())), botao=document.createElement('button');
        const n=previsao.filter(p=>!p.semPeriodo).length;
        botao.innerHTML=icone('upload',16)+(n?'Importar '+n+(n===1?' período':' períodos')+' Domo':'Importar situação das fontes');
        qs('[data-previa]').append(botao);
        let proximo=0, preservados=0;
        botao.onclick=async()=>{
          botao.disabled=true;
          try{
            const atuais=new Map((await store.listar('metrica')).map(p=>[p.id,p]));
            for(;proximo<previsao.length;proximo++){
              if(ctx.ativo && !ctx.ativo())return;
              const p=previsao[proximo], atual=atuais.get(p.id);
              if(pularImportacao(atual,p)){preservados++;continue;}
              await store.salvar({...atual,...p});
            }
            ctx.avisar?.('Importação concluída. Registros iguais ou mais recentes preservados: '+preservados+'.');
            await ctx.recarregar();
          }catch(err){msg(proximo+' de '+previsao.length+' registros confirmados. '+err.message);botao.textContent='Tentar os registros pendentes';botao.disabled=false;}
        };
      }catch(e){msg(e.message);}
    };
  }
  w.ComercialMarketing={render,projetar,limpar,fontes,mostrarValor,colar,pularImportacao};
})(globalThis);
