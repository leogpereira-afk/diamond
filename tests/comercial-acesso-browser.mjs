import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {criarServidorVendas} from './serve-vendas-preview.mjs';
const {chromium}=await import(pathToFileURL(process.argv[2]).href);
const {server,base,b}=criarServidorVendas(8934);
let browser;
const nome='equipe-exemplo';
const sessao=(usuario,papel)=>({usuario,nome:usuario,senhaHash:'fake',papel,ehMaster:true,temSenhaEquipe:true,corretores:[],corretorAtivo:{nome:'Exemplo'}});
try {
  // A página de vendas usa uma amostra de oito vagas. A planta da garagem
  // exige todos os lugares dos três pisos, conforme o importador real.
  const vagas=b.table('domo_vagas_estado').get('diamond').estado.vagas;
  for(let n=vagas.length+1;n<=82;n++)vagas.push({...vagas[1],numero:n,codigo:'V'+String(n).padStart(2,'0'),piso:n<=25?0:n<=51?1:2});
  await new Promise((ok,fail)=>server.once('error',fail).listen(8934,'127.0.0.1',ok));
  browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
  const erros=[];
  async function abrir(sess) {
    const c=await browser.newContext({serviceWorkers:'block'});
    await c.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await c.addInitScript(sess=>{if(!sessionStorage.getItem('fixture-iniciado')){
      sessionStorage.setItem('dv_user',JSON.stringify(sess));sessionStorage.setItem('fixture-iniciado','1');
      localStorage.setItem('dv_owner',sess.usuario);
    }},sess);
    const pg=await c.newPage();pg.on('pageerror',e=>erros.push(e.message));
    await pg.goto(base+'/#/home');await pg.waitForFunction(()=>STORE.getUnidades().length>0);
    return pg;
  }
  const rota=async(p,hash,selector)=>{
    await p.evaluate(hash=>location.hash='#/'+hash,hash);
    await p.locator(selector).first().waitFor({timeout:8000});
  };
  const admin=await abrir(sessao('admin','admin')),coord=await abrir(sessao(nome,'corretor'));
  assert.equal(await coord.locator('#topo a[href="#/comercial"]').count(),0);
  await rota(admin,'admin/config','#coord-conta');
  await admin.locator('#coord-conta').selectOption(nome);
  await admin.locator('#coord-ativo').check();await admin.locator('#coord-salvar').click();
  await admin.waitForFunction(()=>!document.getElementById('coord-salvar')?.disabled);
  await coord.evaluate(()=>STORE.pull());
  assert.equal((await b.request('getCfg',{},nome)).coordenadorComercial,true);
  assert.equal(await coord.locator('#topo a[href="#/comercial"]').count(),1);
  assert.equal(await coord.locator('#topo .gestao-config').count(),0);
  for(const [hash,selector] of [['comercial','.gc-toolbar'],['scp','#scp-unidade'],['retorno','#ret-unidade'],
      ['sim/u-103','#s-tabela'],['admin/historico','.ht-btn'],['admin/vendas','[data-area="vendas"]'],
      ['admin/reservas','[data-area="reservas"]'],['admin/vagas','.vg-slot'],
      ['admin/negociacoes','[data-area="negociacoes"]'],['admin/clientes','[data-area="clientes"]'],
      ['admin/envios','[data-area="envios"]'],['admin/corretores','.rede-top']]){
    await rota(coord,hash,selector);
  }
  await rota(coord,'admin/config','[data-area="painel"]');
  assert.equal(await coord.locator('#coord-conta').count(),0);
  assert.equal((await coord.evaluate(()=>STORE.api('setCfg',{cfg:{}}).catch(e=>e.status))),403);
  const domo=await abrir(sessao('domo','corretor'));
  await rota(domo,'comercial','.gc-toolbar');assert.equal(await domo.locator('#topo .gestao-config').count(),0);
  await rota(coord,'admin/historico','.ht-btn');
  await admin.locator('#coord-ativo').uncheck();await admin.locator('#coord-salvar').click();
  await admin.waitForFunction(()=>!document.getElementById('coord-salvar')?.disabled);
  await coord.evaluate(()=>STORE.pull());
  await coord.waitForFunction(()=>location.hash==='#/home');
  assert.equal(await coord.locator('#topo a[href="#/comercial"],.ht-btn').count(),0);
  await coord.evaluate(()=>location.hash='#/comercial');await coord.waitForFunction(()=>location.hash==='#/home');
  assert.equal(await coord.locator('.gc-toolbar').count(),0);
  assert.deepEqual(erros,[]);
  console.log('PASS Chrome: atribuição e revogação pelo administrador, acesso Domo e coordenador, simulador, SCP, retorno, 7 rotas operacionais, bloqueio de configuração e remoção da tela após revogação.');
} finally {await browser?.close();server.close();}
