// QA local com dados sintéticos. Parâmetros: Playwright, PGlite e executável do Chrome.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {executarExperience} from '../supabase/functions/dmd-api/experience-api.mjs';

const {chromium} = await import(pathToFileURL(process.argv[2]).href);
const {PGlite} = await import(pathToFileURL(process.argv[3]).href);
const db = new PGlite();
const ler = nome => readFile(new URL('../'+nome,import.meta.url),'utf8');
const getStore = store => ({
  listJSON:async ()=>(await db.query('select valor from public.dmd_kv where store=$1',[store])).rows,
  get:async id=>(await db.query('select valor from public.dmd_kv where store=$1 and key=$2',[store,id])).rows[0]?.valor
});
const sb = {rpc: async (_rpc,p) => {
  try {
    await db.query('select public.dmd_experience_confirmar($1,$2,$3::jsonb,$4,$5::jsonb)',[p.p_id,p.p_revisao,JSON.stringify(p.p_estado),p.p_evento_id,p.p_evento && JSON.stringify(p.p_evento)]);
    return {error:null};
  } catch (error) {return {error};}
}};
async function salvarRegistro(registro) {
  await db.query("insert into public.dmd_kv(store,key,valor) values ('comercial',$1,$2::jsonb) on conflict (store,key) do update set valor=excluded.valor",[registro.id,JSON.stringify(registro)]);
  return {registro};
}
let browser;
try {
  await db.exec('create role anon; create role authenticated; create role service_role; create table public.dmd_kv(store text,key text,valor jsonb,atualizado_em timestamptz,primary key(store,key));');
  await db.exec(await ler('supabase/migrations/20261201210000_domo_experience.sql'));
  await salvarRegistro({id:'teste-cafe',tipo:'evento',titulo:'Café de teste',categoria:'Café',estado:'Realizado',data:'2026-05-10',realizadoEm:'2026-05-10',participantes:['teste-a']});
  await salvarRegistro({id:'medicao-antiga',tipo:'metrica',fonte:'ga4',fim:null});
  let simularPerdaDeResposta=true,confirmacoesDoPeriodo=0;
  const usuario={usuario:'domo',papel:'equipe',senhaHash:'apenas-fixture'};
  browser=await chromium.launch({executablePath:process.argv[4]||undefined,headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  page.setDefaultTimeout(6000);
  const erros=[];
  page.on('pageerror',e=>erros.push(e.message));
  await page.route('**/*',r=>r.request().url()==='https://diamond.test/'?r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Diamond sintético</title><body><nav><button data-tab="Marketing">Marketing</button><button data-tab="Experience">Experience</button></nav><main></main></body></html>'}):r.abort());
  await page.exposeFunction('fixtureApi',async (action,body)=>{
    if(action==='reservasPainel')return {unidades:[{id:'u-teste',unidade:'X',status:'Vendido',clienteId:'lead-teste'}]};
    if(action==='gestaoComercial'){
      if(body.operacao==='listar')return {registros:(await getStore('comercial').listJSON()).map(r=>r.valor)};
      if(body.operacao==='salvar'){
        const r=await salvarRegistro(body.registro);
        if(r.registro.id==='mat_domo_search_2026-05-01_2026-05-10'){
          confirmacoesDoPeriodo++;
          if(simularPerdaDeResposta){simularPerdaDeResposta=false;throw Error('Resposta interrompida após persistência.');}
        }
        return r;
      }
    }
    if(action==='experience'){
      const res=await executarExperience(body,usuario,{getStore,sb,now:new Date('2026-05-15T16:00:00Z')});
      if(res.status!==200)throw Error(res.data.erro);
      return res.data;
    }
    throw Error('Operação desconhecida na fixture.');
  });
  await page.goto('https://diamond.test/');
  await page.evaluate(u=>{window.STORE={getUser:()=>u,ehCoordenador:()=>false,api:window.fixtureApi,listEnvios:async()=>[{id:'envio-teste',propostaId:'p-teste',firstView:'2026-05-10T15:00:00Z'}]};},usuario);
  for(const f of ['comercial-store.js','rede-domain.js','comercial-marketing.js','comercial-experience.js'])await page.addScriptTag({content:await ler(f)});
  await page.addStyleTag({content:await ler('comercial-programas.css')});
  await page.evaluate(()=>{
    let atual='Marketing';
    async function render(){
      const ctx={el:document.querySelector('main'),registros:await window.ComercialStore.listar(),corretores:[{id:'teste-a',nome:'Corretor fictício A'}],recarregar:render,data:'2026-05-01',
        carregarPropostas:async()=>[{id:'p-teste',leadId:'lead-teste',cliente:'Cliente fictício',unidade:'X'},{id:'rascunho',leadId:'lead-teste'}]};
      await window['Comercial'+atual].render(ctx);
    }
    for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{atual=b.dataset.tab;render();};
    return render();
  });
  const main=page.locator('main');
  const abrir=texto=>main.locator('summary').filter({hasText:new RegExp('^'+texto+'$')}).first().click();
  const preencher=async(form,campos)=>{
    for(const [name,valor] of Object.entries(campos))await form.locator('[name="'+name+'"]').fill(valor);
  };
  const confirmar=op=>main.locator('form[data-op="'+op+'"]:visible button[type=submit]').click();
  const vis=texto=>main.getByText(texto,{exact:true}).first().waitFor({state:'visible'});
  await abrir('Nova campanha');
  await preencher(main.locator('[data-camp=""]'),{titulo:'Campanha sintética',objetivo:'Receber visitas',canal:'Instagram',responsavel:'Equipe fictícia',inicio:'2026-05-01',fim:'2026-05-10'});
  await main.getByRole('button',{name:'Salvar campanha'}).click();
  await vis('Campanha sintética · Instagram');
  const campanha=(await getStore('comercial').listJSON()).find(r=>r.valor.tipo==='campanha').valor;
  await salvarRegistro({tipo:'origem',id:'origem-lead-teste',leadId:'lead-teste',titulo:'Cliente fictício',campanhaId:campanha.id});
  await page.getByRole('button',{name:'Marketing',exact:true}).click();
  await abrir('Campanha sintética · Instagram');
  await main.getByRole('button',{name:'Consultar resultados comerciais'}).click();
  for(const titulo of ['Clientes vinculados · 1','Propostas enviadas · 1','Unidades vendidas · 1'])await vis(titulo);
  await abrir('Lançar indicadores');
  await main.locator('[data-cola]').fill('Marketing · Domo\n\nSite — Leitura confirmada\nColeta: 11/05/2026\nPeríodo: 01/05/2026 a 10/05/2026\nVisitantes ativos: 0; Taxa de engajamento: 12,5%');
  await main.getByRole('button',{name:'Preencher para revisão'}).click();
  assert.equal(await main.locator('[data-manual] [name=inicio]').inputValue(),'2026-05-01');
  assert.equal(await main.locator('[data-manual] [name=escopo]').isDisabled(),true);
  assert.equal(await main.locator('[data-manual] [name=taxa_engajamento]').inputValue(),'12.5');
  assert.equal((await getStore('comercial').listJSON()).some(r=>r.valor.metodo==='Resumo do Gestão Léo'),false);
  await main.getByRole('button',{name:'Salvar indicadores'}).click();
  await main.locator('[data-leitura] dl').waitFor();
  const valorKpi=nome=>main.locator('[data-leitura] div').filter({has:page.getByText(nome,{exact:true})}).locator('dd').textContent();
  assert.equal(await valorKpi('Usuários ativos'),'0');
  assert.equal(await valorKpi('Sessões'),'Pendente');
  await abrir('Importar resultado do Gestão Léo');
  const proj={empresa:{id:'domo'},detalhe:{fontes:[{id:'search',estado:'ok',periodos:[{inicio:'2026-05-01',fim:'2026-05-10',metricas:{impressoes:20,cliques:2}}]},{id:'instagram',estado:'reconectar',periodos:[]}]}};
  const arquivo=obj=>main.locator('[data-import]').setInputFiles({name:'periodo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
  await arquivo({...proj,empresa:{id:'outra'}});
  await vis('Use uma projeção do painel da empresa Domo com suas fontes e períodos.');
  await arquivo(proj);
  await main.getByRole('button',{name:/Importar 1 período/}).click();
  await main.getByRole('button',{name:'Tentar os registros pendentes'}).click();
  await main.locator('[data-import]').waitFor({state:'hidden'});
  assert.equal(confirmacoesDoPeriodo,1);
  await main.locator('[data-fonte]').selectOption('instagram');
  await vis('Última situação importada da fonte Domo · Reconexão necessária');
  await main.locator('[data-fonte]').selectOption('search');
  await vis('10%');
  await page.getByRole('button',{name:'Experience',exact:true}).click();
  await main.getByRole('button',{name:'Criar ciclo piloto'}).click();
  const editor=main.locator('form[data-op="criar"]');
  assert.equal(await editor.locator('[name=fim]').inputValue(),'2026-05-30');
  assert.equal(await editor.locator('[name=estoque]').inputValue(),'0');
  assert.deepEqual(await editor.locator('[name=pontos]').evaluateAll(xs=>xs.map(x=>x.value)),['5','10','15']);
  await preencher(editor,{titulo:'Piloto sintético',objetivo:'Testar o relacionamento',responsavel:'Equipe fictícia',inicio:'2026-05-01',fim:'2026-06-30'});
  await editor.getByLabel('Corretor fictício A').check();
  await preencher(editor.locator('[data-regra]').first(),{pontos:'10',limite:'1'});
  await preencher(editor,{btitulo:'Caneca de teste',custo:'5',estoque:'1'});
  await confirmar('criar');
  await abrir('Simular pontuação');
  await confirmar('simular');
  await vis('10 pontos por participante.');
  await abrir('Ativar ciclo');
  await confirmar('ativar');
  await abrir('Vincular evento realizado');
  await confirmar('vincular');
  await abrir('Validar presenças');
  await confirmar('presenca');
  await vis('Corretor fictício A · 10 pts');
  await abrir('Validar presenças');
  await confirmar('presenca');
  await vis('Nenhum novo crédito elegível para este evento.');
  await abrir('Solicitar resgate');
  await confirmar('resgatar');
  await vis('Solicitado · 5 pts');
  await vis('Corretor fictício A · 5 pts');
  await abrir('Cancelar resgate');
  await preencher(main.locator('[data-op=cancelar]'),{motivo:'Desistência de teste'});
  await confirmar('cancelar');
  await vis('Cancelado · 5 pts');
  await vis('Corretor fictício A · 10 pts');
  await abrir('Solicitar resgate');
  await confirmar('resgatar');
  await abrir('Aprovar');
  await confirmar('aprovar');
  await abrir('Confirmar entrega');
  await confirmar('entregar');
  await vis('Entregue · 5 pts');
  await vis('5 pts · 0 disponíveis');
  await abrir('Encerrar ciclo');
  await confirmar('encerrar');
  await page.waitForFunction(()=>document.querySelector('select[name=ciclo]')?.selectedOptions[0]?.textContent.includes('Encerrado'));
  assert.equal(await main.locator('[data-op=resgatar]').count(),0);
  await page.setViewportSize({width:390,height:844});
  for(const tab of ['Marketing','Experience']){
    await page.getByRole('button',{name:tab,exact:true}).click();
    await main.locator(tab==='Marketing'?'[data-fonte]':'select[name=ciclo]').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Overflow em '+tab);
  }
  assert.deepEqual(erros,[]);
  console.log('PASS Chrome: conta Domo, campanha, valores 0 e pendente, importação escopada, simulação, ativação, presença única, reserva, cancelamento/estorno, aprovação, entrega e encerramento. Duas abas em 390 px sem rolagem horizontal.');
} finally {
  await browser?.close();
  await db.close();
}
